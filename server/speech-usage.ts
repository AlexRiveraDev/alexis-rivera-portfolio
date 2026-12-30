// Read-only local diagnostics. Does not make provider requests or print identifiers.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.ts";

const month = new Date().toISOString().slice(0, 7);
const file = resolve(config.dataDir, "usage.sqlite");
console.log("Reservas preventivas de voz · " + month + " UTC");
if (!existsSync(file)) console.log("Todavía no hay un registro local.");
else {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const query = db.prepare(
      "SELECT COUNT(*) calls, COALESCE(SUM(units), 0) used FROM speech WHERE month=? AND kind=?",
    );
    for (const [kind, label, maximum] of [
      ["stt", "STT · segundos", config.speechSeconds],
      ["tts", "TTS · caracteres reservados", config.speechCharacters],
    ] as const) {
      const row = query.get(month, kind)!;
      console.log(
        label +
          "  " +
          row.used +
          " / " +
          maximum +
          "  (" +
          row.calls +
          " solicitudes)",
      );
    }
  } finally {
    db.close();
  }
}
