export const languages = {
  es: { path: '/es/', lang: 'es-MX', ogLocale: 'es_MX', name: 'Español', code: 'ES' },
  en: { path: '/', lang: 'en', ogLocale: 'en_US', name: 'English', code: 'EN' },
} as const;

export type Locale = keyof typeof languages;

export const pageAnchors = ['inicio', 'proyectos', 'resultados', 'stack', 'experiencia', 'contacto', 'footer'] as const;
