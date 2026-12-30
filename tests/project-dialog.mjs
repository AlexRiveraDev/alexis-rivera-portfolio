import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const projects = JSON.parse(await readFile(new URL('../src/data/projects.json', import.meta.url), 'utf8'));
const dna = projects.find((project) => project.id === 'grupo-dna');
const courses = projects.find((project) => project.id === 'dna-cursos');
const captures = [dna.desktop, dna.mobile].map((asset) => new URL('/' + asset.src, baseURL).pathname);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});

async function verifyDialog(viewport, mobile) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(8000);
  const requests = new Set();
  page.on('request', (request) => requests.add(new URL(request.url()).pathname));
  await page.goto(new URL('#proyectos', baseURL).href);
  const dialog = page.locator('[data-project-dialog]');
  const carousel = page.locator('[data-carousel]');
  const activate = (control) => mobile ? control.tap() : control.click();

  await dialog.evaluate((element) => {
    window.projectDialogAnimations = [];
    element.addEventListener('animationstart', (event) => {
      if (event.target !== element) return;
      const style = getComputedStyle(element, event.pseudoElement || null);
      const animation = element.getAnimations({ subtree: true }).find((item) => item.animationName === event.animationName);
      const frames = animation?.effect?.getKeyframes().map((frame) => ({
        opacity: Number(frame.opacity),
        scale: frame.transform ? new DOMMatrix(frame.transform).a : null,
      }));
      window.projectDialogAnimations.push({
        name: event.animationName,
        startTime: animation?.startTime,
        duration: parseFloat(style.animationDuration),
        easing: style.animationTimingFunction,
        frames,
      });
    });
  });

  async function open(trigger, animated) {
    const previous = await page.evaluate(() => window.projectDialogAnimations.length);
    await activate(trigger);
    await dialog.waitFor({ state: 'visible' });
    if (animated) {
      await page.waitForFunction((count) => window.projectDialogAnimations.length >= count + 2, previous);
      const runs = await page.evaluate((count) => window.projectDialogAnimations.slice(count), previous);
      const panel = runs.find((run) => run.name === 'project-dialog-open');
      const backdrop = runs.find((run) => run.name === 'project-backdrop-open');
      assert.deepEqual(panel.frames.map((frame) => frame.opacity), [0, 1]);
      assert.ok(Math.abs(panel.frames[0].scale - .92) < .000001);
      assert.equal(panel.frames[1].scale, 1);
      assert.deepEqual(backdrop.frames.map((frame) => frame.opacity), [0, 1]);
      assert.equal(panel.duration, .22);
      assert.equal(backdrop.duration, panel.duration);
      assert.equal(panel.easing, 'cubic-bezier(0.22, 1, 0.36, 1)');
      assert.equal(backdrop.easing, panel.easing);
      assert.equal(backdrop.startTime, panel.startTime);
      await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((item) => item.finished)));
    } else {
      assert.deepEqual(await dialog.evaluate((element) => [
        getComputedStyle(element).animationName,
        getComputedStyle(element, '::backdrop').animationName,
        getComputedStyle(element).opacity,
        getComputedStyle(element, '::backdrop').opacity,
      ]), ['none', 'none', '1', '1']);
    }
    assert.ok(await dialog.locator('[data-dialog-close]').and(page.locator(':focus')).count());
  }

  async function close(trigger, dismiss) {
    await dismiss();
    await dialog.waitFor({ state: 'hidden' });
    await trigger.and(page.locator(':focus')).waitFor({ state: 'attached' });
  }

  async function verifyCover(card) {
    await card.scrollIntoViewIfNeeded();
    const cover = card.locator('img.project-cover').first();
    const image = await cover.evaluate(async (element) => {
      await element.decode();
      return {
        source: element.currentSrc,
        ratio: element.naturalWidth / element.naturalHeight,
        aspectRatio: getComputedStyle(element).aspectRatio,
      };
    });
    assert.match(image.source, /\/proyectos\/grupo-dna\/portada-(480|960)\.webp$/);
    assert.ok(Math.abs(image.ratio - 5 / 4) < .005);
    assert.equal(image.aspectRatio, '5 / 4');
  }

  async function verifyDna() {
    assert.equal(await dialog.locator('[data-dialog-title]').textContent(), dna.title);
    assert.deepEqual(await dialog.locator('[data-dialog-description] li').allTextContents(), dna.description.slice(1));
    assert.ok(await dialog.locator('[data-dialog-link]').isHidden());
    for (const [view, label] of [['desktop', 'Escritorio'], ['mobile', 'Móvil']]) {
      if (mobile) await activate(dialog.getByRole('tab', { name: label, exact: true }));
      const pane = dialog.locator('[data-dialog-image="' + view + '"]');
      const image = pane.locator('img');
      await image.waitFor({ state: 'visible' });
      assert.equal(await image.getAttribute('alt'), dna[view].alt);
      const geometry = await image.evaluate(async (element) => {
        await element.decode();
        const viewport = element.parentElement;
        const rect = element.getBoundingClientRect();
        return {
          top: viewport.scrollTop,
          offset: rect.top - viewport.getBoundingClientRect().top - viewport.clientTop,
          ratio: Math.abs(rect.height - rect.width * element.naturalHeight / element.naturalWidth),
        };
      });
      assert.equal(geometry.top, 0);
      assert.ok(Math.abs(geometry.offset) < 1 && geometry.ratio < 1);
      assert.ok(await pane.evaluate((element) => {
        element.scrollTop = 160;
        return element.scrollTop > 0;
      }));
    }
  }

  await activate(carousel.getByRole('button', { name: 'Pausar avance automático' }));
  await activate(carousel.getByRole('button', { name: 'Proyecto anterior' }));
  assert.equal(await carousel.locator('[data-counter]').textContent(), '20 / 20');
  const slide = carousel.getByRole('button', { name: 'Ver caso de Grupo DNA', exact: true });
  await verifyCover(slide);
  for (const capture of captures) assert.ok(!requests.has(capture), 'Carga de captura antes de abrir el popup');
  await open(slide, true);
  await verifyDna();
  for (const capture of captures) assert.ok(requests.has(capture), 'Captura solicitada al abrir el popup');
  await close(slide, () => activate(dialog.locator('[data-dialog-close]')));

  await activate(carousel.locator('[data-catalog-open]'));
  const catalog = page.locator('[data-catalog]');
  const dnaCard = catalog.locator('[data-open-case="grupo-dna"]');
  await verifyCover(dnaCard);
  await open(dnaCard, true);
  await verifyDna();
  await close(dnaCard, () => mobile ? page.touchscreen.tap(2, 2) : page.mouse.click(2, 2));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const coursesCard = catalog.locator('[data-open-case="dna-cursos"]');
  await open(coursesCard, false);
  assert.equal(await dialog.locator('[data-dialog-title]').textContent(), courses.title);
  assert.equal(await dialog.locator('[data-dialog-link]').getAttribute('href'), courses.url);
  await close(coursesCard, () => page.keyboard.press('Escape'));
  await page.close();
  console.log('✓ ' + viewport.width + ' px: animación de ambos accesos, capturas de Grupo DNA, cierres, foco y movimiento reducido');
}

try {
  await verifyDialog({ width: 1440, height: 1000 }, false);
  await verifyDialog({ width: 390, height: 844 }, true);
} finally {
  await browser.close();
}
