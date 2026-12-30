// Browser regression of direct shortcuts, safe incremental formatting and quotas.
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { app } from "../server/index.ts";
import { config } from "../server/config.ts";

let calls = 0;
config.minute = 1;
config.daily = 1;
let release;
const resume = new Promise((resolve) => {
  release = resolve;
});
const server = app(async (_messages, _signal, emit, record) => {
  calls++;
  emit(
    "**Technical SEO** and *performance*.\n\n1. First check\n2. Second check\n\n",
  );
  await resume;
  emit("- Review the index\n- Check speed\n\n**Next");
  emit(" steps**\n\n<img src=x onerror=alert(1)> [link](javascript:alert(1))");
  record({ prompt_tokens: 100, completion_tokens: 24 });
}, ":memory:").listen(0, "127.0.0.1");
await once(server, "listening");
config.port = server.address().port;
const base = "http://127.0.0.1:" + config.port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--disable-webgl"],
});
const errors = [];
try {
  for (const [width, height, route] of [
    [1440, 960, "/es/"],
    [768, 1024, "/"],
    [390, 844, "/es/"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 1000,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(10000);
    let posts = 0;
    p.on("request", (r) => {
      if (r.url().includes("/api/nexo/")) posts++;
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", async (d) => {
      errors.push(d.message());
      await d.dismiss();
    });
    const q = (s) => p.locator(s),
      b = q("[data-from=nexo]").last(),
      open = async () => {
        await q("[data-action=chat]").click();
        await q("#nexo form textarea").waitFor();
      };
    const ask = async (text) => {
      const field = q("#nexo form textarea");
      await field.fill(text);
      await field.press("Enter");
    };
    await p.goto(base + route + "?modo=cpu");
    if (width < 960)
      await p
        .locator("[data-robot-anchor]")
        .evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
    await open();
    if (width === 1440) {
      await ask("How would Alexis approach a technical SEO audit?");
      await b.locator("ol li").nth(1).waitFor();
      assert.equal(await b.locator("strong").innerText(), "Technical SEO");
      assert.equal(await b.locator("em").innerText(), "performance");
      assert.equal(await b.locator(".nexo-source").count(), 0);
      release();
      await b.locator(".nexo-source").waitFor();
      assert.equal(await b.locator("ul li").count(), 2);
      assert.equal(await b.locator("strong").last().innerText(), "Next steps");
      assert.equal(await b.locator("img,script,a:not([href^='#'])").count(), 0);
      assert.doesNotMatch(await b.innerText(), /\*\*/);
      assert.equal(await b.getAttribute("lang"), "en");
      assert.equal(await b.locator("a").first().innerText(), "Explore skills");
      await ask("How would Alexis approach another technical SEO audit?");
      await p.getByText("The AI request limit", { exact: false }).waitFor();
      assert.equal(calls, 1);
      await ask("Where can I get his resume?");
      await p.getByText("Download CV", { exact: true }).first().waitFor();
      assert.match(
        await b.locator("a").first().getAttribute("href"),
        /Resume-EN/,
      );
      await ask("What does a Shopify website cost?");
      await p.getByText("Prepare message", { exact: true }).waitFor();
      assert.equal(await b.locator("a").innerText(), "Contact via WhatsApp");
      assert.equal(calls, 1);
      await q("[data-new]").click();
      await q("[data-clear]").click();
    }
    const initial = posts;
    const buttons = () => q("[data-topic]:visible").allTextContents();
    const labels = await buttons();
    assert.equal(labels.length, 6);
    for (const [topic, id] of Object.entries({
      cv: null,
      projects: "proyectos",
      experience: "experiencia",
      skills: "stack",
      services: "stack",
      contact: "contacto",
    })) {
      const btn = q("[data-topic=" + topic + "]");
      if (id) {
        await btn.click();
        await q("#nexo").waitFor({ state: "hidden" });
        await p.waitForFunction((id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return (
            location.hash === "#" + id && r.top < innerHeight && r.bottom > 0
          );
        }, id);
        await open();
      } else {
        const [tab] = await Promise.all([p.waitForEvent("popup"), btn.click()]);
        await tab.waitForURL(
          base +
            "/cv/Alexis-Rivera-" +
            (route === "/es/" ? "CV-ES" : "Resume-EN") +
            ".pdf",
          { waitUntil: "commit" },
        );
        await tab.close();
      }
      assert.equal(posts, initial);
      assert.equal(await q("[data-from]").count(), 0);
      assert.deepEqual(await buttons(), labels);
      assert.equal(await q("[data-stop]").isVisible(), false);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    assert.equal(await q("canvas").count(), 1);
    console.log(
      "✓",
      width,
      route,
      "direct links, CV, no new POST, no extra messages, no overflow",
    );
    await p.close();
  }
  assert.deepEqual(errors, []);
  assert.equal(calls, 1);
  console.log(
    "✓ safe stream, EN actions inside ES, navigation & local after quota",
  );
} finally {
  release();
  await browser.close();
  server.closeAllConnections();
  server.close();
}
