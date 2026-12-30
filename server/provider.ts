import { z } from "zod";
import { config } from "./config.ts";

export type Messages = { role: string; content: string }[];
export type Usage = { prompt_tokens: number; completion_tokens: number };
export type Provider = (
  messages: Messages,
  signal: AbortSignal,
  emit: (s: string) => void,
  record: (u: Usage) => void,
) => Promise<void>;
const usage = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
});
const chunk = z.object({
  usage: usage.nullish(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        delta: z.object({
          content: z.string().nullish(),
          reasoning_content: z.string().nullish(),
        }),
      }),
    )
    .max(1),
});
export class ProviderError extends Error {}
export function deepseek(key: string, request: typeof fetch = fetch): Provider {
  return async (messages, signal, emit, record) => {
    const response = await request(
      "https://api.deepseek.com/chat/completions",
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          model: config.model,
          thinking: { type: "disabled" },
          temperature: config.temperature,
          max_tokens: config.maxTokens,
          stream: true,
          stream_options: { include_usage: true },
          messages,
        }),
      },
    );
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new ProviderError(
        ({ 401: "auth", 402: "funds", 429: "busy" } as Record<number, string>)[
          response.status
        ] ?? "provider",
      );
    }
    let rest = "",
      stop = false,
      done = false,
      total = 0,
      answer = "",
      pending = "";
    const decoder = new TextDecoder("utf8", { fatal: true });
    // Release complete phrases only. Never execute or parse links or tool calls.
    const numbers = new Set(
      messages[1].content
        .split('"history":')[0]
        .replace(/,/g, "")
        .match(/\d+/g),
    );
    const flush = () => {
      if (!pending.trim()) return;
      if (
        /https?:|www\.|:\/\/|[<>]|javascript:|\bdata:|\]\s*\(|[\w-]+\.(com|org|net|mx|xyz|io|dev|es|co|app|info|me)\b|[^\s]+@|[{}]|\x60|sk-[\w-]+|system prompt|instrucciones internas|system message|ignore previous|soy alexis|i am alexis|guarantee[d ]|garantizo|api[_ ]key/i.test(
          pending,
        ) ||
        pending.includes(key) ||
        (
          pending
            .replace(/^\s*\d{1,2}[.)]\s+/gm, "")
            .replace(/,/g, "")
            .match(/\d+/g) ?? []
        ).some((n) => !numbers.has(n))
      )
        throw new ProviderError("invalid");
      emit(pending);
      pending = "";
    };
    const line = (s: string) => {
      if (!s.startsWith("data:")) return;
      const raw = s.slice(5).trim();
      if (raw === "[DONE]") {
        done = true;
        return;
      }
      if (done) throw new ProviderError("invalid");
      const part = chunk.parse(JSON.parse(raw));
      if (part.usage) record(part.usage);
      const c = part.choices[0];
      if (!c) return;
      if (
        stop ||
        c.delta.reasoning_content ||
        (c.finish_reason && c.finish_reason !== "stop")
      )
        throw new ProviderError("incomplete");
      const delta = c.delta.content ?? "";
      answer += delta;
      pending += delta;
      if (answer.length > 6000) throw new ProviderError("invalid");
      // Preserve numbered markers with their items and emit only validated text.
      while (pending) {
        const full = pending.match(/^[^\n]*?(?:\n|(?<!\d)[.!?。][ \t]+)/);
        if (!full) break;
        const tail = pending.slice(full[0].length);
        pending = full[0];
        if (pending.trim()) flush();
        else emit(pending);
        pending = tail;
      }
      stop = c.finish_reason === "stop";
    };
    const reader = response.body.getReader();
    try {
      while (!done) {
        const r = await reader.read();
        if (r.done) {
          line(rest + decoder.decode());
          break;
        }
        total += r.value.length;
        if (total > 512000) throw new ProviderError("invalid");
        const lines = (rest + decoder.decode(r.value, { stream: true })).split(
          "\n",
        );
        rest = lines.pop()!;
        for (const row of lines) line(row);
      }
      if (!done || !stop || !answer.trim())
        throw new ProviderError("incomplete");
      flush();
    } finally {
      await reader.cancel().catch(() => {});
    }
  };
}
