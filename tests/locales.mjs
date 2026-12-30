import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const baseURL = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321';
const production = process.env.PUBLIC_SITE_URL ?? 'https://alex-rivera.com';
const cases = JSON.parse(await readFile(new URL('../src/data/projects.json', import.meta.url), 'utf8'));
const translations = JSON.parse(await readFile(new URL('../src/data/projects.en.json', import.meta.url), 'utf8'));
const languages = {
  en: {
    route: '/', lang: 'en', selector: 'Language', name: 'English', heading: 'Websites built around each business.',
    nav: ['Projects', 'Results', 'Stack', 'Experience', 'Contact'], catalog: 'View all projects (20)',
    close: 'Close case study', desktop: 'Desktop', mobile: 'Mobile', open: 'Open menu',
    cv: 'Download Resume', experienceCv: 'View Full Resume', pdfPath: '/cv/Alexis-Rivera-Resume-EN.pdf',
  },
  es: {
    route: '/es/', lang: 'es-MX', selector: 'Idioma', name: 'Español', heading: 'Sitios web pensados para cada negocio.',
    nav: ['Proyectos', 'Resultados', 'Stack', 'Experiencia', 'Contacto'], catalog: 'Ver todos los proyectos (20)',
    close: 'Cerrar ficha del proyecto', desktop: 'Escritorio', mobile: 'Móvil', open: 'Abrir menú',
    cv: 'Descargar CV', experienceCv: 'Consultar CV completo', pdfPath: '/cv/Alexis-Rivera-CV-ES.pdf',
  },
};

function pageUrl(language, hash = '') {
  return new URL(languages[language].route + hash, baseURL).href;
}

async function checkPage(page, language, width) {
  const copy = languages[language];
  await page.goto(pageUrl(language));
  assert.equal(page.url(), pageUrl(language));
  assert.equal(await page.locator('html').getAttribute('lang'), copy.lang);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), new URL(copy.route, production).href);
  for (const [lang, route] of [['en', '/'], ['es-MX', '/es/'], ['x-default', '/']]) {
    assert.equal(await page.locator(`link[rel="alternate"][hreflang="${lang}"]`).getAttribute('href'), new URL(route, production).href);
  }
  for (const id of ['top', 'inicio', 'proyectos', 'resultados', 'stack', 'experiencia', 'contacto', 'footer']) {
    assert.equal(await page.locator(`#${id}`).count(), 1);
  }
  assert.deepEqual(await page.locator('.desktop-nav a').allTextContents(), copy.nav);
  assert.equal(await page.locator('#projects-title').textContent(), copy.heading);
  const switcher = page.getByRole('navigation', { name: copy.selector });
  assert.ok(await switcher.isVisible());
  assert.equal(await switcher.getByRole('link', { name: copy.name }).getAttribute('aria-current'), 'page');
  assert.equal(await switcher.locator('a[aria-current="page"]').count(), 1);
  assert.equal(await page.locator('[data-menu-toggle]').getAttribute('aria-expanded'), 'false');

  const headerLayout = await page.locator('[data-site-header]').evaluate((header) => {
    const bounds = (selector) => header.querySelector(selector).getBoundingClientRect().toJSON();
    const logo = bounds('.brand');
    const actions = bounds('.header-actions');
    const menu = bounds('[data-menu-toggle]');
    const languages = bounds('[data-language-switch]');
    const navigation = bounds('.desktop-nav');
    return { logo, actions, menu, languages, navigation, scrollWidth: document.documentElement.scrollWidth };
  });
  assert.equal(headerLayout.scrollWidth, width);
  assert.ok(headerLayout.actions.right <= width && headerLayout.logo.right <= headerLayout.actions.left);
  if (width < 960) assert.ok(headerLayout.languages.right < headerLayout.menu.left);
  else assert.ok(headerLayout.navigation.right < headerLayout.actions.left);

  const pdfUrl = new URL(copy.pdfPath, baseURL).href;
  const pdf = await page.request.get(pdfUrl);
  assert.ok(pdf.ok());
  assert.match(pdf.headers()['content-type'], /^application\/pdf/);
  assert.deepEqual(await pdf.body(), await readFile(new URL(`../public${copy.pdfPath}`, import.meta.url)));

  if (width < 960) await page.getByRole('button', { name: copy.open }).click();
  const cvLinks = [
    [width < 960 ? '.mobile-cv' : '.header-cv', copy.cv],
    ['.hero__actions .button--secondary', copy.cv],
    ['.experience-cv', copy.experienceCv],
  ];
  for (const [selector, label] of cvLinks) {
    const link = page.locator(selector);
    assert.equal((await link.innerText()).replace(/[↓↗]\s*$/, '').trim(), label);
    const accessibleSuffix = language === 'en' ? 'PDF, opens in a new tab' : 'PDF en otra pestaña';
    assert.equal(await link.getAttribute('aria-label'), `${label} (${accessibleSuffix})`);
    assert.equal(await link.getAttribute('href'), copy.pdfPath);
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener');
    assert.equal(await link.getAttribute('download'), null);
    const [opened] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
    try {
      await opened.waitForURL(pdfUrl, { waitUntil: 'commit' });
      assert.equal(page.url(), pageUrl(language));
    } finally {
      await opened.close();
    }
  }
  return [await page.title(), await page.locator('meta[name="description"]').getAttribute('content')];
}

async function checkCases(page, language, inspectAll) {
  const copy = languages[language];
  await page.goto(pageUrl(language, '#proyectos'));
  await page.getByRole('button', { name: copy.catalog }).click();
  const dialog = page.locator('[data-project-dialog]');
  const catalog = page.locator('#projects-catalog');
  assert.equal(await catalog.locator('.project-grid-card').count(), cases.length);
  for (const project of inspectAll ? cases : [cases[0], cases.at(-1)]) {
    const expected = language === 'en' ? translations[project.id] : project;
    await catalog.locator(`[data-open-case="${project.id}"]`).click();
    assert.equal(await dialog.locator('[data-dialog-title]').textContent(), project.title);
    assert.equal(await dialog.locator('[data-dialog-description] > p').first().textContent(), expected.summary);
    assert.equal(await dialog.locator('[data-dialog-description] > p').nth(1).textContent(), expected.description[0]);
    assert.deepEqual(await dialog.locator('[data-dialog-description] li').allTextContents(), expected.description.slice(1));
    assert.deepEqual(await dialog.locator('[data-dialog-tags] li').allTextContents(), project.technologies);
    assert.equal(await dialog.locator('[data-dialog-link]').getAttribute('href'), project.url);
    for (const view of ['desktop', 'mobile']) {
      const asset = project[view];
      if (!asset) continue;
      const image = dialog.locator(`[data-dialog-image="${view}"] img`);
      const target = '/' + asset.src;
      const defaultAlt = language === 'es'
        ? `Captura de ${view === 'desktop' ? 'escritorio' : 'móvil'} de ${project.title}`
        : `${copy[view]} screenshot of ${project.title}`;
      const alt = language === 'es' ? asset.alt : expected[view + 'Alt'];
      assert.equal(await image.getAttribute('src'), target);
      assert.equal(await image.getAttribute('alt'), alt ?? defaultAlt);
    }
    if (!inspectAll && project.mobile) {
      await dialog.getByRole('tab', { name: copy.mobile }).click();
      assert.ok(await dialog.locator('[data-dialog-image="mobile"] img').isVisible());
    }
    await dialog.getByRole('button', { name: copy.close }).click();
  }
}

async function changeLanguage(page, from, to, section) {
  await page.goto(pageUrl(from, section));
  const pending = await page.locator('[data-language-switch]').evaluate((selector, nextLanguage) => {
    const link = selector.querySelector(`a[data-language="${nextLanguage}"]`);
    const pill = selector.querySelector('.language-pill');
    return new Promise((resolve) => {
      pill.addEventListener('transitionrun', (event) => {
        resolve({ property: event.propertyName, pending: selector.dataset.pending, duration: getComputedStyle(pill).transitionDuration });
      }, { once: true });
      link.click();
    });
  }, to);
  assert.deepEqual(pending, { property: 'transform', pending: to, duration: '0.2s' });
  await page.waitForURL(pageUrl(to, section));
  assert.equal(await page.locator(`[data-language="${to}"][aria-current="page"]`).count(), 1);
  const offset = await page.locator('.language-pill').evaluate((pill) => {
    const transform = getComputedStyle(pill).transform;
    return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41;
  });
  assert.equal(offset, to === 'en' ? 32 : 0);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--no-sandbox'],
});

try {
  for (const [width, height] of [[1440, 1000], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    const english = await checkPage(page, 'en', width);
    const spanish = await checkPage(page, 'es', width);
    assert.notEqual(english[0], spanish[0]);
    assert.notEqual(english[1], spanish[1]);
    await checkCases(page, 'en', width >= 960);
    await checkCases(page, 'es', width >= 960);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await changeLanguage(page, 'en', 'es', '#proyectos');
    await changeLanguage(page, 'es', 'en', '#experiencia');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(pageUrl('en'));
    await page.locator('#experiencia').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
    const spanishLink = page.getByRole('navigation', { name: 'Language' }).getByRole('link', { name: 'Español' });
    await spanishLink.focus();
    await page.waitForFunction(() => document.querySelector('a[data-language="es"]').hash === '#experiencia');
    assert.equal(await page.locator('.language-pill').evaluate((pill) => getComputedStyle(pill).transitionProperty), 'none');
    await page.keyboard.press('Enter');
    await page.waitForURL(pageUrl('es', '#experiencia'));
    await page.close();
    console.log(`✓ Inglés y español a ${width} px, SEO, popups, CV y cambio de idioma con ancla`);
  }

  const noJS = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  await noJS.goto(pageUrl('en', '#proyectos'));
  const nativeLink = noJS.getByRole('navigation', { name: 'Language' }).getByRole('link', { name: 'Español' });
  assert.equal(await nativeLink.getAttribute('href'), '/es/#proyectos');
  await nativeLink.press('Enter');
  await noJS.waitForURL(pageUrl('es', '#proyectos'));
  assert.equal(await noJS.locator('html').getAttribute('lang'), 'es-MX');
  await noJS.close();
  console.log('✓ Selector con teclado, JavaScript desactivado y ancla explícita');
} finally {
  await browser.close();
}
