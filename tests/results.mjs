import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const viewports = [
  { name: 'escritorio', width: 1440, height: 1000, touch: false },
  { name: 'tablet', width: 768, height: 1024, touch: true },
  { name: 'móvil', width: 390, height: 844, touch: true },
  { name: 'móvil estrecho', width: 320, height: 760, touch: true },
];

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });

async function scrollTo(page, selector) {
  await page.locator(selector).evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
}

async function verifyLayout(page, width) {
  await page.goto(baseURL);
  const mobile = width < 960;
  if (mobile) await page.getByRole('button', { name: 'Abrir menú' }).click();
  const navigation = page.getByRole('navigation', { name: mobile ? 'Navegación móvil' : 'Navegación principal' });
  await navigation.getByRole('link', { name: 'Resultados', exact: true }).click();
  await page.waitForURL('**/#resultados');
  if (mobile) assert.equal(await navigation.isVisible(), false);

  const results = page.locator('#resultados');
  await page.waitForFunction(() => {
    const heading = document.getElementById('results-title')?.getBoundingClientRect();
    return heading && heading.top >= 0 && heading.bottom <= innerHeight;
  });
  assert.ok(await results.getByRole('heading', { name: 'Construir. Conectar. Medir.' }).isVisible());
  assert.equal(await results.evaluate((node) => {
    const sections = [...node.parentElement.querySelectorAll(':scope > section')];
    return sections[sections.indexOf(node) - 1]?.id;
  }), 'proyectos');
  const cards = results.getByRole('article');
  const cardTitles = (await cards.getByRole('heading', { level: 3 }).allTextContents()).map((title) => title.trim());
  assert.deepEqual(cardTitles, ['50+ Proyectos web desarrollados', '40+ Automatizaciones realizadas', '4+ Años de experiencia']);

  const [projects, automation, experience] = await Promise.all((await cards.all()).map((card) => card.boundingBox()));
  if (width > 896) {
    assert.ok(projects.x + projects.width < automation.x);
    assert.equal(automation.x, experience.x);
    assert.ok(Math.abs(projects.y + projects.height - experience.y - experience.height) < 1, 'las tarjetas deben terminar a la misma altura');
  } else {
    assert.equal(projects.x, automation.x);
    assert.equal(automation.x, experience.x);
    assert.ok(projects.y + projects.height < automation.y && automation.y + automation.height < experience.y);
  }

  const sectors = await results.locator('.results-sectors li').evaluateAll((items) => items.map((item) => ({
    title: item.textContent, x: item.getBoundingClientRect().x, y: item.getBoundingClientRect().y,
  })));
  assert.deepEqual(sectors.map(({ title }) => title), [
    'Inmobiliario', 'Farmacéutico', 'Industria', 'Juguetería', 'Tecnología', 'Nutrición', 'Seguros', 'Formación',
  ]);
  for (let row = 0; row < 4; row++) {
    assert.equal(sectors[row].y, sectors[row + 4].y);
    assert.ok(sectors[row].x < sectors[row + 4].x);
  }

  const flowLabels = results.locator('.results-flow-graphic:visible text');
  assert.deepEqual(await flowLabels.allTextContents(), ['Sitio web', 'Redes sociales', 'Automatización', 'CRM', 'WhatsApp']);
  assert.ok(await flowLabels.evaluateAll((items) => items.every((item) => {
    const label = item.getBoundingClientRect();
    const box = item.parentElement.querySelector('rect').getBoundingClientRect();
    return label.height >= 12 && label.left >= box.left && label.right <= box.right;
  })), 'las cinco etiquetas del diagrama deben caber dentro de los nodos');

  const years = results.locator('.results-years li');
  assert.deepEqual(await years.allTextContents(), ['1 año', '2 años', '3 años', '4 años']);
  assert.ok(await years.evaluateAll((items) => items.every((item, index) =>
    getComputedStyle(item).opacity === '1' &&
    (!index || items[index - 1].getBoundingClientRect().right < item.getBoundingClientRect().left))));
  assert.equal(await results.evaluate((node) => node.getAnimations({ subtree: true }).length), 0, 'sin animaciones con movimiento reducido');
  assert.equal(await results.locator('.results-trajectory-step').evaluate((node) => getComputedStyle(node).strokeDasharray), 'none');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);

  await results.getByRole('link', { name: 'Ver proyectos', exact: true }).click();
  await page.waitForURL('**/#proyectos');
  await page.waitForFunction(() => {
    const top = document.getElementById('proyectos').getBoundingClientRect().top;
    return top >= 0 && top < 120;
  });
}

async function verifyMotion(page, touch) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (!touch) await page.mouse.move(1, 1);
  await page.evaluate(() => {
    window.flowStages = [];
    window.trajectoryStages = [];
    const flow = document.querySelector('[data-results-flow]');
    const trajectory = document.querySelector('[data-results-trajectory]');
    flow.addEventListener('animationstart', ({ target, animationName }) => {
      if (animationName === 'results-flow-activate') {
        window.flowStages.push('centro');
      } else if (animationName === 'results-flow-travel') {
        window.flowStages.push(target.classList.contains('results-flow-pulse--output') ? 'salida' : 'entrada');
      }
    });
    trajectory.addEventListener('animationstart', ({ target }) => {
      if (target.matches('.results-milestone')) {
        window.trajectoryStages.push([...trajectory.querySelectorAll('.results-milestone')].indexOf(target));
      }
    });
  });

  const dots = page.locator('.results-dot-layer');
  await scrollTo(page, '[data-results-flow]');
  await page.waitForFunction(() => window.flowStages.length >= 5);
  const sequence = ['entrada', 'entrada', 'centro', 'salida', 'salida'];
  assert.deepEqual(await page.evaluate(() => window.flowStages), sequence);

  if (!touch) {
    const flow = page.locator('[data-results-flow]');
    await flow.hover();
    await page.waitForFunction(() => window.flowStages.length >= 10);
    assert.deepEqual(await page.evaluate(() => window.flowStages), [...sequence, ...sequence]);
    const activePulse = flow.locator('.results-flow-graphic:visible .results-flow-pulse--output').first();
    assert.equal(await activePulse.evaluate((node) => getComputedStyle(node).animationIterationCount), '1');
  }

  await scrollTo(page, '[data-results-trajectory]');
  await page.waitForSelector('[data-results-trajectory][data-revealed]');
  const trace = page.locator('.results-trajectory-step');
  assert.equal(await trace.evaluate((node) => getComputedStyle(node).animationDuration), '1s');
  await page.waitForFunction(() => window.trajectoryStages.length >= 4);
  assert.deepEqual(await page.evaluate(() => window.trajectoryStages), [0, 1, 2, 3]);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.results-trajectory-step')).strokeDashoffset === '0px');

  if (!touch) {
    const marker = page.locator('.results-milestone-marker').last();
    const restingColor = await marker.evaluate((node) => getComputedStyle(node).fill);
    await marker.hover();
    assert.notEqual(await marker.evaluate((node) => getComputedStyle(node).fill), restingColor);
  }

  await scrollTo(page, '[data-results-dots]');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.results-dot-layer')).animationPlayState === 'running');
  assert.equal(await dots.evaluate((node) => getComputedStyle(node).animationDuration), '24s');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.results-dot-layer')).animationPlayState === 'paused');
}

try {
  for (const { name, width, height, touch } of viewports) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch });
    await verifyLayout(page, width);
    await verifyMotion(page, touch);
    await page.close();
    console.log(`✓ Resultados en ${name} (${width}×${height})`);
  }
} finally {
  await browser.close();
}
