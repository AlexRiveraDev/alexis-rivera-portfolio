import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  speechMarkup,
  SpeechError,
  type Speech,
  type Transcript,
} from "./speech.ts";
import type { limits } from "./limits.ts";
import { config } from "./config.ts";
type Turn = {
  id: string;
  expires: number;
  step: "question" | "answer";
  value: Transcript;
};

export function voiceRoutes(
  provider: Speech | null,
  ledger: ReturnType<typeof limits>,
) {
  const turns = new Map<string, Turn>();
  const active = new Set<string>();
  function prune() {
    for (const [sid, t] of turns)
      if (t.expires <= Date.now()) turns.delete(sid);
  }
  const cleanup = setInterval(prune, 15000).unref();
  function take(sid: string, id: unknown, step: Turn["step"]) {
    const item = turns.get(sid);
    if (
      !item ||
      item.step !== step ||
      item.id !== id ||
      item.expires <= Date.now()
    )
      return;
    turns.delete(sid);
    return item.value;
  }
  function save(
    sid: string,
    id: string,
    step: Turn["step"],
    value: Transcript,
  ) {
    prune();
    turns.set(sid, { id, step, value, expires: Date.now() + 60000 });
  }
  async function handle(
    req: IncomingMessage,
    res: ServerResponse,
    ip: string,
    sid: string,
    stt: boolean,
  ) {
    function send(code: number, body: object) {
      if (!res.destroyed)
        res
          .writeHead(code, { "Content-Type": "application/json" })
          .end(JSON.stringify(body));
    }
    if (!provider) return send(503, { error: "offline" });
    // F0 supports one concurrent real-time recognition. Serialize speech calls.
    if (active.size) return send(429, { error: "busy" });
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(25000),
    ]);
    res.once("close", () => controller.abort());
    active.add(sid);
    try {
      if (stt) {
        if (req.headers["content-type"] !== "application/octet-stream")
          return send(415, { error: "type" });
        const size = Number(req.headers["content-length"]);
        if (!Number.isInteger(size) || size < 6400 || size % 2 || size > 640000)
          return send(413, { error: "length" });
        const chunks: Buffer[] = [];
        for await (const b of req) chunks.push(b);
        const pcm = Buffer.concat(chunks);
        if (pcm.length !== size || signal.aborted)
          return send(400, { error: "input" });
        const denial = ledger.speech(
          ip,
          sid,
          "stt",
          Math.ceil(size / 32000) + 1,
        );
        if (denial) return send(429, { error: denial });
        const result = await provider.recognize(pcm, signal);
        signal.throwIfAborted();
        if (!result.text.trim() || result.text.length > config.messageLimit)
          return send(422, { error: "shorter" });
        const id = randomUUID();
        save(sid, id, "question", result);
        send(200, { id, text: result.text, locale: result.locale });
      } else {
        if (
          req.headers["transfer-encoding"] ||
          Number(req.headers["content-length"] ?? 0) !== 0
        )
          return send(400, { error: "input" });
        const answer = take(sid, req.headers["x-nexo-turn"], "answer");
        if (!answer) return send(403, { error: "turn" });
        const ssml = speechMarkup(answer.text, answer.locale);
        const denial = ledger.speech(ip, sid, "tts", Buffer.byteLength(ssml));
        if (denial) return send(429, { error: denial });
        const audio = await provider.synthesize(ssml, signal);
        signal.throwIfAborted();
        res
          .writeHead(200, {
            "Content-Type": "audio/mpeg",
            "Content-Length": audio.length,
          })
          .end(audio);
      }
    } catch (e) {
      const error = signal.aborted
        ? "timeout"
        : e instanceof SpeechError && ["silent", "quota"].includes(e.message)
          ? e.message
          : "speech";
      send(error === "quota" ? 429 : error === "silent" ? 422 : 503, { error });
    } finally {
      active.delete(sid);
    }
  }
  return {
    handle,
    take,
    save,
    close() {
      clearInterval(cleanup);
      turns.clear();
    },
  };
}
