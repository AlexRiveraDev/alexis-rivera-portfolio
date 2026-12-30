import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseURL = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321';
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const destinations = ['#proyectos', '#stack', '#experiencia', '#contacto'];
const languages = [
  {
    path: '/', lang: 'en', explore: 'Explore', contact: 'Contact', back: 'Back to top',
    primaryNav: 'Main navigation', mobileNav: 'Mobile navigation', openMenu: 'Open menu',
    projectLinks: ['Projects', 'Stack', 'Experience', 'Contact'],
  },
  {
    path: '/es/', lang: 'es-MX', explore: 'Explorar', contact: 'Contacto', back: 'Volver arriba',
    primaryNav: 'Navegación principal', mobileNav: 'Navegación móvil', openMenu: 'Abrir menú',
    projectLinks: ['Proyectos', 'Stack', 'Experiencia', 'Contacto'],
  },
];
const email = 'alexisriverasoftdev@gmail.com';
const gmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=alexisriverasoftdev%40gmail.com';

async function checkWave(page, footer) {
  const word = footer.getByRole('img', { name: 'ALEXIS' });
  const color = word.locator('.footer-word-color');
  assert.equal(await color.count(), 1);
  assert.equal(await color.evaluate((element) => getComputedStyle(element).animationPlayState), 'paused');
  await word.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-footer-word]').hasAttribute('data-visible'));
  const motion = await color.evaluate(async (element) => {
    const [animation] = element.getAnimations();
    const { duration, delay, iterations } = animation.effect.getTiming();
    const wordmark = element.ownerSVGElement;
    const bounds = wordmark.getBoundingClientRect().toJSON();
    animation.pause();
    await animation.ready;
    const position = (time) => {
      animation.currentTime = duration + delay + time;
      return new DOMMatrixReadOnly(getComputedStyle(element).transform).m41;
    };
    const positions = [0, 3360, 6720, 10080, 13450, 13999, 14000].map(position);
    const unchanged = JSON.stringify(bounds) === JSON.stringify(wordmark.getBoundingClientRect().toJSON());
    animation.play();
    return { duration, iterations, positions, unchanged };
  });
  assert.equal(motion.duration, 14000);
  assert.equal(motion.iterations, Infinity);
  assert.deepEqual(motion.positions, [-1000, -500, 0, 500, 1000, -1000, -1000]);
  assert.ok(motion.unchanged, 'La franja no debe desplazar la máscara');

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(() => !document.querySelector('[data-footer-word]').hasAttribute('data-visible'));
  assert.equal(await color.evaluate((element) => getComputedStyle(element).animationPlayState), 'paused');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await word.scrollIntoViewIfNeeded();
  const staticGradient = await color.evaluate((element) => ({
    animations: element.getAnimations().length,
    translation: getComputedStyle(element).transform,
    fill: element.getAttribute('fill'),
  }));
  assert.deepEqual(staticGradient, { animations: 0, translation: 'none', fill: 'url(#footer-wave-color)' });
}

async function followAnchor(page, link, href) {
  assert.equal(await link.getAttribute('href'), href);
  assert.equal(await page.locator(href).count(), 1, href);
  await link.click();
  await page.waitForURL('**/' + href);
  await page.waitForFunction((selector) => {
    const top = document.querySelector(selector).getBoundingClientRect().top;
    return top >= -1 && top < innerHeight;
  }, href);
}

async function checkLinks(page, footer, locale, compact) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  if (compact) await page.getByRole('button', { name: locale.openMenu }).click();
  const header = page.getByRole('navigation', { name: compact ? locale.mobileNav : locale.primaryNav });
  await followAnchor(page, header.getByRole('link', { name: locale.contact, exact: true }), '#contacto');

  const explore = footer.getByRole('navigation', { name: locale.explore });
  assert.equal(await explore.getByRole('link').count(), destinations.length);
  for (const [index, href] of destinations.entries()) {
    const link = explore.getByRole('link', { name: locale.projectLinks[index], exact: true });
    await followAnchor(page, link, href);
  }

  const back = footer.getByRole('link', { name: locale.back, exact: true });
  assert.equal(await back.getAttribute('href'), '#top');
  await back.click();
  await page.waitForURL('**/#top');
  await page.waitForFunction(() => window.scrollY === 0);

  const contact = footer.getByRole('region', { name: locale.contact, exact: true });
  assert.equal(await contact.getAttribute('id'), 'contacto');
  const phone = contact.getByRole('link', { name: '+52 473 163 3091', exact: true });
  assert.equal(await phone.getAttribute('href'), 'tel:+524731633091');
  await phone.click({ trial: true });
  const mail = contact.getByRole('link', { name: email, exact: true });
  assert.equal(await mail.getAttribute('href'), gmailUrl);
  assert.equal(await mail.getAttribute('target'), '_blank');
  assert.equal(await mail.getAttribute('rel'), 'noopener');

  // Verifica la navegación de la pestaña nueva sin depender de una sesión de Gmail.
  await page.context().route(gmailUrl, (route) => route.fulfill({ body: 'Gmail', contentType: 'text/plain' }));
  const original = page.url();
  const [newTab] = await Promise.all([page.context().waitForEvent('page'), mail.click()]);
  try {
    await newTab.waitForURL(gmailUrl);
    assert.equal(page.url(), original);
  } finally {
    await newTab.close();
  }
}

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
try {
  for (const locale of languages) {
    for (const [name, width, height] of [['escritorio', 1440, 1000], ['móvil', 390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'no-preference' });
      page.setDefaultTimeout(6000);
      await page.goto(new URL(locale.path, baseURL).href);
      assert.equal(await page.locator('html').getAttribute('lang'), locale.lang);
      assert.equal(await page.locator('footer').count(), 1);
      assert.equal(await page.locator('.portfolio-contact').count(), 0);
      assert.equal(await page.getByRole('heading', { name: locale.contact, exact: true }).count(), 1);
      const footer = page.locator('footer#footer');
      assert.equal(await footer.count(), 1);
      const columns = await footer.locator('.footer-columns > *').evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().toJSON()));
      assert.equal(columns.length, 3);
      for (const [index, column] of columns.slice(1).entries()) {
        const previous = columns[index];
        if (width > 640) assert.ok(column.left > previous.right && column.top === previous.top);
        else assert.ok(column.top > previous.bottom && column.left === previous.left);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await checkWave(page, footer);
      await checkLinks(page, footer, locale, width < 960);
      await page.close();
      console.log(`✓ ${locale.path} en ${name} (${width} px): un footer animado, contacto, Gmail, teléfono y regreso al inicio`);
    }
  }
} finally {
  await browser.close();
}
