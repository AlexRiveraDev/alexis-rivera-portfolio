import collection from './projects.json';
import translations from './projects.en.json';
import type { Locale } from './locales';

type ProjectRecord = (typeof collection)[number];
type ProjectCapture = { src: string; width: number; height: number; alt?: string };

export type Project = Omit<ProjectRecord, 'desktop' | 'mobile'> & {
  desktop: ProjectCapture | null;
  mobile: ProjectCapture | null;
};

interface ProjectTranslation {
  summary: string;
  description: string[];
  desktopAlt?: string;
  mobileAlt?: string;
}

const english: Record<string, ProjectTranslation> = translations;

const siteTypes: Record<string, string> = {
  'Tienda en línea': 'Online store',
  'Sitio inmobiliario': 'Real estate website',
  'Sitio de servicios y formación': 'Services and training website',
  'Catálogo de productos': 'Product catalog',
  'Plataforma de cursos': 'Learning platform',
  'Landing de captación': 'Lead generation landing page',
  'Sitio de servicios': 'Services website',
  'Sitio de servicios y cotizador': 'Services website with quote tool',
  'Sitio informativo · Distribución B2B · Captación de prospectos': 'Informational website · B2B distribution · Lead generation',
};

const sectors: Record<string, string> = {
  'Fitness y fisicoculturismo': 'Fitness and bodybuilding',
  'Farmacéutico': 'Pharmaceuticals',
  'Tecnología para el hogar': 'Home technology',
  'Inmobiliario': 'Real estate',
  'Perfumería': 'Perfumery',
  'Medicina estética': 'Aesthetic medicine',
  'Pinturas y recubrimientos': 'Paints and coatings',
  'Recubrimientos industriales': 'Industrial coatings',
  'Productos artesanales': 'Handcrafted products',
  'Formación profesional': 'Professional training',
  'Marketing y ventas': 'Marketing and sales',
  'Industria musical': 'Music industry',
  'Fitness': 'Fitness',
  'Seguros': 'Insurance',
  'Cuidado corporal y bienestar': 'Body care and wellness',
  'Nutrición deportiva y cosmética': 'Sports nutrition and cosmetics',
};

export function projectsFor(locale: Locale): Project[] {
  if (locale === 'es') return collection;

  return collection.map((project) => {
    const translation = english[project.id];
    const siteType = siteTypes[project.siteType];
    const sector = sectors[project.sector];
    if (!translation || !siteType || !sector) {
      throw new Error(`Missing English copy for project: ${project.id}`);
    }
    const { summary, description, desktopAlt, mobileAlt } = translation;
    return {
      ...project,
      summary,
      description,
      siteType,
      sector,
      desktop: project.desktop && { ...project.desktop, alt: desktopAlt },
      mobile: project.mobile && { ...project.mobile, alt: mobileAlt },
    };
  });
}
