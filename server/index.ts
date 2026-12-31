import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createReadStream, mkdirSync, readdirSync } from "node:fs";
import { resolve, extname, relative, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { config } from "./config.ts";
import { plan } from "./conversation.ts";
import { configuredSpeech, type Speech } from "./speech.ts";
import { voiceRoutes } from "./voice.ts";
import { limits } from "./limits.ts";
import {
  deepseek,
  ProviderError,
  type Provider,
  type Usage,
} from "./provider.ts";

const schema = z.strictObject({
  locale: z.enum(["es", "en"]),
  message: z.string().trim().min(1).max(config.messageLimit),
  history: z
    .array(
      z.strictObject({
        question: z.string().max(600),
        answer: z.string().max(900),
      }),
    )
    .max(8),
});
const mime: Record<string, string> = {
  ".txt": "text/plain",
  ".xml": "application/xml; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".glb": "model/gltf-binary",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
};
const files = new Map<string, string>();
const dist = resolve("dist");
for (const f of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || !Object.hasOwn(mime, extname(f.name))) continue;
  const path = resolve(f.parentPath, f.name);
  files.set("/" + relative(dist, path).split(sep).join("/"), path);
}
function fail(res: ServerResponse, status: number, code: string) {
  if (!res.headersSent)
    res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: code }) + "\n");
}
async function read(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let length = 0;
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    length += part.length;
    if (length > 49152) return null;
    parts.push(part);
  }
  return schema.safeParse(JSON.parse(Buffer.concat(parts).toString()));
}
export function app(
  provider: Provider | null,
  dbFile: string,
  speech: Speech | null = null,
) {
  const ledger = limits(dbFile);
  const voice = voiceRoutes(speech, ledger);
  const active = new Set<string>();
  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    const url = req.url!.split("?")[0];
    const sid = req.headers.cookie?.match(
      /(?:^|; *)nexo=([a-f0-9-]{36})(?:;|$)/,
    )?.[1];
    const stt = url === "/api/nexo/recognize";
    const tts = url === "/api/nexo/speak";
    if (url === "/api/nexo/voice" && req.method === "GET" && sid) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ available: !!speech }));
      return;
    }
    if (url !== "/api/nexo/chat" && !stt && !tts) {
      const file = files.get(url.endsWith("/") ? url + "index.html" : url);
      if (!file || !["GET", "HEAD"].includes(req.method!))
        return fail(res, 404, "missing");
      if (!sid && file.endsWith(".html"))
        res.setHeader(
          "Set-Cookie",
          "nexo=" +
            randomUUID() +
            "; HttpOnly; SameSite=Strict; Path=/" +
            (config.origin.startsWith("https:") ? "; Secure" : ""),
        );
      res.setHeader("Content-Type", mime[extname(file)]);
      if (req.method === "HEAD") return res.end();
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
      return;
    }
    if (req.method !== "POST") return fail(res, 405, "method");
    const origins = config.origin
      ? [config.origin]
      : ["http://127.0.0.1:" + config.port, "http://localhost:" + config.port];
    if (
      !sid ||
      !origins.includes(req.headers.origin ?? "") ||
      (req.headers["sec-fetch-site"] &&
        req.headers["sec-fetch-site"] !== "same-origin")
    )
      return fail(res, 403, "origin");
    const ip = req.socket.remoteAddress ?? "unknown";
    if (!ledger.admit(ip, sid)) return fail(res, 429, "abuse");
    if (stt || tts) return voice.handle(req, res, ip, sid, stt);
    if (
      !/^application\/json(; *charset=utf-8)?$/i.test(
        req.headers["content-type"] ?? "",
      )
    )
      return fail(res, 415, "type");
    if (Number(req.headers["content-length"]) > 49152)
      return fail(res, 413, "length");
    const body = await read(req).catch(() => undefined);
    if (!body?.success) return fail(res, body === null ? 413 : 400, "input");
    if (active.has(sid)) return fail(res, 429, "busy");
    const { message, history, locale } = body.data;
    const turn = req.headers["x-nexo-turn"];
    if (turn !== undefined) {
      const original = voice.take(sid, turn, "question");
      if (!original || original.text !== message || original.locale !== locale)
        return fail(res, 403, "turn");
    }
    const { messages, ...result } = plan(message, history, locale);
    if (res.destroyed) return;
    function authorizeAudio(text: string) {
      if (typeof turn === "string" && !res.destroyed)
        voice.save(sid!, turn, "answer", { text, locale: result.lang });
    }
    const finish =
      provider && messages ? ledger.reserve(ip, sid, messages) : null;
    if (typeof finish === "string") {
      authorizeAudio(result.text);
      res.writeHead(200, {
        "Content-Type": "application/x-ndjson; charset=utf-8",
      });
      res.end(
        JSON.stringify({
          ...result,
          source: "local",
          unavailable: true,
          issue: finish,
        }) + "\n",
      );
      return;
    }
    active.add(sid);
    const controller = new AbortController();
    const timeout = AbortSignal.timeout(config.timeout);
    const signal = AbortSignal.any([controller.signal, timeout]);
    res.once("close", () => controller.abort());
    let usage: Usage | undefined;
    let status = "local";
    const send = (data: unknown) => {
      if (!res.destroyed) res.write(JSON.stringify(data) + "\n");
    };
    try {
      res.writeHead(200, {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "X-Accel-Buffering": "no",
      });
      if (!provider || !messages) {
        authorizeAudio(result.text);
        send({ ...result, source: "local", unavailable: !!messages });
      } else {
        send({ start: true, lang: result.lang });
        let generated = "";
        await provider(
          messages,
          signal,
          (delta) => {
            if (turn) generated += delta;
            send({ delta });
          },
          (u) => {
            usage = u;
          },
        );
        authorizeAudio(generated);
        status = "deepseek";
        send({ ...result, text: undefined, source: status });
      }
    } catch (error) {
      status = controller.signal.aborted
        ? "cancelled"
        : timeout.aborted
          ? "timeout"
          : error instanceof ProviderError
            ? error.message
            : "provider";
      authorizeAudio(result.text);
      console.warn("Nexo · " + status);
      send({
        ...result,
        source: "local",
        unavailable: true,
        issue: status,
        error: status,
      });
    } finally {
      active.delete(sid);
      finish?.(status, usage);
      res.end();
    }
  }
  const server = createServer(
    { requestTimeout: 12000, headersTimeout: 10000, maxHeaderSize: 8192 },
    (req, res) => {
      handle(req, res).catch(() => fail(res, 503, "service"));
    },
  );
  server.on("close", voice.close);
  server.on("close", ledger.close);
  return server;
}
if (import.meta.main) {
  const dir = resolve(config.dataDir);
  if (dir === dist || dir.startsWith(dist + sep))
    throw Error("Private directory required");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  app(
    key ? deepseek(key) : null,
    resolve(dir, "usage.sqlite"),
    configuredSpeech(),
  ).listen(config.port, config.host, () =>
    console.log(
      "Nexo · " +
        config.port +
        " · " +
        (key ? "API configurada, sin verificar" : "local"),
    ),
  );
}
