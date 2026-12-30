// Run against the extracted ZIP on loopback. The WebGL suite tests the GPU path.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4563";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--disable-webgl"],
});
async function check(mobile) {
  const errors = [];
  const width = mobile ? 390 : 1440,
    height = mobile ? 844 : 960;
  const p = await b.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    reducedMotion: mobile ? "reduce" : "no-preference",
  });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("request", (r) => {
    if (!r.url().startsWith(base) && /^https?:/.test(r.url()))
      errors.push(r.url());
  });
  await p.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = () => {
        throw Error("Unexpected media request");
      };
  });
  const q = (s) => p.locator(s),
    click = (s) => q(s).click(),
    shown = (s) => q(s).waitFor({ state: "visible" }),
    hidden = (s) => q(s).waitFor({ state: "hidden" });
  const state = (s) => shown("#nexo[data-voice=" + s + "]");
  const panel = async (mode) => {
    await shown("[data-mode=" + mode + "]");
    if (mode === "chat" || mode === "voice") {
      await hidden("[data-action=chat]");
      const a = await q("[data-robot]").boundingBox(),
        s = await q("[data-slot=" + mode + "]").boundingBox();
      assert.ok(
        Math.abs(a.y - s.y) < 2 &&
          Math.abs(a.x - s.x) < 2 &&
          Math.abs(a.width - s.width) < 2,
        JSON.stringify({ a, s }),
      );
    }
    assert.equal(await q("canvas").count(), 1);
  };
  const submit = async (text) => {
    const count = await q("[data-from=nexo]").count();
    await q("textarea").fill(text);
    await click("#nexo [type=submit]");
    await q("[data-from=nexo]").nth(count).waitFor();
  };
  await p.goto(base + (mobile ? "/" : "/es/") + "?modo=cpu#proyectos");
  await shown("[data-renderer=cpu]");
  await panel("floating");
  await click("[data-action=chat]");
  await panel("chat");
  assert.equal(await q("[data-topic]:visible").count(), 6);
  assert.equal(
    await q("textarea").getAttribute("placeholder"),
    mobile ? "Type your question…" : "Escribe tu pregunta…",
  );
  assert.equal(await q("[data-companion]").getAttribute("data-cue"), "chat");
  await click("[data-close]");
  await hidden("#nexo");
  await panel("floating");
  await click("[data-action=mic]");
  await panel("voice");
  await state("ready");
  await click("[data-mute]");
  await state("error");
  assert.match(await q(".nexo-caption p").innerText(),/no disponible|unavailable/);
  await q("#nexo-voice").press("ArrowLeft");
  await panel("chat");
  await submit(mobile ? "Projects" : "Proyectos");
  await shown("[data-from=nexo]");
  await shown("[data-cue=explore]");
  assert.match(await q("[data-from=nexo]").innerText(), /Eurolab/);
  await click('#nexo a[href="#proyectos"]');
  await hidden("#nexo");
  await panel("floating");
  await click("[data-action=chat]");
  await panel("chat");
  const field = q("textarea");
  await field.fill("   ");
  await field.press("Enter");
  assert.equal(await q("[data-from=visitor]").count(), 1);
  await field.fill("CV");
  const h = (await field.boundingBox()).height;
  await field.press("Shift+Enter");
  assert.ok((await field.boundingBox()).height > h);
  await field.press("Enter");
  await shown('#nexo a[href^="/cv/"]');
  assert.equal(
    await q('#nexo a[href^="/cv/"]').getAttribute("href"),
    "/cv/Alexis-Rivera-" + (mobile ? "Resume-EN" : "CV-ES") + ".pdf",
  );
  await submit("WhatsApp");
  await shown('#nexo a[href="https://wa.me/524731633091"]');
  await shown(
    '#nexo a[href="https://www.linkedin.com/in/alex-rivera-webdev/"]',
  );
  await submit('<img src="a" onerror="alert(1)">');
  assert.equal(await q("#nexo img").count(), 0);
  assert.match(await q("[data-from=nexo]").last().innerText(), /Local/);
  await click("[data-minimize]");
  await panel("floating");
  await p.waitForTimeout(270);
  assert.ok(
    await q("[data-action=chat]").evaluate((e) => e === document.activeElement),
    "focus on minimize",
  );
  await click("[data-action=chat]");
  await panel("chat");
  assert.equal(await q("[data-from=visitor]").count(), 4);
  await click("[data-close]");
  await shown("[role=alertdialog]");
  await p.keyboard.press("Escape");
  await hidden("[role=alertdialog]");
  assert.equal(await q("[data-from=visitor]").count(), 4);
  if (mobile) {
    await p.setViewportSize({ width: 320, height: 365 });
    await field.focus();
    await p.waitForTimeout(250);
    const input = await field.boundingBox(),
      close = await q("[data-close]").boundingBox();
    assert.ok(input.y + input.height <= 365 && close.y >= 0);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      320,
    );
    await p.setViewportSize({ width, height });
  }
  await click("#nexo-voice");
  await panel("voice");
  await state("ready");
  await click("#nexo-chat");
  await panel("chat");
  assert.equal(await q("[data-from=visitor]").count(), 4);
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await p.waitForTimeout(300);
  await panel("chat");
  await click("[data-close]");
  await click("[data-clear]");
  await hidden("#nexo");
  await panel("hero");
  assert.equal(await q("[data-from]").count(), 0);
  assert.equal(
    await p.evaluate(
      () =>
        performance
          .getEntriesByType("resource")
          .filter((e) => e.name.endsWith(".glb")).length,
    ),
    1,
  );
  assert.deepEqual(errors, []);
  console.log(
    "✓ Nexo",
    width,
    "px, chat, enlaces, voz, foco, seguridad, historial, Hero y modelo único",
  );
  await p.close();
}
try {
  await Promise.all([check(false), check(true)]);
} finally {
  await b.close();
}
