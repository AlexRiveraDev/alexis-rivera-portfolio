import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);

test('la configuración conserva los textos y destinos aprobados', async () => {
  const config = await readFile(new URL('src/data/site.ts', root), 'utf8');
  assert.match(config, /whatsappNumber: '524731633091'/);
  assert.ok(config.includes("linkedinUrl: 'https://www.linkedin.com/in/alex-rivera-webdev/'"));
  const copy = await readFile(new URL('src/data/ui.ts', root), 'utf8');
  assert.match(copy, /SEO, GEO y AEO/);

  for (const file of ['Alexis-Rivera-CV-ES.pdf', 'Alexis-Rivera-Resume-EN.pdf']) {
    assert.ok(copy.includes(`href: '/cv/${file}'`));
    const cv = await readFile(new URL(`public/cv/${file}`, root));
    assert.equal(cv.subarray(0, 5).toString('ascii'), '%PDF-');
  }
});

test('el hero contiene el contenido literal del Hito 1', async () => {
  const hero = await readFile(new URL('src/components/Hero.astro', root), 'utf8');
  assert.match(hero, /Web &amp; <em>Growth<\/em>/);
  assert.match(hero, /hero\.description/);
  assert.match(hero, /hero\.strip/);
});

test('todas las anclas globales tienen un destino en el layout', async () => {
  const sources = await Promise.all([
    'src/layouts/PortfolioPage.astro',
    'src/layouts/BaseLayout.astro',
    'src/components/Hero.astro',
    'src/components/Projects.astro',
    'src/components/Results.astro',
    'src/components/Stack.astro',
    'src/components/Experience.astro',
    'src/components/SiteFooter.astro',
  ].map((path) => readFile(new URL(path, root), 'utf8')));

  for (const id of ['top', 'inicio', 'proyectos', 'resultados', 'stack', 'experiencia', 'contacto', 'footer']) {
    const destinations = sources.filter((source) => source.includes(`id="${id}"`));
    assert.equal(destinations.length, 1, `#${id} debe tener un único destino`);
  }
});

const projectIds = [
  'eurolab', 'german-labs', 'genli-pharma', 'tenon', 'piso-by-devam', 'parfo-lab',
  'mesofrance', 'general-paint', 'devox', 'mesofrance-cursos', 'wooderful-life', 'dna-cursos',
  'keeg', 'wipafy', '4-limits', 'biopharma', 'conducto-asesores', 'torre-neen', 'kadai', 'grupo-dna',
];

const confirmedUrls = {
  eurolab: 'https://eurolab.co',
  'german-labs': 'https://germanlabs.com.mx',
  tenon: 'https://www.tenon.mx',
  'piso-by-devam': 'https://pisobydevam.com',
  'parfo-lab': 'https://parfolab.com',
  mesofrance: 'https://mesofrance.com',
  'general-paint': 'https://general-paint.com.mx',
  devox: 'https://devox.com.mx',
  'dna-cursos': 'https://dna-cursos.com/cursos/',
  keeg: 'https://keeg.mx',
  '4-limits': 'https://4-limits.com',
  'conducto-asesores': 'https://conductoasesores.com',
  'torre-neen': 'https://torreneen.com',
};

test('el catálogo conserva los 20 casos, sus enlaces confirmados y sus archivos declarados', async () => {
  const projects = JSON.parse(await readFile(new URL('src/data/projects.json', root), 'utf8'));
  assert.deepEqual(projects.map((project) => project.id), projectIds);

  for (const [index, project] of projects.entries()) {
    assert.equal(project.order, index + 1);
    assert.equal(project.category, 'web');
    assert.equal(project.url, confirmedUrls[project.id] ?? null, `URL de ${project.id}`);
    assert.ok(project.description.length > 1, `Descripción de ${project.id}`);
    assert.ok(project.technologies.length > 0, `Tecnologías de ${project.id}`);
    const files = [project.cover?.src, project.cover?.smallSrc, project.desktop?.src, project.mobile?.src];
    await Promise.all(files.filter(Boolean).map((file) => access(new URL(`public/${file}`, root))));
  }
});

test('el catálogo en inglés contiene todas las fichas y sus secciones', async () => {
  const original = JSON.parse(await readFile(new URL('src/data/projects.json', root), 'utf8'));
  const translated = JSON.parse(await readFile(new URL('src/data/projects.en.json', root), 'utf8'));
  assert.deepEqual(Object.keys(translated).sort(), original.map(({ id }) => id).sort());
  for (const project of original) {
    const entry = translated[project.id];
    assert.ok(entry.summary && entry.summary !== project.summary, project.id);
    assert.equal(entry.description.length, project.description.length, project.id);
    assert.ok(entry.description.every((line, index) => line && line !== project.description[index]), project.id);
    for (const view of ['desktop', 'mobile']) {
      if (project[view]?.alt) assert.ok(entry[view + 'Alt'], `${project.id} ${view}`);
    }
  }
});
