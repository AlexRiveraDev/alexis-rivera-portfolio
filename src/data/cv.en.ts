import { education as originalEducation, workHistory as originalHistory, type Role } from './cv';

export const professionalProfile =
  'Web developer with more than 4 years of experience building websites, online stores, and learning platforms. I work with Shopify, Astro, WordPress, Next.js, and React. I integrate technical SEO, analytics, and CRM and WhatsApp automations to generate leads, measure conversions, and make sales follow-up easier for B2B and e-commerce projects.';

const translations: Omit<Role, 'start' | 'end'>[] = [
  {
    title: 'Head of Web Development',
    company: 'Keeglab (Remote)',
    summary: 'Managed 10 active websites and delivered more than 14 projects across manufacturing, e-commerce, B2B, and real estate. Integrated analytics and used Git and GitHub for version control.',
    bullets: [
      {
        project: 'Devox',
        text: 'Redesigned the site architecture and generated more than 1,200 qualified organic leads through technical SEO and an automated registration and follow-up workflow using email and WhatsApp.',
      },
      {
        project: 'General Paint',
        text: 'Built a browsable catalog of 1,030 colors, a product recommendation tool, and paint calculators with WordPress and JavaScript. The site generated more than 780 organic leads, and 400 keywords reached the top 3 positions on Google.',
      },
      {
        project: 'Parfo Lab',
        text: 'Optimized the site structure and content with technical SEO, AEO, and GEO to improve organic visibility in search engines and AI tools.',
      },
      {
        project: 'Villabauza',
        text: 'Built landing pages that accounted for 40% of sales and helped fill two groups of 25 participants in three months.',
      },
      {
        project: 'PISO by DEVAM',
        text: 'Optimized the real estate website with technical SEO and responsive design. Organic traffic accounted for between 25% and 30% of leads and sales.',
      },
      {
        project: 'Platinum Flowers',
        text: 'Improved local SEO for the online store, which reached the top position in its category in Mazatlán and accounted for between 25% and 30% of sales.',
      },
      {
        project: 'Integrations and infrastructure',
        text: 'Configured more than 12 CRM-to-WhatsApp integrations with GoHighLevel, Kommo, and Clientify. Managed hosting, DNS, SSL certificates, and migrations.',
      },
    ],
    results: ['10 active websites', '14+ projects delivered', '12+ CRM-to-WhatsApp integrations'],
  },
  {
    title: 'E-commerce and Web Design Coordinator',
    company: 'DNA Evoluciona',
    bulletLabelSeparator: '. ',
    bullets: [
      { text: 'Coordinated development and design teams with marketing and sales to improve conversion across sales funnels.' },
      { text: 'Managed 18 online stores and 6 specialized sites. Built custom features with WordPress hooks and ACF and strengthened site security.' },
      {
        project: 'WhatsApp support chatbot',
        text: 'Built a chatbot in Node.js using the OpenAI API and deployed a customized version on each store’s WhatsApp account. Configured each version with the store’s own catalog so it could answer questions about that store’s products.',
      },
      {
        project: 'Product authenticity checker',
        text: 'Built an internal application with PHP and MySQL and deployed it on the company’s existing PHP server. The application checked database records to verify that products were authentic.',
      },
      {
        project: 'Odoo ERP implementation',
        text: 'Rolled out Odoo company-wide to centralize HR, administration, and inventory management. Configured the platform so each team could track its work and access operational information from the same system.',
      },
      {
        project: 'Inventory and order integration with Odoo',
        text: 'Connected each store’s website to Odoo ERP to manage stock levels and centralize order records. The integration let the team check inventory and order history for both online and in-store sales in one place.',
      },
      {
        project: 'Lead management and segmentation with HubSpot CRM',
        text: 'Implemented HubSpot to centralize records from each store and organize leads by source and category. This made it easier to follow up on inquiries and sales opportunities for each store.',
      },
      {
        project: 'User experience analysis',
        text: 'Analyzed heatmaps to identify browsing patterns and guide usability improvements across the sites.',
      },
    ],
    results: ['18 online stores managed', '6 specialized sites'],
  },
  {
    title: 'Web Designer',
    company: 'Secretaría de Cultura, San Miguel de Allende',
    bullets: [
      { text: 'Built institutional websites and pages for cultural events. Integrated Matterport virtual tours and gave visitors access via QR codes.' },
      { text: 'More than 50% of users accessed the website via QR codes.' },
    ],
    results: ['Virtual tours with Matterport', 'Over 50% of users accessed the website via QR codes'],
  },
];

const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const englishMonth = ({ datetime }: Role['start']) => ({
  datetime,
  label: monthFormat.format(new Date(`${datetime}-01T00:00:00Z`)),
});

export const workHistory: Role[] = originalHistory.map(({ start, end }, index) => ({
  ...translations[index],
  start: englishMonth(start),
  end: englishMonth(end),
}));

export const technicalSkills = [
  {
    category: 'Frontend development',
    tools: 'Astro, Next.js, React, JavaScript, semantic HTML, responsive CSS, and Tailwind CSS.',
  },
  {
    category: 'E-commerce and CMS',
    tools: 'Shopify, WordPress (custom themes, hooks, ACF, Elementor), WooCommerce, Webflow, and HubSpot CMS.',
  },
  {
    category: 'Organic visibility',
    tools: 'Technical SEO, AEO, and GEO. Semrush, Ahrefs, Ranki, Rank Math, and Yoast SEO.',
  },
  {
    category: 'Infrastructure and deployment',
    tools: 'Git and GitHub, Cloudflare, cPanel, Plesk, DNS, SSL, migrations, Easypanel, and Dokploy.',
  },
  {
    category: 'Automation and AI',
    tools: 'n8n, Zapier, Google Apps Script, CRM integrations, OpenAI API, ElevenLabs, Claude Code, Codex, and Kimi K3.',
  },
  {
    category: 'Analytics, performance, and design',
    tools: 'GA4, Google Tag Manager, Search Console, Microsoft Clarity, LiteSpeed Cache, and Figma.',
  },
];

export const education = {
  ...originalEducation,
  degree: 'Bachelor’s degree in Economics',
  certifications: [
    'SEO Specialization · UC Davis and Coursera',
    'Google AI Professional Certificate',
    'Web Development with HTML, CSS, and JavaScript · Google',
    'Legacy Responsive Web Design · Codecademy',
  ],
};
