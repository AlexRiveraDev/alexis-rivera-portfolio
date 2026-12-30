import { z } from "zod";
const env = process.env;
const int = (key: string, fallback: number, max: number, min = 1) =>
  z.coerce
    .number()
    .int()
    .min(min)
    .max(max)
    .parse(env[key] ?? fallback);
const money = (key: string, fallback: number) =>
  z.coerce
    .number()
    .positive()
    .max(10000)
    .parse(env[key] ?? fallback);
export const config = {
  port: int("NEXO_PORT", 4563, 65535),
  host: env.NEXO_HOST || "127.0.0.1",
  origin: env.NEXO_ORIGIN ? new URL(env.NEXO_ORIGIN).origin : "",
  dataDir: env.NEXO_DATA_DIR || ".nexo",
  model: z
    .string()
    .regex(/^[a-zA-Z0-9_.-]{1,80}$/)
    .parse(env.DEEPSEEK_MODEL || "deepseek-flash"),
  maxTokens: int("NEXO_MAX_TOKENS", 500, 500),
  temperature: z.coerce
    .number()
    .min(0)
    .max(2)
    .parse(env.NEXO_TEMPERATURE ?? 0.3),
  context: int("NEXO_CONTEXT", 6000, 16000, 2400),
  timeout: int("NEXO_TIMEOUT_MS", 25000, 90000, 200),
  messageLimit: int("NEXO_MESSAGE_LIMIT", 600, 600),
  httpMinute: int("NEXO_HTTP_PER_MINUTE", 60, 2000),
  minute: int("NEXO_PER_MINUTE", 8, 1000),
  daily: int("NEXO_PER_DAY", 30, 10000),
  global: int("NEXO_GLOBAL_DAY", 200, 100000),
  speechSeconds: int("NEXO_STT_SECONDS", 16200, 16200, 0),
  speechCharacters: int("NEXO_TTS_CHARACTERS", 450000, 450000, 0),
  budget: money("NEXO_DAILY_USD", 0.2),
  input: money("NEXO_INPUT_USD", 0.3),
  output: money("NEXO_OUTPUT_USD", 1.2),
};
