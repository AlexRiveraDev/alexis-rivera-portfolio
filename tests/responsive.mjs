import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const baseURL = new URL('/es/', process.env.PREVIEW_URL ?? 'http://127.0.0.1:4321').href;
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const outputDir = new URL('./screenshots/', import.meta.url);
const cvPath = '/cv/Alexis-Rivera-CV-ES.pdf';
const linkedinUrl = 'https://www.linkedin.com/in/alex-rivera-webdev/';
const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
    await page.goto(baseURL, { waitUntil: 'networkidle' });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) throw new Error(`${viewport.name}: desbordamiento horizontal de ${overflow}px`);

    const h1Count = await page.locator('h1').count();
    if (h1Count !== 1) throw new Error(`${viewport.name}: se esperó un h1 y se encontraron ${h1Count}`);

    const whatsapp = page.getByRole('link', { name: 'Contactar con Alexis Rivera por WhatsApp' });
    const href = await whatsapp.getAttribute('href');
    if (href !== 'https://wa.me/524731633091') throw new Error(`${viewport.name}: enlace de WhatsApp incorrecto`);

    const linkedin = page.getByRole('link', { name: 'Ver perfil de Alexis Rivera en LinkedIn' });
    if (!(await linkedin.isVisible()) || (await linkedin.getAttribute('href')) !== linkedinUrl ||
        (await linkedin.getAttribute('target')) !== '_blank') {
      throw new Error(`${viewport.name}: el icono de LinkedIn debe abrir el perfil en otra pestaña`);
    }

    const heroCv = page.locator('.hero__actions .button--secondary');
    const headerCv = page.locator(viewport.width < 960 ? '.mobile-cv' : '.header-cv');
    for (const link of [heroCv, headerCv]) {
      if ((await link.getAttribute('href')) !== cvPath ||
          (await link.getAttribute('target')) !== '_blank' ||
          (await link.getAttribute('rel')) !== 'noopener' ||
          (await link.getAttribute('download')) !== null) {
        throw new Error(`${viewport.name}: el enlace del CV debe abrir el PDF en otra pestaña`);
      }
    }

    if (viewport.width < 960) {
      const toggle = page.locator('[data-menu-toggle]');
      if ((await toggle.getAttribute('aria-label')) !== 'Abrir menú') throw new Error(`${viewport.name}: nombre accesible incorrecto en el menú`);
      await toggle.focus();
      await page.keyboard.press('Enter');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') throw new Error(`${viewport.name}: el menú no abrió`);
      if (!(await page.locator('#mobile-menu').isVisible())) throw new Error(`${viewport.name}: el menú móvil no es visible`);
      if (!(await headerCv.isVisible())) throw new Error(`${viewport.name}: falta el acceso al CV en el menú`);
      await page.keyboard.press('Enter');
      if ((await toggle.getAttribute('aria-expanded')) !== 'false') throw new Error(`${viewport.name}: el menú no cerró`);
    } else {
      const cvResponse = await page.request.get(new URL(cvPath, baseURL).href);
      if (!cvResponse.ok() || !cvResponse.headers()['content-type']?.startsWith('application/pdf')) {
        throw new Error('el servidor no entrega el CV como PDF');
      }
    }

    const animationDuration = await page.locator('.robot-float').evaluate((node) => getComputedStyle(node).animationDuration);
    if (!['0s', '0.00001s', '1e-05s'].includes(animationDuration)) throw new Error(`${viewport.name}: movimiento reducido no aplicado (${animationDuration})`);

    await page.screenshot({ path: new URL(`${viewport.name}.png`, outputDir).pathname, fullPage: true });
    await page.close();
    console.log(`✓ ${viewport.name} ${viewport.width}×${viewport.height}`);
  }

  const page = await browser.newPage({ viewport: { width: 1440, height: 650 } });
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  const header = page.locator('[data-site-header]');
  await page.evaluate(() => window.scrollTo(0, 160));
  await page.waitForTimeout(120);
  if (!(await header.evaluate((node) => node.classList.contains('is-hidden')))) throw new Error('el header no se oculta al bajar');
  await page.evaluate(() => window.scrollTo(0, 100));
  await page.waitForTimeout(120);
  if (await header.evaluate((node) => node.classList.contains('is-hidden'))) throw new Error('el header no reaparece al subir');
  await page.close();
  console.log('✓ comportamiento del header');
} finally {
  await browser.close();
}
