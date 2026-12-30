// Run on a local static build. The CPU preview exercises the same controller
// on virtual desktops. tests/robot.mjs separately exercises real WebGL 2.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4321";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
});
const errors = [];
async function open(width, height, touch = false, js = true) {
  const p = await b.newPage({
    viewport: { width, height },
    hasTouch: touch,
    javaScriptEnabled: js,
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  return p;
}
const go = (p, y) =>
  p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
const center = async (p) => {
  const r = await p.locator("[data-robot]").boundingBox();
  return [r.x + r.width / 2, r.y + r.height / 2];
};
const mode = (p, name) => p.waitForSelector('[data-mode="' + name + '"]');
const ready = (p) => p.waitForSelector("[data-renderer=cpu] canvas");
const canvas = (p) => p.locator("[data-robot] canvas");
const hint = (p) => p.locator(".cursor-hint");
const poster = (p) => p.locator("[data-robot] img");
const lower = (p) =>
  p.evaluate(() =>
    scrollBy({
      top:
        document.querySelector(".experience-cv").getBoundingClientRect().top -
        innerHeight * 0.72,
      behavior: "instant",
    }),
  );
async function loading() {
  const p = await open(1280, 800);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  await p.route("**/*.glb", async (route) => {
    await gate;
    await route.continue();
  });
  await p.goto(base + "/es/?modo=cpu");
  await p.waitForTimeout(1450);
  assert.equal(await poster(p).isVisible(), false);
  assert.equal(await canvas(p).isVisible(), false);
  await lower(p);
  await mode(p, "floating");
  const anchor = await center(p);
  release();
  await ready(p);
  await p.waitForFunction(
    () => document.querySelector("[data-robot] canvas").style.opacity === "1",
  );
  assert.deepEqual(await center(p), anchor);
  assert.equal(await poster(p).isVisible(), false);
  await p.close();
  const fail = await open(1280, 800);
  await fail.route("**/*.glb", (r) => r.fulfill({ body: "invalid glb" }));
  await fail.goto(base + "/?modo=cpu");
  await fail.waitForSelector("[data-renderer=poster] img");
  await fail.waitForTimeout(1000);
  assert.equal(await canvas(fail).isVisible(), false);
  await fail.close();
  const off = await open(1280, 800, false, false);
  await off.goto(base + "/es/");
  await poster(off).waitFor({ state: "visible" });
  await off.close();
  console.log(
    "✓ Carga lenta, scroll antes de la aparición, modelo inválido y sin JavaScript",
  );
}
async function touch(p, dx, dy) {
  const [x, y] = await center(p);
  const client = await p.context().newCDPSession(p);
  const emit = (type, f) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" ? [] : [{ x: x + dx * f, y: y + dy * f }],
    });
  await emit("touchStart", 0);
  for (let i = 1; i <= 6; i++) await emit("touchMove", i / 6);
  if (dx)
    assert.equal(
      await p.locator("[data-robot]").getAttribute("data-rotation"),
      "drag",
    );
  await emit("touchEnd", 1);
  await client.detach();
}
async function checkPosition(p, width, height) {
  await p.setViewportSize({ width, height });
  await lower(p);
  await mode(p, "floating");
  await p.waitForTimeout(300);
  const measurements = await p.evaluate(async () => {
    const rect = (s) => document.querySelector(s).getBoundingClientRect();
    const coords = [];
    const cv = rect(".experience-cv").top + scrollY;
    const ys = [
      "#proyectos",
      "#resultados",
      "#stack",
      "#experiencia",
      "#contacto",
    ].map((s) => rect(s).top + scrollY);
    const samples = [
      ...ys.slice(0, 3),
      ...Array.from({ length: 25 }, (_, i) => cv - innerHeight * (1 - i / 24)),
      ys[3],
      ys[4],
      document.body.scrollHeight,
    ];
    for (const top of samples) {
      scrollTo({ top, behavior: "instant" });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const a = rect(".assistant-actions"),
        r = rect("[data-robot]"),
        d = rect(".robot-dock");
      coords.push([
        document.documentElement.clientWidth - d.right,
        innerHeight - d.bottom,
        innerHeight - a.bottom,
        r.x,
        r.y,
        a.x,
        a.y,
      ]);
    }
    return coords;
  });
  const margin = width <= 640 ? 16 : 24;
  for (const row of measurements) {
    for (const edge of row.slice(0, 3))
      assert.ok(Math.abs(edge - margin) < 1, JSON.stringify(row));
    assert.deepEqual(row, measurements[0]);
  }
  await p.locator(".footer-back-top").click({ trial: true, timeout: 4500 });
  await go(
    p,
    await p.evaluate(
      () =>
        scrollY +
        document.querySelector(".experience-cv").getBoundingClientRect().y -
        innerHeight * 0.4,
    ),
  );
  await p.locator(".experience-cv").click({ trial: true, timeout: 4500 });
  console.log(
    "✓",
    width,
    height,
    measurements.length,
    "posiciones",
    measurements[0].slice(0, 3),
    "CV y pie accesibles",
  );
}
async function interact(touchscreen) {
  const p = await open(
    ...(touchscreen ? [390, 844, true] : [1420, 785, false]),
  );
  const robot = p.locator("[data-robot]");
  const url = base + (touchscreen ? "/" : "/es/") + "?modo=cpu";
  await p.goto(url);
  if (touchscreen) await go(p, 460);
  await ready(p);
  await hint(p).waitFor();
  assert.equal(
    (await hint(p).innerText()).trim(),
    touchscreen ? "Swipe to rotate" : "Arrastra para girarme",
  );
  if (!touchscreen) {
    assert.equal(
      await p.locator("[data-companion]").getAttribute("data-cue"),
      "welcome",
    );
    await p.reload();
    await ready(p);
    await hint(p).waitFor();
    assert.equal(
      await p.locator("[data-companion]").getAttribute("data-cue"),
      null,
    );
    console.log(
      "✓ GLB en caché, bytes de red",
      await p.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .find((e) => e.name.endsWith(".glb")).transferSize,
      ),
    );
  }
  for (const floating of [false, true]) {
    if (floating) {
      await lower(p);
      await mode(p, "floating");
      await p.waitForTimeout(250);
      assert.equal(await hint(p).isVisible(), false);
    }
    const start = await center(p);
    const [x, y] = start;
    // Measure drag stability once the 300 ms entrance has finished.
    await p.locator(".assistant-actions").evaluate(el =>
      Promise.all(el.getAnimations().map(animation => animation.finished)),
    );
    const box = await p.locator(".assistant-actions").boundingBox();
    assert.ok(
      await robot.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (
          !document
            .elementFromPoint(r.left + 1, r.top + 1)
            ?.closest("[data-companion]") &&
          !document
            .elementFromPoint(r.left + r.width * 0.5, r.bottom + 5)
            ?.closest("[data-companion]")
        );
      }),
    );
    if (touchscreen) {
      await touch(p, -67, 4);
    } else {
      await p.mouse.click(x, y);
      await p.waitForSelector("[data-cue=tap]");
      await p.mouse.down();
      await p.mouse.move(x - 75, y - 32, { steps: 4 });
      assert.equal(
        await robot.evaluate((el) => getComputedStyle(el).cursor),
        "grabbing",
      );
      assert.deepEqual(await center(p), start);
      await p.mouse.up();
    }
    assert.deepEqual(await center(p), start);
    assert.deepEqual(await p.locator(".assistant-actions").boundingBox(), box);
    assert.equal(await robot.getAttribute("data-rotation"), "hold");
    assert.equal(await p.locator("[data-cue=tap]").count(), 0);
    if (!touchscreen && !floating) {
      await p.waitForSelector("[data-rotation=return]", { timeout: 7000 });
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x - 20, y + 30);
      assert.equal(await robot.getAttribute("data-rotation"), "drag");
      await p.mouse.wheel(0, 610);
      await mode(p, "floating");
      await p.mouse.up();
      await p.waitForSelector("[data-rotation]", { state: "detached" });
    }
    if (touchscreen && floating) {
      const previous = await p.evaluate(() => scrollY);
      await touch(p, 0, -115);
      await p.waitForFunction((y) => scrollY > y + 20, previous);
      await p.waitForTimeout(900);
    }
  }
  console.log(
    "✓ Ambos tamaños,",
    touchscreen
      ? "tacto y scroll"
      : "clic, arrastre, retorno interrumpido y rueda",
  );
  if (touchscreen) await checkPosition(p, 390, 844);
  else
    for (const size of [
      [1420, 785],
      [1774, 980],
      [768, 1024],
      [641, 750],
      [360, 800],
    ])
      await checkPosition(p, ...size);
  await p.close();
}
try {
  await loading();
  await interact(false);
  await interact(true);
  assert.deepEqual(errors, []);
  console.log("✓ Sin errores de consola");
} finally {
  await b.close();
}
