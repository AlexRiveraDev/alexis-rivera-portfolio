// Speech providers and input device are simulated. Real Web Audio worklet,
// decoder, playback events, UI, chat endpoint, quota store and robot controller.
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { app } from "../server/index.ts";
import { config } from "../server/config.ts";
import { setTimeout as sleep } from "node:timers/promises";

function silentWave() {
  const b = Buffer.alloc(44 + 16000);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(16000, 40);
  return b;
}
let count = 0;
const ssml = [],
  requests = [];
const server = app(
  async (m, _signal, emit, record) => {
    requests.push(JSON.parse(m[1].content));
    await sleep(400);
    emit("Alexis reviews technical SEO.");
    record({ prompt_tokens: 100, completion_tokens: 5 });
  },
  ":memory:",
  {
    async recognize(pcm) {
      assert.ok(pcm.some((v) => v > 0));
      await sleep(180);
      return count++ % 2 === 0
        ? {
            text: "How would Alexis approach a technical SEO audit?",
            locale: "en",
          }
        : { text: "Muéstrame los proyectos", locale: "es" };
    },
    async synthesize(markup) {
      ssml.push(markup);
      await sleep(180);
      return silentWave();
    },
  },
).listen(0, "127.0.0.1");
await once(server, "listening");
config.port = server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--disable-webgl", "--mute-audio"],
});
try {
  for (const [width, height, path] of [
    [1440, 960, "/es/"],
    [390, 844, "/"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 600,
      reducedMotion: width < 600 ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.streams = [];
      window.overlap = false;
      navigator.mediaDevices.getUserMedia = async () => {
        if (window.deny) throw new DOMException("blocked", "NotAllowedError");
        if (
          window.streams.some((s) => s.active) ||
          document.querySelector("#nexo").dataset.voice === "responding"
        )
          window.overlap = true;
        const ctx = new AudioContext(),
          dst = ctx.createMediaStreamDestination(),
          osc = ctx.createOscillator();
        osc.connect(dst);
        osc.start(ctx.currentTime + 0.28);
        osc.stop(ctx.currentTime + 0.98);
        window.streams.push(dst.stream);
        const track = dst.stream.getAudioTracks()[0],
          stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          void ctx.close();
        };
        return dst.stream;
      };
    });
    const locator = (s) => p.locator(s),
      click = (s) => locator(s).click();
    const state = async (name) => {
      try {
        await locator('#nexo[data-voice="' + name + '"]').waitFor();
      } catch (e) {
        console.log(await locator("#nexo-call").innerText(), errors);
        throw e;
      }
    };
    const inactive = async () =>
      assert.deepEqual(
        await p.evaluate(() => [
          streams.filter((s) => s.active).length,
          overlap,
        ]),
        [0, false],
      );
    const cue = async (name) =>
      assert.equal(
        await locator("[data-companion]").getAttribute("data-cue"),
        name,
      );
    await p.goto(
      "http://127.0.0.1:" + config.port + path + "?modo=cpu#proyectos",
    );
    await click("[data-action=chat]");
    await locator("#nexo form textarea").fill("CV");
    await locator("#nexo form textarea").press("Enter");
    await locator("[data-from=nexo]").waitFor();
    await click("#nexo-voice");
    await p.evaluate(() => {
      window.changes = [];
      const panel = document.querySelector("#nexo");
      new MutationObserver(() => {
        changes.push([
          panel.dataset.voice,
          document.querySelector("[data-companion]").dataset.cue,
          streams.some((s) => s.active),
        ]);
      }).observe(panel, { attributes: true, attributeFilter: ["data-voice"] });
    });
    await state("ready");
    assert.equal(await p.evaluate(() => streams.length), 0);
    await click("[data-mute]");
    await state("listening");
    await cue("mic");
    await state("responding");
    await cue("speaking");
    await inactive();
    assert.match(ssml.at(-1), /xml:lang="en-US"/);
    assert.equal(requests.at(-1).history.at(-1).question, "CV");
    await state("listening");
    const log = await p.evaluate(() => changes);
    for (const [status, emotion] of [
      ["thinking", "thinking"],
      ["responding", "speaking"],
      ["next", undefined],
    ]) {
      assert.ok(
        log.some(
          ([s, c, live]) =>
            s === status && (!emotion || emotion === c) && !live,
        ),
        JSON.stringify(log),
      );
    }
    await state("responding");
    await inactive();
    assert.match(ssml.at(-1), /xml:lang="es-MX"/);
    await click("[data-mute]");
    await state("muted");
    await inactive();
    await p.waitForTimeout(550);
    assert.equal(await p.evaluate(() => streams.length), 2);
    await click("[data-mute]");
    await state("listening");
    await click("[data-end]");
    await state("ended");
    await inactive();
    await click("[data-mute]");
    await state("listening");
    await click("#nexo-chat");
    await inactive();
    assert.deepEqual(await locator("[data-from=visitor]").allTextContents(), [
      "CV",
      "How would Alexis approach a technical SEO audit?",
      "Muéstrame los proyectos",
    ]);
    await click("#nexo-voice");
    await p.evaluate(() => (window.deny = true));
    await click("[data-mute]");
    await state("error");
    assert.match(await locator(".nexo-caption p").innerText(), /Permite|Allow/);
    await p.evaluate(() => (window.deny = false));
    await click("[data-mute]");
    await state("listening");
    await click("[data-close]");
    await inactive();
    await click("[data-keep]");
    await click("[data-mute]");
    await state("listening");
    await p.evaluate(() => document.querySelector("[data-open-case]").click());
    await locator("dialog[open]").waitFor();
    await inactive();
    await p.keyboard.press("Escape");
    await locator("dialog[open]").waitFor({ state: "hidden" });
    await click("[data-mute]");
    await state("listening");
    await click("[data-minimize]");
    await inactive();
    assert.equal(await locator("canvas").count(), 1);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert.deepEqual(errors, []);
    console.log(
      "OK",
      width,
      "opt-in, PCM, EN→ES, chat history, playback, cues, interrupt, stop, permission, close, minimize",
    );
    await p.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
