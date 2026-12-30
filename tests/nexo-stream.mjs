// After npm run build. Isolated loopback server with no credentials or paid calls.
import { chromium } from "playwright-core";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { app } from "../server/index.ts";
import { config } from "../server/config.ts";
const server = app(async (messages, signal, emit, record) => {
  const data = JSON.parse(messages[1].content);
  assert.ok(data.evidence.length);
  await pause(600, null, { signal });
  emit("Technical SEO. ");
  await pause(850, null, { signal });
  emit("A performance audit.");
  record({ prompt_tokens: 900, completion_tokens: 12 });
}, ":memory:");
server.listen(0, "127.0.0.1");
await once(server, "listening");
config.port = server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--disable-webgl"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 880 } });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const q = (s) => p.locator(s);
  const ask = async (text) => {
    await q("#nexo form textarea").fill(text);
    await q("#nexo form textarea").press("Enter");
  };
  await p.goto("http://127.0.0.1:" + config.port + "/es/?modo=cpu");
  await q("[data-action=chat]").click();
  await q("[data-mode=chat]").waitFor();
  await ask("How would Alexis approach a technical SEO audit?");
  await q("[data-cue=thinking]").waitFor();
  await q("[data-cue=reply]").waitFor();
  await q(".nexo-source").waitFor();
  assert.equal(await q(".nexo-source").innerText(), "DeepSeek");
  await ask("What about SEO performance?");
  await q("[data-stop]").click();
  await p.getByText("Response stopped.", { exact: false }).first().waitFor();
  await q("[data-new]").click();
  await q("[data-clear]").click();
  assert.equal(await q("[data-from]").count(), 0);
  await ask("Cotización de una tienda en línea");
  await p.getByText("Preparar mensaje").click();
  const draft = q(".nexo-bubble textarea");
  assert.match(await draft.inputValue(), /tienda en línea/);
  await draft.fill("Mensaje revisado");
  await p.evaluate(() => {
    window.open = (url) => {
      document.title = url;
    };
  });
  await p.getByText("Abrir en WhatsApp").click();
  assert.equal(
    await p.title(),
    "https://wa.me/524731633091?text=Mensaje+revisado",
  );
  await ask("¿Qué tecnología usa German Labs?");
  await p.getByText("Ver caso · German Labs").click();
  await q("[data-project-dialog][open]").waitFor();
  assert.match(await q("[data-dialog-tags]").innerText(), /Next.js/i);
  assert.equal(await q("canvas").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "✓ Mock · streaming, cues, cancellation, reset, reviewed WhatsApp draft and project",
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
