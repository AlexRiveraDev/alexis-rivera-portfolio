import { DatabaseSync } from "node:sqlite";
import { createHmac, randomBytes } from "node:crypto";
import { config } from "./config.ts";
import type { Usage, Messages } from "./provider.ts";

// One shared local SQLite file. No message, cookie or raw IP is persisted.
export function limits(file: string, cfg = config) {
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS salt (id INTEGER PRIMARY KEY, value TEXT); CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY, ms INTEGER, day TEXT, ip TEXT, sid TEXT, reserved INTEGER, input INTEGER, output INTEGER, elapsed INTEGER, status TEXT); CREATE INDEX IF NOT EXISTS daily ON calls(day);",
  );
  db.prepare("INSERT OR IGNORE INTO salt VALUES (1,?)").run(
    randomBytes(32).toString("hex"),
  );
  const salt = String(db.prepare("SELECT value FROM salt").get()!.value);
  const hash = (s: string) =>
    createHmac("sha256", salt).update(s).digest("hex");
  // Separate rolling abuse window. It also covers rejected or malformed bodies.
  db.exec(`CREATE TABLE IF NOT EXISTS requests(ms INTEGER, ip TEXT, sid TEXT);
    CREATE INDEX IF NOT EXISTS request_time ON requests(ms);
    CREATE INDEX IF NOT EXISTS request_ip ON requests(ip);
    CREATE INDEX IF NOT EXISTS request_sid ON requests(sid);`);
  function admit(ip: string, sid: string, ms = Date.now()) {
    const address = hash(ip),
      session = hash(sid);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM requests WHERE ms<=?").run(ms - 60000);
      const count = db
        .prepare("SELECT COUNT(*) n FROM requests WHERE ip=? OR sid=?")
        .get(address, session)!;
      if (Number(count.n) >= cfg.httpMinute) return false;
      db.prepare("INSERT INTO requests VALUES(?,?,?)").run(
        ms,
        address,
        session,
      );
      return true;
    } finally {
      db.exec("COMMIT");
    }
  }
  // Only provider calls reserve tokens. Ignore pre-6.3.2 local entries.
  function reserve(
    ip: string,
    sid: string,
    messages: Messages,
    ms = Date.now(),
  ) {
    const day = new Date(ms).toISOString().slice(0, 10);
    // Integer microdollars. Reserve uncached input plus maximum possible output.
    const cost = Math.ceil(
      (Buffer.byteLength(JSON.stringify(messages)) + 256) * cfg.input +
        cfg.maxTokens * cfg.output,
    );
    const address = hash(ip),
      session = hash(sid);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM calls WHERE ms<?").run(ms - 2 * 86400000);
      const n = db
        .prepare(
          "SELECT COUNT(*) total, SUM(ip=? OR sid=?) visitor, COALESCE(SUM(reserved),0) spend FROM calls WHERE day=? AND status<>'local'",
        )
        .get(address, session, day)!;
      const recent = db
        .prepare(
          "SELECT SUM(ms>?) recent, SUM(sid=? AND status='pending' AND ms>?) busy FROM calls WHERE status<>'local' AND ms>? AND (ip=? OR sid=?)",
        )
        .get(
          ms - 60000,
          session,
          ms - cfg.timeout - 5000,
          ms - Math.max(60000, cfg.timeout + 5000),
          address,
          session,
        )!;
      if (Number(recent.busy)) return "busy";
      if (
        Number(n.total) >= cfg.global ||
        Number(n.visitor) >= cfg.daily ||
        Number(recent.recent) >= cfg.minute
      )
        return "limit";
      if (cost && Number(n.spend) + cost > Math.floor(cfg.budget * 1e6))
        return "budget";
      const id = db
        .prepare(
          "INSERT INTO calls(ms,day,ip,sid,reserved,status) VALUES(?,?,?,?,?,'pending')",
        )
        .run(ms, day, address, session, cost).lastInsertRowid;
      return (status: string, usage?: Usage) => {
        // Unknown usage after disconnect/timeout retains the full reservation.
        const actual = usage
          ? Math.ceil(
              usage.prompt_tokens * cfg.input +
                usage.completion_tokens * cfg.output,
            )
          : cost;
        db.prepare(
          "UPDATE calls SET status=?,reserved=?,input=?,output=?,elapsed=? WHERE id=? AND status='pending'",
        ).run(
          status,
          actual,
          usage?.prompt_tokens ?? null,
          usage?.completion_tokens ?? null,
          Date.now() - ms,
          id,
        );
      };
    } finally {
      db.exec("COMMIT");
    }
  }
  // Reserve before contacting Azure. Even a timeout may have been billed.
  db.exec(`CREATE TABLE IF NOT EXISTS speech(ms INTEGER, month TEXT, kind TEXT, ip TEXT, sid TEXT, units INTEGER);
    CREATE INDEX IF NOT EXISTS speech_month ON speech(month,kind);
    CREATE INDEX IF NOT EXISTS speech_time ON speech(ms);`);
  function speech(
    ip: string,
    sid: string,
    kind: "stt" | "tts",
    units: number,
    ms = Date.now(),
  ) {
    if (!Number.isSafeInteger(units) || units < 1)
      throw Error("Invalid reservation");
    const address = hash(ip),
      session = hash(sid),
      month = new Date(ms).toISOString().slice(0, 7);
    const cap = kind === "stt" ? cfg.speechSeconds : cfg.speechCharacters;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM speech WHERE ms<?").run(ms - 32 * 86400000);
      const used = db
        .prepare(
          "SELECT COALESCE(SUM(units),0) n FROM speech WHERE month=? AND kind=?",
        )
        .get(month, kind)!;
      if (Number(used.n) + units > cap) return "quota";
      const counts = db
        .prepare(
          "SELECT COUNT(*) day, SUM(ms>?) recent FROM speech WHERE ms>? AND kind=? AND (ip=? OR sid=?)",
        )
        .get(ms - 60000, ms - 86400000, kind, address, session)!;
      if (Number(counts.day) >= 30 || Number(counts.recent) >= 6)
        return "limit";
      db.prepare("INSERT INTO speech VALUES(?,?,?,?,?,?)").run(
        ms,
        month,
        kind,
        address,
        session,
        units,
      );
      return null;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    } finally {
      if (db.isTransaction) db.exec("COMMIT");
    }
  }
  return { admit, reserve, speech, close: () => db.close() };
}
