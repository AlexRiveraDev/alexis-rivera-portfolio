import { answer } from "./demo.js";
import { validAction, gestures } from "./contract.js";

const issues = {
  abuse: [
    "Demasiadas solicitudes. Espera un momento.",
    "Too many requests. Please wait a moment.",
  ],
  busy: [
    "Hay otra consulta en curso. Intenta de nuevo en un momento.",
    "A request is in progress. Try again in a moment.",
  ],
  limit: [
    "Se alcanzó el límite de IA. Inténtalo más tarde.",
    "The AI request limit has been reached. Try again later.",
  ],
  budget: [
    "La IA alcanzó su límite diario.",
    "AI has reached its daily limit.",
  ],
  timeout: ["Se agotó el tiempo de espera.", "The request timed out."],
  input: ["Revisa la longitud de tu mensaje.", "Check your message length."],
  invalid: [
    "No pude validar esa respuesta.",
    "I couldn’t verify that response.",
  ],
  incomplete: ["La respuesta se interrumpió.", "The response was interrupted."],
  provider: [
    "La IA no está disponible en este momento.",
    "AI is currently unavailable.",
  ],
};
export async function chat(
  message,
  locale,
  history,
  projects,
  signal,
  show,
  turn,
) {
  let lang = locale;
  try {
    const res = await fetch("/api/nexo/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(turn ? { "X-Nexo-Turn": turn.id } : {}),
      },
      body: JSON.stringify({ message, locale, history }),
      signal,
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "",
      text = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) throw Error("incomplete");
        const lines = (rest + value).split("\n");
        rest = lines.pop();
        for (const line of lines) {
          const event = JSON.parse(line);
          if (["es", "en"].includes(event.lang)) lang = event.lang;
          if (event.error && event.source !== "local") throw Error(event.error);
          if (event.start) continue;
          if (typeof event.delta === "string") {
            text += event.delta;
            show(text);
            continue;
          }
          if (event.source === "local") text = event.text;
          if (
            !["deepseek", "local"].includes(event.source) ||
            typeof text !== "string" ||
            !text.trim() ||
            !Array.isArray(event.actions)
          )
            throw Error("invalid");
          if (event.issue) {
            const issue = Object.hasOwn(issues, event.issue)
              ? issues[event.issue]
              : issues.provider;
            text += "\n\n" + issue[lang === "es" ? 0 : 1];
          }
          return {
            text,
            lang,
            source: event.source,
            unavailable: event.unavailable,
            actions: event.actions.filter((id) => validAction(id, projects)),
            gesture: gestures.includes(event.gesture) ? event.gesture : "reply",
          };
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  } catch (error) {
    const es = lang === "es";
    if (signal.aborted)
      return {
        lang,
        text: es ? "Respuesta detenida." : "Response stopped.",
        source: "local",
        actions: [],
        gesture: "reply",
        error: true,
      };
    const issue = Object.hasOwn(issues, error.message)
      ? issues[error.message]
      : issues.provider;
    const fallback = answer(message, lang);
    return {
      lang,
      text: issue[es ? 0 : 1] + "\n" + fallback.text,
      source: "local",
      actions: [...new Set([...fallback.actions, "contact"])].filter((id) =>
        validAction(id, projects),
      ),
      gesture: "reply",
      error: true,
    };
  }
}
