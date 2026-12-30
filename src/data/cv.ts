type Month = { label: string; datetime: string };

export interface Role {
  start: Month;
  end: Month;
  title: string;
  company: string;
  summary?: string;
  bulletLabelSeparator?: string;
  bullets: { text: string; project?: string }[];
  results: string[];
}

export const professionalProfile =
  'Desarrollador web con más de 4 años de experiencia en sitios, tiendas en línea y plataformas de formación. Trabajo con Shopify, Astro, WordPress, Next.js y React. Integro SEO técnico, analítica y automatizaciones con CRM y WhatsApp para captar prospectos, medir conversiones y facilitar el seguimiento comercial en proyectos B2B y de comercio electrónico.';

export const workHistory: Role[] = [
  {
    start: { label: 'Marzo 2024', datetime: '2024-03' },
    end: { label: 'Noviembre 2026', datetime: '2026-11' },
    title: 'Jefe de Desarrollo Web',
    company: 'Keeglab (Remoto)',
    summary: 'Gestiono 10 sitios activos y he desarrollado más de 14 proyectos para industria, comercio electrónico, B2B e inmobiliaria. Integro analítica y control de versiones con Git y GitHub.',
    bullets: [
      {
        project: 'Devox',
        text: 'Rediseñé la arquitectura web y generé más de 1,200 leads orgánicos calificados mediante SEO técnico y un flujo automatizado de registro y seguimiento por correo y WhatsApp.',
      },
      {
        project: 'General Paint',
        text: 'Desarrollé un catálogo navegable de 1,030 colores, un recomendador de productos y calculadoras de pintura con WordPress y JavaScript. El sitio captó más de 780 leads orgánicos y 400 palabras clave alcanzaron las tres primeras posiciones en Google.',
      },
      {
        project: 'Parfo Lab',
        text: 'Optimicé la estructura y el contenido del sitio con SEO técnico, AEO y GEO para mejorar la visibilidad orgánica en buscadores y herramientas de IA.',
      },
      {
        project: 'Villabauza',
        text: 'Desarrollé landing pages que aportaron el 40 % de las ventas y ayudaron a llenar dos grupos de 25 participantes en tres meses.',
      },
      {
        project: 'PISO by DEVAM',
        text: 'Optimicé el sitio inmobiliario con SEO técnico y diseño adaptable. El canal orgánico aportó entre el 25 % y el 30 % de los leads y las ventas.',
      },
      {
        project: 'Platinum Flowers',
        text: 'Optimicé el SEO local del e-commerce, que alcanzó la primera posición en su rubro en Mazatlán y aportó entre el 25 % y el 30 % de las ventas.',
      },
      {
        project: 'Integraciones e infraestructura',
        text: 'Configuré más de 12 integraciones entre CRM y WhatsApp con GoHighLevel, Kommo y Clientify. Gestiono hosting, DNS, certificados SSL y migraciones.',
      },
    ],
    results: [
      '10 sitios activos',
      '14+ proyectos desarrollados',
      '12+ integraciones entre CRM y WhatsApp',
    ],
  },
  {
    start: { label: 'Octubre 2022', datetime: '2022-10' },
    end: { label: 'Marzo 2024', datetime: '2024-03' },
    title: 'Coordinador E-commerce y Diseño Web',
    company: 'DNA Evoluciona',
    bulletLabelSeparator: '. ',
    bullets: [
      { text: 'Coordiné equipos de desarrollo y diseño con las áreas de marketing y ventas para mejorar la conversión de los embudos comerciales.' },
      { text: 'Administré 18 tiendas en línea y 6 sitios especializados. Implementé funciones a medida con hooks de WordPress y ACF, y reforcé la seguridad de los sitios.' },
      {
        project: 'Chatbot de soporte por WhatsApp',
        text: 'Desarrollé un chatbot en Node.js conectado a la API de OpenAI e implementé una versión personalizada en el WhatsApp de cada tienda. Configuré cada versión con la información de su catálogo para responder consultas sobre los productos específicos de esa tienda.',
      },
      {
        project: 'Validador de autenticidad de productos',
        text: 'Desarrollé una aplicación interna con PHP y MySQL y la desplegué en el servidor PHP que ya utilizaba la empresa. La aplicación consultaba los registros en la base de datos para verificar la autenticidad de los productos.',
      },
      {
        project: 'Implementación de Odoo ERP',
        text: 'Implementé Odoo en toda la empresa para centralizar la gestión de recursos humanos, la administración y el inventario. Configuré la plataforma para que cada área pudiera dar seguimiento a sus procesos y consultar su información operativa desde un mismo sistema.',
      },
      {
        project: 'Integración de inventario y pedidos con Odoo',
        text: 'Conecté el sitio web de cada tienda con Odoo ERP para gestionar las existencias y centralizar el registro de pedidos. La integración permitió consultar el inventario y el historial de pedidos de las ventas en línea y de las tiendas físicas desde el mismo sistema.',
      },
      {
        project: 'Gestión y clasificación de prospectos con HubSpot CRM',
        text: 'Implementé HubSpot para centralizar los registros de cada tienda y organizar los prospectos según su origen y clasificación. Esto facilitó el seguimiento comercial de las consultas y oportunidades de cada tienda.',
      },
      {
        project: 'Análisis de experiencia de usuario',
        text: 'Analicé mapas de calor para identificar patrones de navegación y orientar mejoras en la experiencia de usuario de los sitios.',
      },
    ],
    results: [
      '18 tiendas en línea administradas',
      '6 sitios especializados',
    ],
  },
  {
    start: { label: 'Octubre 2021', datetime: '2021-10' },
    end: { label: 'Agosto 2022', datetime: '2022-08' },
    title: 'Diseñador Web',
    company: 'Secretaría de Cultura, San Miguel de Allende',
    bullets: [
      { text: 'Desarrollé sitios institucionales y páginas para eventos culturales. Integré recorridos virtuales con Matterport y accesos mediante códigos QR.' },
      { text: 'Más del 50 % de los usuarios accedió al sitio mediante códigos QR.' },
    ],
    results: [
      'Recorridos virtuales con Matterport',
      'Más del 50 % de los usuarios accedió al sitio mediante códigos QR',
    ],
  },
];

export const technicalSkills = [
  {
    category: 'Desarrollo frontend',
    tools: 'Astro, Next.js, React, JavaScript, HTML semántico, CSS adaptable y Tailwind CSS.',
  },
  {
    category: 'Comercio electrónico y CMS',
    tools: 'Shopify, WordPress (temas personalizados, hooks, ACF, Elementor), WooCommerce, Webflow y HubSpot CMS.',
  },
  {
    category: 'Visibilidad orgánica',
    tools: 'SEO técnico, AEO y GEO. Semrush, Ahrefs, Ranki, Rank Math y Yoast SEO.',
  },
  {
    category: 'Infraestructura y despliegue',
    tools: 'Git y GitHub, Cloudflare, cPanel, Plesk, DNS, SSL, migraciones, Easypanel y Dokploy.',
  },
  {
    category: 'Automatización e IA',
    tools: 'n8n, Zapier, Google Apps Script, integraciones con CRM, OpenAI API, ElevenLabs, Claude Code, Codex y Kimi K3.',
  },
  {
    category: 'Analítica, rendimiento y diseño',
    tools: 'GA4, Google Tag Manager, Search Console, Microsoft Clarity, LiteSpeed Cache y Figma.',
  },
];

export const education = {
  degree: 'Licenciatura en Economía',
  university: 'Universidad de Guanajuato',
  start: '2015',
  end: '2020',
  certifications: [
    'Especialización en SEO · UC Davis y Coursera',
    'Google AI Professional Certificate',
    'Desarrollo web con HTML, CSS y JavaScript · Google',
    'Legacy Responsive Web Design · Codecademy',
  ],
};
