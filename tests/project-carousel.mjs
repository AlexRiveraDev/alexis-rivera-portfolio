import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const projectURL = new URL('#proyectos', baseURL).href;
const websites = JSON.parse(await readFile(new URL('../src/data/projects.json', import.meta.url), 'utf8'))
  .filter((project) => project.category === 'web')
  .sort((a, b) => a.order - b.order);
const projectIds = websites.map((project) => project.id);
const total = String(websites.length).padStart(2, '0');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});

async function verifyPosition(carousel, index) {
  const current = String(index + 1).padStart(2, '0');
  assert.equal(await carousel.locator('[data-counter]').textContent(), current + ' / ' + total);
  assert.equal(await carousel.locator('[data-slide][data-offset="0"]').getAttribute('data-slide'), websites[index].id);
  assert.equal(await carousel.locator('progress').evaluate((bar) => bar.value), index + 1);
}

async function verifyCatalog(page, carousel) {
  await carousel.getByRole('button', { name: 'Ver todos los proyectos (' + websites.length + ')', exact: true }).click();
  const catalog = page.locator('[data-catalog]');
  const cards = catalog.locator('.project-grid-card');
  assert.deepEqual(await cards.evaluateAll((items) => items.map((item) => item.dataset.openCase)), projectIds);

  const measurements = await cards.evaluateAll((items) => items.map((item) => {
    const copy = item.querySelector('.project-grid-copy');
    const summary = copy.querySelector('span:not(.project-card-arrow)');
    const bounds = copy.getBoundingClientRect();
    const arrow = copy.querySelector('.project-card-arrow').getBoundingClientRect();
    return {
      row: Math.round(item.getBoundingClientRect().top),
      lines: Math.round(summary.getBoundingClientRect().height / parseFloat(getComputedStyle(summary).lineHeight)),
      right: bounds.right - arrow.right,
      bottom: bounds.bottom - arrow.bottom,
      arrowY: arrow.bottom,
    };
  }));
  const rowPositions = [...new Set(measurements.map((card) => card.row))];
  const rows = rowPositions.map((position) => measurements.filter((card) => card.row === position));
  for (const row of rows) {
    for (const item of row) {
      assert.ok(item.right >= 16 && item.right <= 20, 'Margen derecho de la flecha');
      assert.ok(item.bottom >= 16 && item.bottom <= 20, 'Margen inferior de la flecha');
      assert.ok(Math.abs(item.arrowY - row[0].arrowY) < 1, 'Flechas alineadas en la fila');
    }
  }
  assert.ok(rows.some((row) => row.some((item) => item.lines === 1) && row.some((item) => item.lines === 2)),
    'La prueba debe incluir una fila con descripciones de una y dos líneas');
  await cards.first().locator('.project-card-arrow').click();
  assert.ok(await page.getByRole('dialog', { name: websites[0].title }).isVisible());
  await page.keyboard.press('Escape');
  await catalog.getByRole('button', { name: 'Volver al carrusel', exact: true }).click();
  assert.ok(await carousel.isVisible());
}

async function verifyDesktop() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  await page.goto(projectURL);
  const carousel = page.locator('[data-carousel]');
  assert.deepEqual(await carousel.locator('[data-slide]').evaluateAll((items) => items.map((item) => item.dataset.slide)), projectIds);
  assert.equal(await carousel.locator('progress').evaluate((bar) => bar.max), websites.length);
  await verifyPosition(carousel, 0);
  assert.equal(await carousel.getByRole('button', { name: 'Pausar avance automático' }).count(), 0);

  const next = carousel.getByRole('button', { name: 'Proyecto siguiente' });
  for (let index = 0; index < 6; index++) await next.click();
  await verifyPosition(carousel, 6);
  await next.press('End');
  await verifyPosition(carousel, websites.length - 1);
  await next.press('ArrowRight');
  await verifyPosition(carousel, 0);

  const active = carousel.locator('[data-offset="0"] button');
  await active.scrollIntoViewIfNeeded();
  const bounds = await active.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 5 });
  const dragged = await active.boundingBox();
  assert.ok(dragged.x < bounds.x - 90, 'La tarjeta acompaña el arrastre antes de soltar');
  await verifyPosition(carousel, 0);
  await page.mouse.up();
  await verifyPosition(carousel, 1);
  assert.ok(await page.locator('[data-project-dialog]').isHidden(), 'Arrastrar no abre la ficha');
  await active.click();
  assert.ok(await page.getByRole('dialog', { name: websites[1].title }).isVisible());
  await page.keyboard.press('Escape');
  await verifyCatalog(page, carousel);
  await page.close();
  console.log('✓ Escritorio: del primer al último caso, arrastre, clic y flechas alineadas en el catálogo');
}

async function verifyMobile() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(8000);
  await page.goto(projectURL);
  const carousel = page.locator('[data-carousel]');
  await verifyPosition(carousel, 0);
  const stage = carousel.locator('.project-stage');
  await stage.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 420));
  const device = await page.context().newCDPSession(page);

  async function swipe(dx, dy) {
    const target = await carousel.locator('[data-offset="0"] button').boundingBox();
    const x = Math.round(target.x + target.width / 2);
    const y = Math.round(target.y + target.height / 2);
    await device.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 5; step++) {
      const touch = { x: x + dx * step / 5, y: y + dy * step / 5 };
      await device.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touch] });
    }
    await device.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  await swipe(-100, 0);
  await verifyPosition(carousel, 1);
  assert.ok(await page.locator('[data-project-dialog]').isHidden(), 'Deslizar no abre la ficha');
  const scrollBefore = await page.evaluate(() => scrollY);
  await swipe(0, -100);
  await page.waitForFunction((before) => scrollY > before + 20, scrollBefore);
  await verifyPosition(carousel, 1);
  const next = carousel.getByRole('button', { name: 'Proyecto siguiente' });
  for (let index = 2; index < websites.length; index++) {
    await next.tap();
    await verifyPosition(carousel, index);
  }
  await next.tap();
  await verifyPosition(carousel, 0);
  await page.close();
  console.log('✓ Móvil: deslizamiento horizontal, scroll vertical y recorrido hasta el último caso');
}

async function verifyAutoplay() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(8000);
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(projectURL);
  const carousel = page.locator('[data-carousel]');
  const counter = carousel.locator('[data-counter]');
  await carousel.scrollIntoViewIfNeeded();
  await carousel.evaluate((element) => new Promise((resolve) => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= .15) {
        observer.disconnect();
        resolve();
      }
    }, { threshold: .15 });
    observer.observe(element);
  }));
  await verifyPosition(carousel, 0);

  async function staysPaused() {
    const position = await counter.textContent();
    await page.clock.runFor(5500);
    assert.equal(await counter.textContent(), position);
  }

  async function advancesAfterDelay() {
    const position = await counter.textContent();
    await page.clock.runFor(4900);
    assert.equal(await counter.textContent(), position);
    await page.clock.runFor(200);
    assert.notEqual(await counter.textContent(), position);
  }

  await advancesAfterDelay();
  await carousel.locator('[data-carousel-title]').hover();
  await staysPaused();
  await page.mouse.move(1, 1);
  await advancesAfterDelay();

  await carousel.getByRole('button', { name: 'Proyecto siguiente' }).press('End');
  await verifyPosition(carousel, websites.length - 1);
  await staysPaused();
  await page.evaluate(() => document.activeElement.blur());
  await advancesAfterDelay();
  await verifyPosition(carousel, 0);

  await carousel.getByRole('button', { name: 'Pausar avance automático' }).click();
  await page.mouse.move(1, 1);
  await staysPaused();
  await carousel.getByRole('button', { name: 'Reanudar avance automático' }).click();
  await page.mouse.move(1, 1);
  await advancesAfterDelay();

  await carousel.getByRole('button', { name: 'Ver caso', exact: true }).click();
  await page.mouse.move(1, 1);
  await staysPaused();
  await page.getByRole('button', { name: 'Cerrar ficha del proyecto' }).click();
  await page.mouse.move(1, 1);
  await advancesAfterDelay();

  await carousel.locator('[data-catalog-open]').click();
  await page.mouse.move(1, 1);
  await staysPaused();
  await page.getByRole('button', { name: 'Volver al carrusel', exact: true }).click();
  await carousel.scrollIntoViewIfNeeded();
  await page.mouse.move(1, 1);
  await advancesAfterDelay();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await staysPaused();
  await page.close();
  console.log('✓ Avance cada 5 s y pausas por cursor, teclado, control, popup, catálogo y movimiento reducido');
}

try {
  await verifyDesktop();
  await verifyMobile();
  await verifyAutoplay();
} finally {
  await browser.close();
}
