import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const viewports = [
  { name: 'escritorio', width: 1440, height: 1000 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'móvil', width: 390, height: 844 },
];

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const originalPdf = await readFile(new URL('../public/cv/Alexis-Rivera-CV-ES.pdf', import.meta.url));
const collapseSpace = (text) => text.replace(/\s+/g, ' ').trim();

async function checkLayout(page, width) {
  const section = page.locator('#experiencia');
  const rows = section.locator('.experience-entry');
  assert.equal(await section.count(), 1);
  assert.equal(await section.evaluate((element) => {
    const sections = [...element.parentElement.querySelectorAll(':scope > section')];
    return sections[sections.indexOf(element) - 1]?.id;
  }), 'stack');
  assert.deepEqual(await rows.locator('h3').allTextContents(), [
    'Jefe de Desarrollo Web', 'Coordinador E-commerce y Diseño Web', 'Diseñador Web',
  ]);
  assert.deepEqual((await rows.locator('.experience-dates').allTextContents()).map(collapseSpace), [
    'Marzo 2024 – Noviembre 2026', 'Octubre 2022 – Marzo 2024', 'Octubre 2021 – Agosto 2022',
  ]);
  assert.equal(await rows.first().locator('.experience-dates time').last().getAttribute('datetime'), '2026-11');
  assert.deepEqual(await rows.locator('.experience-company').allTextContents(), [
    'Keeglab (Remoto)', 'DNA Evoluciona', 'Secretaría de Cultura, San Miguel de Allende',
  ]);
  assert.deepEqual(await rows.locator('.experience-results li').allTextContents(), [
    '10 sitios activos', '14+ proyectos desarrollados', '12+ integraciones entre CRM y WhatsApp',
    '18 tiendas en línea administradas', '6 sitios especializados',
    'Recorridos virtuales con Matterport', 'Más del 50 % de los usuarios accedió al sitio mediante códigos QR',
  ]);
  const bulletCounts = await rows.evaluateAll((entries) =>
    entries.map((entry) => entry.querySelectorAll('.experience-bullets > li').length));
  assert.deepEqual(bulletCounts, [7, 8, 2]);
  assert.deepEqual(await rows.first().locator('.experience-bullets strong').allTextContents(), [
    'Devox', 'General Paint', 'Parfo Lab', 'Villabauza', 'PISO by DEVAM',
    'Platinum Flowers', 'Integraciones e infraestructura',
  ]);
  const dna = rows.filter({ has: page.getByText('DNA Evoluciona', { exact: true }) });
  assert.deepEqual(await dna.locator('.experience-bullets > li > strong:first-child').allTextContents(), [
    'Chatbot de soporte por WhatsApp',
    'Validador de autenticidad de productos',
    'Implementación de Odoo ERP',
    'Integración de inventario y pedidos con Odoo',
    'Gestión y clasificación de prospectos con HubSpot CRM',
    'Análisis de experiencia de usuario',
  ]);
  const descriptions = await rows.locator('.experience-description').allTextContents();
  for (const detail of ['1,200 leads', '1,030 colores', '780 leads', '400 palabras clave', 'Clientify']) {
    assert.ok(descriptions[0].includes(detail), detail);
  }
  assert.match(descriptions[1], /API de OpenAI.*mapas de calor/s);
  assert.match(descriptions[2], /Matterport.*Más del 50 %/s);
  assert.equal(await section.locator('.experience-timeline').evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(242, 244, 247)');

  const profile = await section.getByRole('region', { name: 'Perfil profesional' }).boundingBox();
  const timeline = await section.getByRole('list', { name: 'Trayectoria laboral' }).boundingBox();
  const skills = section.getByRole('region', { name: 'Habilidades técnicas' });
  const skillsBounds = await skills.boundingBox();
  assert.ok(profile && timeline && skillsBounds
    && profile.y + profile.height < timeline.y
    && timeline.y + timeline.height < skillsBounds.y);
  assert.match(await section.locator('.experience-profile p').innerText(), /más de 4 años.*proyectos B2B y de comercio electrónico\./s);
  assert.equal(await skills.locator('dt').count(), 6);
  const education = section.getByRole('region', { name: 'Educación y certificaciones' });
  assert.match(await education.innerText(), /Licenciatura en Economía.*Universidad de Guanajuato \(2015-2020\)/s);
  assert.equal(await education.locator('li').count(), 4);

  const layout = await rows.evaluateAll((entries) => entries.map((entry) => {
    const box = (selector) => entry.querySelector(selector).getBoundingClientRect().toJSON();
    return {
      dates: box('.experience-dates'),
      marker: box('.experience-marker'),
      title: box('h3'),
      titleLine: parseFloat(getComputedStyle(entry.querySelector('h3')).lineHeight),
      company: box('.experience-company'),
      description: box('.experience-description'),
      results: box('.experience-results'),
      bottom: entry.getBoundingClientRect().bottom,
    };
  }));
  for (const { dates, marker, title, titleLine, company, description, results, bottom } of layout) {
    assert.equal(marker.x, layout[0].marker.x);
    assert.ok(Math.abs(marker.y + marker.height / 2 - (title.y + titleLine / 2)) < 1);
    assert.ok(marker.right < title.left);
    assert.ok(results.bottom < bottom && description.bottom < bottom);
    assert.ok(title.bottom < company.top && company.bottom < description.top);
    if (width > 960) {
      assert.ok(dates.right < marker.left && description.right < results.left);
    } else {
      assert.ok(description.bottom < results.top);
      if (width <= 640) assert.ok(dates.bottom < title.top && dates.left === title.left);
    }
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

async function checkCv(page, link, expected) {
  assert.equal(await link.getAttribute('href'), new URL(expected).pathname);
  assert.equal(await link.getAttribute('target'), '_blank');
  assert.equal(await link.getAttribute('rel'), 'noopener');
  assert.equal(await link.getAttribute('download'), null);

  const original = page.url();
  const [opened] = await Promise.all([
    page.context().waitForEvent('page'),
    link.click(),
  ]);
  try {
    await opened.waitForURL(expected, { waitUntil: 'commit' });
    assert.equal(opened.url(), expected);
    assert.equal(page.url(), original);
  } finally {
    await opened.close();
  }
}

try {
  for (const { name, width, height } of viewports) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8000);
    await page.goto(baseURL);
    const compact = width < 960;
    const toggle = page.getByRole('button', { name: 'Abrir menú' });
    if (compact) await toggle.click();
    const nav = page.getByRole('navigation', { name: compact ? 'Navegación móvil' : 'Navegación principal' });
    await nav.getByRole('link', { name: 'Experiencia', exact: true }).click();
    await page.waitForURL('**/#experiencia');
    const heading = page.getByRole('heading', { name: 'Experiencia que conecta tecnología y negocio.' });
    const bounds = await heading.boundingBox();
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height < height);
    await checkLayout(page, width);

    const experienceCv = page.getByRole('link', { name: /^Consultar CV completo/ });
    const heroCv = page.locator('.hero__actions .button--secondary');
    const headerCv = page.locator(compact ? '.mobile-cv' : '.header-cv');
    const pdfUrl = new URL(await heroCv.getAttribute('href'), page.url()).href;
    const response = await page.request.get(pdfUrl);
    assert.ok(response.ok());
    assert.match(response.headers()['content-type'], /^application\/pdf/);
    assert.deepEqual(await response.body(), originalPdf);

    await checkCv(page, experienceCv, pdfUrl);
    await page.goto(baseURL);
    await checkCv(page, heroCv, pdfUrl);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    if (compact) await toggle.click();
    await checkCv(page, headerCv, pdfUrl);

    await page.close();
    console.log(`✓ Experiencia, formación y tres accesos al CV en ${name} (${width}×${height})`);
  }
} finally {
  await browser.close();
}
