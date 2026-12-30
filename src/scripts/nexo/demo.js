// All examples are public portfolio facts. The view only consumes text,
// action IDs and a gesture, never markup from a provider.
const topics = [
  [
    "contact",
    /\b(contact\w*|linkedin|whats\s?app|telefono|phone|correo|email|reach|hire|contratar\w*)\b/,
  ],
  ["cv", /\b(cv|resume|curriculum|hoja de vida)\b/],
  [
    "seo",
    /\b(seo|geo|aeo|visibilidad|buscadores|posicionamiento|search engines?|rankings?)\b/,
  ],
  [
    "automation",
    /\b(automat\w*|integracion\w*|integrations?|crm|odoo|hubspot|n8n|zapier)\b/,
  ],
  [
    "ai",
    /\b(ia|ai|inteligencia artificial|artificial intelligence|chatbots?|openai)\b/,
  ],
  [
    "projects",
    /\b(proyectos?|projects?|portafolio|portfolio|cases?|casos?|clientes?|clients?|eurolab|devox|general paint)\b/,
  ],
  [
    "experience",
    /\b(experiencia\w*|experience|trabaj\w*|puestos?|keeglab|dna evoluciona|trayectoria|background|career|employment|jobs?|worked)\b/,
  ],
  [
    "skills",
    /\b(habilidades|tecnolog\w*|herramientas|stack|skills?|technolog\w*|tools?|frameworks?|lenguajes|languages?)\b/,
  ],
  [
    "services",
    /\b(servicios?|services?|ofrec\w*|offer\w*|ayudar\w*|help|what can alexis do)\b/,
  ],
  [
    "web",
    /\b(web|websites?|desarrollo|development|sitios?|e-?commerce|tiendas?|stores?|wordpress|shopify|astro|react|next\.?js)\b/,
  ],
  ["farewell", /\b(adios|hasta luego|gracias|bye|thank you|thanks|goodbye)\b/],
  [
    "intro",
    /\b(hola|hello|hi|hey|buen(o|a)s|quien es|presenta\w*|sobre alexis|a que se dedica|who is|who.s alexis|about alexis|what does alexis do)\b/,
  ],
];
const replies = {
  intro: [
    "Alexis Rivera es Web & Growth Developer en León, México. Combina desarrollo web, SEO y automatización para convertir visitas en oportunidades comerciales.",
    "Alexis Rivera is a Web & Growth Developer based in León, Mexico. He combines web development, SEO and automation to turn visits into sales opportunities.",
    ["experience", "projects"],
  ],
  experience: [
    "Alexis tiene más de cuatro años de experiencia. Dirige el desarrollo web en Keeg (antes Keeglab). Antes coordinó e-commerce en DNA Evoluciona y desarrolló sitios para la Secretaría de Cultura.",
    "Alexis has over four years of experience. He leads web development at Keeg (formerly Keeglab). He previously coordinated e-commerce at DNA Evoluciona and built websites for the Secretaría de Cultura.",
    ["experience"],
  ],
  projects: [
    "Alexis ha desarrollado más de 50 proyectos web. En el portafolio puedes explorar 20 casos, entre ellos Eurolab, Devox y General Paint.",
    "Alexis has delivered over 50 web projects. Explore 20 case studies in his portfolio, including Eurolab, Devox and General Paint.",
    ["projects"],
    "explore",
  ],
  web: [
    "Alexis desarrolla sitios corporativos, tiendas en línea, catálogos y landing pages. Trabaja con WordPress, WooCommerce, Shopify, Astro y React, entre otras herramientas.",
    "Alexis builds corporate websites, online stores, catalogs and landing pages with tools such as WordPress, WooCommerce, Shopify, Astro and React.",
    ["projects", "skills"],
  ],
  seo: [
    "Alexis trabaja con SEO técnico, GEO y AEO para mejorar la visibilidad en buscadores y plataformas de IA. En Parfo Lab optimizó la estructura y el contenido del sitio.",
    "Alexis uses technical SEO, GEO and AEO to improve visibility in search engines and AI platforms. At Parfo Lab he optimized site structure and content.",
    ["experience"],
  ],
  automation: [
    "Alexis usa n8n, Apps Script, Zapier, HubSpot y Odoo para conectar procesos.",
    "Alexis uses n8n, Apps Script, Zapier, HubSpot and Odoo to connect workflows.",
    ["skills"],
  ],
  ai: [
    "En DNA Evoluciona, Alexis desarrolló un chatbot de soporte por WhatsApp con Node.js y la API de OpenAI. Adaptó las respuestas al catálogo de cada tienda.",
    "At DNA Evoluciona, Alexis built a WhatsApp support chatbot using Node.js and the OpenAI API. He tailored the answers to each store’s catalog.",
    ["experience"],
  ],
  skills: [
    "Alexis trabaja con JavaScript, React, Next.js, Astro, PHP y WordPress. También usa GA4, Google Tag Manager y Microsoft Clarity para medir el rendimiento.",
    "Alexis works with JavaScript, React, Next.js, Astro, PHP and WordPress. He also uses GA4, Google Tag Manager and Microsoft Clarity to measure performance.",
    ["skills"],
  ],
  services: [
    "Alexis desarrolla y optimiza sitios web y tiendas en línea. También integra analítica, automatiza procesos y mejora la visibilidad en buscadores.",
    "Alexis builds and optimizes websites and online stores. He also sets up analytics, automates workflows and improves search visibility.",
    ["projects", "whatsapp"],
  ],
  cv: [
    "Aquí puedes consultar el CV completo de Alexis. El PDF se abre en otra pestaña.",
    "Here’s Alexis’s full resume. The PDF opens in a new tab.",
    ["cv"],
    "resume",
  ],
  contact: [
    "Puedes contactar a Alexis directamente por WhatsApp o visitar su perfil de LinkedIn.",
    "You can reach Alexis directly on WhatsApp or visit his LinkedIn profile.",
    ["whatsapp", "linkedin"],
    "contact",
  ],
  farewell: [
    "¡Gracias por visitar el portafolio de Alexis! Hasta pronto.",
    "Thanks for visiting Alexis’s portfolio. See you soon!",
    [],
    "goodbye",
  ],
  unknown: [
    "No tengo esa información confirmada. Puedo orientarte sobre los proyectos y la experiencia de Alexis.",
    "I don’t have confirmed information on that. I can help with Alexis’s projects and experience.",
    ["projects", "experience"],
  ],
};
export function answer(message, locale, topic) {
  const query = message.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const key =
    topic ||
    topics.find(([, pattern]) => pattern.test(query))?.[0] ||
    "unknown";
  const [es, en, actions, gesture = "reply"] = replies[key];
  return { text: locale === "es" ? es : en, actions, gesture };
}
