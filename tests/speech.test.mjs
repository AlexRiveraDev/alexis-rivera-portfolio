import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { app } from "../server/index.ts";
import { config } from "../server/config.ts";
import { azureSpeech, speechMarkup, SpeechError } from "../server/speech.ts";
import { limits } from "../server/limits.ts";

async function fixture(t, speech) {
  const server = app(null, ":memory:", speech).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  config.port = server.address().port;
  const origin = "http://127.0.0.1:" + config.port;
  const cookie = (await fetch(origin)).headers.get("set-cookie").split(";")[0];
  const post = (name, body, headers = {}, signal) =>
    fetch(origin + "/api/nexo/" + name, {
      method: "POST",
      headers: {
        cookie,
        origin,
        "Content-Type": "application/octet-stream",
        ...headers,
      },
      body,
      signal,
    });
  const chat = (turn, override = {}) =>
    post(
      "chat",
      JSON.stringify({
        locale: turn.locale,
        message: turn.text,
        history: [],
        ...override,
      }),
      {
        "Content-Type": "application/json",
        ...(turn.id ? { "X-Nexo-Turn": turn.id } : {}),
      },
    );
  return { post, chat, origin };
}
const pcm = Buffer.alloc(32000, 1);
test("SSML fijo, idioma efectivo, tecnicismos, límites e inyección", () => {
  const es = speechMarkup(
    "**Alexis** CRM y WordPress <audio src='x'/> & texto",
    "es",
  );
  assert.match(es, /es-MX-JorgeMultilingualNeural/);
  assert.match(es, /en-US">WordPress<\/lang>/);
  assert.match(es, /characters">CRM/);
  assert.match(es, /&lt;audio.*&amp;/);
  assert.doesNotMatch(es, /<audio|\*\*/);
  const en = speechMarkup("English ".repeat(1000), "en");
  assert.match(en, /xml:lang="en-US".*Continue reading/);
  assert.ok(en.length < 2300);
});
test("Transporte TTS de Azure simulado, cabeceras, formato y cuota", async () => {
  const mock = azureSpeech("unit-only", async (url, args) => {
    assert.equal(
      url,
      "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1",
    );
    assert.equal(args.headers["Ocp-Apim-Subscription-Key"], "unit-only");
    assert.equal(args.redirect, "error");
    assert.match(args.headers["X-Microsoft-OutputFormat"], /mp3/);
    return new Response("private detail", { status: 429 });
  });
  await assert.rejects(
    mock.synthesize("<speak/>", AbortSignal.timeout(1000)),
    /^Error: quota$/,
  );
});
test("Sin clave, la voz se desactiva y el chat sigue disponible", async (t) => {
  const { post, chat, origin } = await fixture(t, null);
  assert.equal((await post("recognize", pcm)).status, 503);
  assert.match(
    await (await chat({ text: "Proyectos", locale: "es" })).text(),
    /Eurolab/,
  );
  for (const path of [
    "/server/speech.ts",
    "/.env",
    "/.nexo/usage.sqlite",
    "/server/private/Nexo-Base-6.1.json",
    "/package-lock.json",
  ])
    assert.equal((await fetch(origin + path)).status, 404);
});
test("Audio acotado, origen y sesión antes de la llamada de pago", async (t) => {
  let n = 0;
  const { post } = await fixture(t, {
    async recognize() {
      n++;
    },
  });
  for (const [body, headers, code] of [
    [pcm, { cookie: "" }, 403],
    [pcm, { origin: "https://external.invalid" }, 403],
    [pcm, { "Content-Type": "text/plain" }, 415],
    [Buffer.alloc(1), {}, 413],
    [Buffer.alloc(640002), {}, 413],
    [Buffer.alloc(6401), {}, 413],
  ]) {
    assert.equal((await post("recognize", body, headers)).status, code);
  }
  assert.equal(n, 0);
});
test("Solo se sintetiza una respuesta autorizada por turno y sesión", async (t) => {
  let calls = 0;
  const { chat, post } = await fixture(t, {
    async recognize() {
      return { text: "Show me his projects", locale: "es" };
    },
    async synthesize(ssml) {
      calls++;
      assert.match(ssml, /xml:lang="en-US".*projects/);
      return Buffer.from("audio");
    },
  });
  const first = await (await post("recognize", pcm)).json();
  assert.equal((await chat(first, { message: "Fake" })).status, 403);
  const turn = await (await post("recognize", pcm)).json();
  const header = { "X-Nexo-Turn": turn.id };
  assert.equal((await post("speak", null, header)).status, 403);
  assert.equal((await chat(turn)).status, 200);
  assert.equal((await chat(turn)).status, 403);
  assert.equal(
    (await post("speak", null, { ...header, cookie: "nexo=" + "1".repeat(36) }))
      .status,
    403,
  );
  assert.equal((await post("speak", "custom text", header)).status, 400);
  const res = await post("speak", null, header);
  assert.equal(await res.text(), "audio");
  assert.equal((await post("speak", null, header)).status, 403);
  assert.equal(calls, 1);
});
test("Fallo, silencio y cuota del proveedor se traducen sin filtrar información", async (t) => {
  const failures = [
    new Error("private detail"),
    new SpeechError("silent"),
    new SpeechError("quota"),
  ];
  const { post } = await fixture(t, {
    async recognize() {
      throw failures.shift();
    },
  });
  for (const expected of ["speech", "silent", "quota"])
    assert.deepEqual(await (await post("recognize", pcm)).json(), {
      error: expected,
    });
});
test("Reservas mensuales independientes, persistentes y sin datos personales", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nexo-speech-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "usage.sqlite");
  const cfg = { ...config, speechSeconds: 3, speechCharacters: 4 };
  let db = limits(file, cfg);
  const reserve = (kind, units, month = 0) =>
    db.speech(
      "raw-address",
      "raw-session",
      kind,
      units,
      Date.UTC(2026, month, 2),
    );
  assert.equal(reserve("stt", 3), null);
  assert.equal(reserve("tts", 4), null);
  db.close();
  db = limits(file, cfg);
  assert.equal(reserve("stt", 1), "quota");
  assert.equal(reserve("tts", 1), "quota");
  assert.equal(reserve("stt", 1, 1), null);
  db.close();
  assert.doesNotMatch(readFileSync(file).toString(), /raw-address|raw-session/);
});
test("Límites contra abuso por IP y sesión, sin alterar el presupuesto de DeepSeek", () => {
  const db = limits(":memory:");
  for (let n = 0; n < 6; n++)
    assert.equal(db.speech("same", "user" + n, "stt", 2), null);
  assert.equal(db.speech("same", "other", "stt", 2), "limit");
  assert.equal(db.speech("another", "other", "stt", 2), null);
  assert.equal(typeof db.reserve("same", "user0", []), "function");
  db.close();
});
test("Cancelación de STT, exclusión mutua y liberación de la sesión", async (t) => {
  const started = Promise.withResolvers(),
    stopped = Promise.withResolvers();
  const { post } = await fixture(t, {
    async recognize(_, signal) {
      started.resolve();
      await once(signal, "abort");
      stopped.resolve();
      throw new Error("aborted");
    },
  });
  const controller = new AbortController();
  const pending = post("recognize", pcm, {}, controller.signal);
  await started.promise;
  assert.equal((await post("recognize", pcm)).status, 429);
  controller.abort();
  await assert.rejects(pending);
  await stopped.promise;
  assert.equal((await post("speak")).status, 403);
});

test("SDK real con reconocimiento simulado detecta por turno y libera recursos", async (t) => {
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const binding =
    sdk.PropertyId.SpeechServiceConnection_AutoDetectSourceLanguages;
  let language = "en-US";
  t.mock.method(
    sdk.SpeechRecognizer.prototype,
    "recognizeOnceAsync",
    function (done) {
      assert.equal(this.properties.getProperty(binding), "es-MX,en-US");
      done({
        reason: sdk.ResultReason.RecognizedSpeech,
        language,
        languageDetectionConfidence: "High",
        text: " Nexo ",
      });
    },
  );
  const adapter = azureSpeech("unit-only");
  for (const [tag, lang] of [
    ["en-US", "en"],
    ["es-MX", "es"],
  ]) {
    language = tag;
    assert.deepEqual(await adapter.recognize(pcm, AbortSignal.timeout(1000)), {
      text: "Nexo",
      locale: lang,
    });
  }
  language = "fr-FR";
  await assert.rejects(
    adapter.recognize(pcm, AbortSignal.timeout(1000)),
    /silent/,
  );
});
