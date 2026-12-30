import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const viewports = [
  { name: 'escritorio', width: 1440, height: 1000, columns: 4, touch: false },
  { name: 'tablet', width: 768, height: 1024, columns: 2, touch: true },
  { name: 'móvil', width: 390, height: 844, columns: 1, touch: true },
];
const expectedTools = [
  ['WordPress', 'WooCommerce', 'Shopify', 'Astro', 'React', 'Next.js', 'JavaScript', 'PHP', 'Tailwind', 'Codex', 'Claude Code'],
  ['SEO técnico', 'GEO', 'AEO', 'Semrush', 'Ahrefs', 'Rank Math', 'OpenSEO'],
  ['GA4 Google Analytics 4', 'Google Tag Manager', 'Google Search Console', 'Microsoft Clarity', 'Rendimiento web'],
  ['n8n', 'Apps Script', 'Zapier', 'HubSpot', 'GoHighLevel', 'Kommo', 'Odoo'],
];
const cardIds = ['development', 'positioning', 'measurement', 'integrations'].map((id) => `stack-${id}-title`);

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });

async function verifyLayout(page, { width, columns }) {
  await page.goto(baseURL);
  const mobileMenu = width < 960;
  if (mobileMenu) await page.getByRole('button', { name: 'Abrir menú' }).click();
  const nav = page.getByRole('navigation', { name: mobileMenu ? 'Navegación móvil' : 'Navegación principal' });
  await nav.getByRole('link', { name: 'Stack', exact: true }).click();
  await page.waitForURL('**/#stack');
  if (mobileMenu) assert.equal(await nav.isVisible(), false);

  const stack = page.locator('#stack');
  const cards = stack.getByRole('article');
  assert.ok(await stack.getByRole('heading', { name: 'Un stack para construir, conectar y medir' }).isVisible());
  assert.deepEqual(await cards.getByRole('heading', { level: 3 }).allTextContents(),
    ['Desarrollo', 'Posicionamiento', 'Medición', 'Integraciones']);
  assert.equal(await stack.evaluate((section) => {
    const sections = [...section.parentElement.querySelectorAll(':scope > section')];
    return sections[sections.indexOf(section) - 1]?.id;
  }), 'resultados');

  const links = stack.getByRole('link', { name: 'Ver proyectos', exact: true });
  assert.equal(await links.count(), 4);
  for (let index = 0; index < 4; index++) {
    const toolLabels = await cards.nth(index).locator('.stack-tool').allTextContents();
    assert.deepEqual(toolLabels.map((text) => text.replace(/\s+/g, ' ').trim()), expectedTools[index]);
    assert.equal(await links.nth(index).getAttribute('href'), '#proyectos');
  }
  const placements = await cards.evaluateAll((elements) => elements.map((element) => {
    const { top, left, bottom } = element.getBoundingClientRect();
    const { bottom: linkBottom } = element.querySelector('a').getBoundingClientRect();
    return { top, left, bottom, linkBottom, background: getComputedStyle(element).backgroundColor };
  }));
  assert.equal(new Set(placements.map(({ left }) => left)).size, columns);
  for (let index = 0; index < placements.length; index += columns) {
    const row = placements.slice(index, index + columns);
    assert.ok(row.every((card) => card.top === row[0].top && card.bottom === row[0].bottom && card.linkBottom === row[0].linkBottom));
  }
  assert.deepEqual(placements.map(({ background }) => background),
    ['rgb(255, 255, 255)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', 'rgb(11, 24, 48)']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert.equal(await stack.locator('.stack-dots').count(), 2);
  assert.equal(await cards.locator('.stack-dots').count(), 0);

  await page.waitForFunction(() => [...document.querySelectorAll('#stack img')].every((img) => img.complete && img.naturalWidth > 0));
  await page.waitForFunction(() => [...document.querySelectorAll('#stack use')].every((logo) => logo.getBBox().width > 0));
  const openSeo = stack.locator('.stack-tool').filter({ has: page.getByText('OpenSEO', { exact: true }) });
  assert.equal(await openSeo.locator('img').getAttribute('src'), '/stack/openseo.webp');
  assert.ok(await openSeo.getByText('OpenSEO', { exact: true }).isVisible());
  const outlineIcons = await stack.locator('.stack-card--positioning .stack-tool svg[stroke="currentColor"]').evaluateAll(
    (icons) => icons.map((icon) => [icon.getAttribute('viewBox'), icon.getAttribute('stroke-width'), getComputedStyle(icon).color]),
  );
  assert.deepEqual(outlineIcons.slice(0, 3), Array.from({ length: 3 }, () => outlineIcons[0]));
  const aeo = stack.locator('.stack-tool').filter({ has: page.getByText('AEO', { exact: true }) });
  assert.equal(await aeo.locator('svg path').count(), 3);

  assert.equal(await stack.evaluate((section) => section.getAnimations({ subtree: true }).length), 0);
  assert.equal(await stack.locator('.stack-halo').evaluate((halo) => getComputedStyle(halo).animationName), 'none');
  assert.ok(await cards.evaluateAll((elements) => elements.every((element) => getComputedStyle(element).opacity === '1')));

  await links.last().click();
  await page.waitForURL('**/#proyectos');
}

async function verifyMotion(page, { touch, width }) {
  await page.goto(baseURL);
  const stack = page.locator('#stack');
  await page.waitForSelector('[data-stack-motion]', { state: 'attached' });
  const cards = stack.getByRole('article');
  const halo = stack.locator('.stack-halo');
  const dots = stack.locator('.stack-dots-motion');
  assert.ok(await cards.evaluateAll((elements) => elements.every((element) => getComputedStyle(element).opacity === '0')));
  assert.equal(await halo.evaluate((element) => getComputedStyle(element).animationPlayState), 'paused');
  assert.deepEqual(await dots.evaluateAll((layers) => layers.map((layer) => {
    const { animationDuration, animationDelay, animationPlayState } = getComputedStyle(layer);
    return [animationDuration, animationDelay, animationPlayState];
  })), [['12s', '-1.5s', 'paused'], ['12s', '-4.5s', 'paused']]);

  // The background starts even when the visible slice is too small to reveal a card.
  const visibleRatio = await stack.evaluate((section) => {
    const { top, height } = section.getBoundingClientRect();
    window.scrollTo({ top: scrollY + top - innerHeight + 24, behavior: 'instant' });
    return (innerHeight - section.getBoundingClientRect().top) / height;
  });
  assert.ok(visibleRatio > 0 && visibleRatio < 0.15);
  await page.waitForFunction(() => [...document.querySelectorAll('#stack .stack-dots-motion')]
    .every((layer) => getComputedStyle(layer).animationPlayState === 'running'));

  await stack.evaluate((section) => {
    window.stackReveals = [];
    section.addEventListener('animationend', ({ animationName, target }) => {
      if (animationName === 'stack-card-reveal') window.stackReveals.push(target.getAttribute('aria-labelledby'));
    });
  });

  for (const [index, id] of cardIds.entries()) {
    const card = cards.nth(index);
    await card.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForFunction((label) => window.stackReveals.includes(label), id);
    assert.equal(await card.evaluate((element) => getComputedStyle(element).animationDelay), `${index * 0.06}s`);
  }
  assert.deepEqual(await page.evaluate(() => window.stackReveals), cardIds);
  assert.equal(await halo.evaluate((element) => getComputedStyle(element).animationDuration), '9s');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.stack-halo')).animationPlayState === 'running');

  const content = stack.locator('.stack-intro, .stack-card, .stack-projects-link');
  const initialBounds = await content.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
  const initialTransforms = await dots.evaluateAll((layers) => layers.map((layer) => getComputedStyle(layer).transform));
  await page.waitForFunction((transforms) => [...document.querySelectorAll('#stack .stack-dots-motion')].every((layer, index) =>
    getComputedStyle(layer).transform !== transforms[index]), initialTransforms);
  assert.deepEqual(await content.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON())), initialBounds);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);

  const initialHaloTime = await halo.evaluate((element) => element.getAnimations()[0].currentTime);
  await page.waitForFunction((initial) => document.querySelector('.stack-halo').getAnimations()[0].currentTime > initial + 50, initialHaloTime);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(() => [...document.querySelectorAll('#stack .stack-halo, #stack .stack-dots-motion')]
    .every((element) => getComputedStyle(element).animationPlayState === 'paused'));
  const pausedTime = await halo.evaluate((element) => element.getAnimations()[0].currentTime);
  const pausedDotTimes = await dots.evaluateAll((layers) => layers.map((layer) => layer.getAnimations()[0].currentTime));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await halo.evaluate((element) => element.getAnimations()[0].currentTime), pausedTime);
  assert.deepEqual(await dots.evaluateAll((layers) => layers.map((layer) => layer.getAnimations()[0].currentTime)), pausedDotTimes);
  await cards.last().evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction((initial) => document.querySelector('.stack-halo').getAnimations()[0].currentTime > initial + 50, pausedTime);
  await page.waitForFunction((times) => [...document.querySelectorAll('#stack .stack-dots-motion')].every((layer, index) =>
    layer.getAnimations()[0].currentTime > times[index]), pausedDotTimes);
  assert.deepEqual(await page.evaluate(() => window.stackReveals), cardIds);

  if (!touch) {
    const projectsLink = stack.getByRole('link', { name: 'Ver proyectos', exact: true }).first();
    await projectsLink.hover();
    await page.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.stack-card--light')).transform).m42 === -2);
    assert.equal(await cards.first().evaluate((card) => getComputedStyle(card).borderColor), 'rgb(145, 173, 251)');

    await page.mouse.move(1, 1);
    await projectsLink.focus();
    assert.ok(await cards.first().evaluate((card) => card.matches(':focus-within')));
    await page.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.stack-card--light')).transform).m42 === -2);

    const integrationLink = stack.getByRole('link', { name: 'Ver proyectos', exact: true }).last();
    await integrationLink.focus();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.stack-halo')).opacity === '1');
  }
}

try {
  for (const viewport of viewports) {
    const { name, width, height, touch } = viewport;
    const options = { viewport: { width, height }, hasTouch: touch };
    const reduced = await browser.newPage({ ...options, reducedMotion: 'reduce' });
    reduced.setDefaultTimeout(8000);
    await verifyLayout(reduced, viewport);
    await reduced.close();

    const animated = await browser.newPage({ ...options, reducedMotion: 'no-preference' });
    animated.setDefaultTimeout(8000);
    await verifyMotion(animated, viewport);
    await animated.close();
    console.log(`✓ Stack en ${name} (${width}×${height})`);
  }
} finally {
  await browser.close();
}
