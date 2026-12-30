// Run against the built static site. The deterministic clock controls only
// animation frames in this browser context, never in the shipped application.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4321";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
async function verify(width, height, path, kind) {
  const mobile = width <= 640;
  const reduced = kind === "reduced";
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.addInitScript((kind) => {
    let clock = 1000,
      id = 0,
      queue = new Map();
    const original = HTMLCanvasElement.prototype.getContext;
    const contexts = new Set();
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2" && kind === "poster") return null;
      const context = original.call(this, type, ...args);
      if (type === "webgl2" && context) contexts.add(context);
      return context;
    };
    window.requestAnimationFrame = (fn) => {
      queue.set(++id, fn);
      return id;
    };
    window.cancelAnimationFrame = (id) => queue.delete(id);
    window.step = (ms = 0) => {
      clock += ms;
      const jobs = queue;
      queue = new Map();
      for (const cb of jobs.values()) cb(clock);
      const root = document.querySelector("[data-companion]");
      const b = root.querySelector("[data-robot]").getBoundingClientRect();
      return {
        ...root.dataset,
        d: b.width,
        x: b.x,
        y: b.y,
        contexts: contexts.size,
      };
    };
    Object.defineProperty(window, "events", { value: [] });
    for (const kind of ["chat", "mic"])
      document.addEventListener("assistant:" + kind, () => events.push(kind));
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = () => {
        throw Error("unexpected microphone request");
      };
  }, kind);
  const step = (ms) => page.evaluate((ms) => step(ms), ms);
  const move = (where) =>
    page.evaluate((where) => {
      if (typeof where === "number")
        scrollTo({ top: where, behavior: "instant" });
      else
        document
          .querySelector(where)
          .scrollIntoView({ behavior: "instant", block: "start" });
      dispatchEvent(new Event("scroll"));
      return step();
    }, where);
  const open = async (url) => {
    await page.goto(base + url);
    await page.waitForFunction(
      () => !!document.querySelector("[data-mounted]"),
      null,
      { polling: 50 },
    );
    if (!url.includes("#") && width < 960) await move(width < 640 ? 410 : 270);
    else await step();
    if (kind !== "poster")
      await page.waitForFunction(
        (k) => step().renderer === (k === "cpu" ? "cpu" : "webgl"),
        kind,
        { polling: 80 },
      );
    return step();
  };
  try {
    const hero = await open(path);
    assert.equal(hero.mode, "hero");
    assert.equal(hero.contexts, kind === "gpu" || reduced ? 1 : 0);
    const root = page.locator("[data-companion]");
    assert.equal(await root.locator("canvas").count(), 1);
    assert.equal(await root.locator("img").isVisible(), kind === "poster");
    if (!reduced && kind !== "poster")
      assert.ok(await root.locator(".assistant-actions").isHidden());
    if (!reduced && kind !== "poster") {
      assert.equal(hero.cue, "welcome");
      for (let i = 0; i < 6; i++) await step(500);
      assert.equal((await step(155)).state, "welcome");
      assert.equal((await step(6)).state, "idle");
      await root.locator("[data-robot]").focus();
      await page.keyboard.press("Enter");
      assert.equal((await step(16)).state, "curious");
      for (let i = 0; i < 5; i++) await step(400);
    } else assert.ok(!hero.cue);
    assert.ok(await root.locator(".assistant-actions").isVisible());
    const duration = mobile ? 600 : 800;
    let pos = await move("#proyectos");
    if (!reduced) {
      assert.equal(pos.mode, "travelling");
      const half = await step(duration / 2);
      assert.ok(half.d < hero.d);
      assert.ok(await root.locator(".robot-dock").evaluate((n) => n.inert));
      pos = await step(duration / 2 + 1);
      assert.ok(pos.d < half.d);
    }
    assert.equal(pos.mode, "floating");
    assert.ok(pos.d >= (mobile ? 75 : 110) && pos.d <= (mobile ? 90 : 140));
    if (!reduced) assert.equal(pos.cue, "projects");
    const buttons = root.locator("button[data-action]");
    await page.waitForTimeout(200);
    const [a, b] = await buttons.evaluateAll((nodes) =>
      nodes.map((x) => x.getBoundingClientRect().toJSON()),
    );
    assert.equal(a.width, mobile ? 44 : 46);
    assert.equal(b.left - a.right, 10);
    assert.ok(b.right <= width && b.bottom <= height);
    for (const [index, action] of ["chat", "mic"].entries()) {
      const btn = buttons.nth(index);
      assert.ok(await btn.getAttribute("aria-label"));
      if (mobile) {
        const box = await btn.boundingBox();
        await page.touchscreen.tap(box.x + 22, box.y + 22);
      } else {
        await btn.focus();
        await page.keyboard.press("Enter");
      }
      const data = await step(30);
      assert.equal(data.cue, index ? undefined : action);
      assert.equal(data.state, index ? "idle" : "happy");
      if(index)assert.equal(await root.locator("#nexo").getAttribute("data-voice"),"ready");
      const panelMode = index ? "voice" : "chat";
      assert.equal(data.panel, panelMode);
      assert.equal((await step(400)).mode, panelMode);
      assert.equal(await root.locator("canvas").count(), 1);
      await root.locator("[data-minimize]").evaluate((el) => {
        if (el instanceof HTMLButtonElement) el.click();
      });
      await step(0);
      assert.equal((await step(400)).mode, "floating");
      await page.waitForTimeout(210);
    }
    assert.deepEqual(await page.evaluate(() => events), ["chat", "mic"]);
    for (let i = 0; i < 6; i++) await step(500);
    await page.evaluate(() =>
      document.querySelector(".project-primary").click(),
    );
    assert.ok(await page.locator("dialog[open]").isVisible());
    assert.ok(await root.evaluate((el) => el.inert));
    assert.ok(await buttons.first().isHidden());
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => !document.querySelector("[data-companion]").inert,
      null,
      { polling: 50 },
    );
    if (!reduced) assert.equal((await step()).cue, "project");
    for (let i = 0; i < 3; i++) await step(500);
    pos = await move("#experiencia");
    if (!reduced) assert.equal(pos.cue, "experience");
    for (const [sel, cue] of [
      [".experience-cv", "resume"],
      [".social-link--whatsapp", "contact"],
      ['footer a[href="#contacto"]', "contact"],
    ]) {
      await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        el.addEventListener("click", (e) => e.preventDefault(), { once: true });
        el.click();
      }, sel);
      assert.equal((await step()).cue, cue);
    }
    const pdf = path.startsWith("/es/")
      ? "Alexis-Rivera-CV-ES.pdf"
      : "Alexis-Rivera-Resume-EN.pdf";
    assert.equal(
      await page
        .locator('a[href="/cv/' + pdf + '"][target="_blank"][rel~="noopener"]')
        .count(),
      4,
    );
    const response = await page.request.get(base + "/cv/" + pdf);
    assert.equal((await response.body()).subarray(0, 4).toString(), "%PDF");
    for (let i = 0; i < 3; i++) {
      await move(0);
      await step(170);
      await move("#stack");
      await step(120);
    }
    await move(mobile ? 410 : width < 960 ? 270 : 0);
    for (let i = 0; i < 6; i++) pos = await step(400);
    assert.equal(pos.mode, "hero");
    assert.ok(Math.abs(pos.d - hero.d) < 1);
    assert.equal(pos.contexts, hero.contexts);
    assert.equal(
      await page.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((e) => e.name.endsWith(".glb")).length,
      ),
      kind === "poster" ? 0 : 1,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    if (kind === "gpu") {
      const second = await open(mobile ? "/" : "/es/");
      assert.ok(!second.cue);
      assert.equal(
        (await open(mobile ? "/es/#experiencia" : "/#experiencia")).mode,
        "floating",
      );
    }
    console.log(
      "✓",
      width,
      path,
      kind,
      Math.round(hero.d),
      "→",
      Math.round(a.width),
      "px (botón)",
    );
  } finally {
    await page.close();
  }
}
try {
  for (const spec of [
    [1440, 960, "/", "gpu"],
    [390, 844, "/es/", "gpu"],
    [768, 1024, "/es/", "reduced"],
    [375, 812, "/", "poster"],
    [1280, 800, "/es/?modo=cpu", "cpu"],
  ])
    await verify(...spec);
  assert.deepEqual(errors, []);
  console.log("✓ Sin errores de página ni de consola");
} finally {
  await browser.close();
}
