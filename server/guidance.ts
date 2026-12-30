import { config } from "./config.ts";
import {
  kb,
  norm,
  salesEvidence,
  type Language,
  type Turn,
} from "./knowledge.ts";

// Only the application selects actions. A request for a link is not a request
// for a generated explanation, and does not execute the destination.
export function navigation(q: string, l: Language) {
  const es = l === "es";
  const request =
    /\b(enlace|link|seccion|section|navegar|ir a|llevame|muestrame|muestras|ensename|ver|abrir|abre|acceder|descargar|descarga|consultar|donde encuentro|como llego|show|see|view|visit|take me|go to|find|download|open|browse|direct me)\b/.test(
      q,
    );
  if (
    /^(quiero |como puedo |puedo |i want to |how can i |how do i )?(contactar a|contact|reach|hablar con) alexis$/.test(
      q,
    )
  )
    return {
      text: es
        ? "Aquí puedes contactar a Alexis."
        : "Here’s how to reach Alexis.",
      id: "contact",
    };
  if (
    !request ||
    /\b(compar\w*|recom\w*|which|why|por que|cual|logros|detalles|explain|describe|explica\w*|usan|usado|built with)\b/.test(
      q,
    )
  )
    return;
  if (/\blinkedin\b/.test(q))
    return {
      text: es
        ? "Aquí tienes el perfil de Alexis en LinkedIn."
        : "Here’s Alexis’s LinkedIn profile.",
      id: "linkedin",
    };
  if (/\b(cv|curriculum|resume|hoja de vida)\b/.test(q))
    return {
      text: es
        ? "Aquí puedes abrir el CV de Alexis."
        : "You can open Alexis’s resume here.",
      id: "cv",
    };
  if (
    /\b(proyectos|projects|portafolio|portfolio|casos|case studies)\b/.test(
      q,
    ) &&
    !/\b(con|with|que|that|using|en los)\b/.test(
      q.replace(/^.*?proyectos |^.*?projects /, ""),
    )
  )
    return {
      text: es
        ? "Explora los proyectos de Alexis y abre el caso que te interese."
        : "Explore Alexis’s projects and open any case study.",
      id: "projects",
    };
  if (
    /\b(stack|habilidades|skills|especialidades|technologies|tecnologias)\b/.test(
      q,
    )
  )
    return {
      text: es
        ? "Aquí puedes explorar las herramientas y especialidades de Alexis."
        : "Explore Alexis’s tools and specialties here.",
      id: "skills",
    };
  if (
    /\b(experiencia|experience|trayectoria|career|work history)\b/.test(q) &&
    !/\b(con|with|as a|como)\b/.test(q)
  )
    return {
      text: es
        ? "Consulta la trayectoria profesional de Alexis aquí."
        : "See Alexis’s employment history here.",
      id: "experience",
    };
  if (/\b(resultados|results|impacto|impact)\b/.test(q))
    return {
      text: es
        ? "Aquí tienes sus resultados destacados."
        : "Explore his results here.",
      id: "results",
    };
  if (/\b(contacto|contact)\b/.test(q))
    return {
      text: es
        ? "Aquí tienes los datos de contacto de Alexis."
        : "Here are Alexis’s contact details.",
      id: "contact",
    };
}

export function aboutNexo(q: string, l: Language) {
  const self =
    /\b(nexo|tu|tus|usas|utilizas|usando|funcionas|funcionamiento del chatbot|fuiste creado|fuiste construido|chatbot del portafolio|este chatbot|este asistente|usa el chatbot|utiliza el asistente|the chatbot use|te crearon|te desarrollaron|te alimenta|te impulsa|estas hecho|you|your|this (assistant|chatbot)|powering|behind the bot)\b/.test(
      q,
    );
  if (
    self &&
    /\b(proposito|para que sirves|a que se dedica|tu funcion|role|purpose|what can you do|que puedes hacer)\b/.test(
      q,
    )
  )
    return (
      kb.personality.identity[l] +
      (l === "es"
        ? " Puedo orientarte sobre sus proyectos, trayectoria y servicios en español o inglés."
        : "I can help you explore his projects, experience and services in English or Spanish.")
    );
  const model =
    /\b(ia|inteligencia artificial|ai|artificial intelligence|api|modelo|model|llm|proveedor|provider|deepseek|gpt|motor|powers|powered|chatbot)\b/.test(
      q,
    );
  const stack =
    /\b(arquitectura|architecture|astro|node|backend|3d|animacion\w*|animation\w*|creado|desarroll\w*|built|implement\w*|constru\w*|tecnologia\w*|tech|technologies|technology|stack|program\w*|hecho)\b/.test(
      q,
    );
  const how =
    /\b(funcion\w*|how|works?|respuestas|answers|memoria|knowledge|conocimiento|limites|limitaciones|idiomas|languages|memoria|datos|informacion|voz|microfono|voice|speak|audio)\b/.test(
      q,
    );
  if (
    !self ||
    (!model && !stack && !how) ||
    (!q.includes("nexo") &&
      /\b(alexis|dna evoluciona|keeg|tell me about|tell me more|recommend|recomiendas|integrarias|would you|should|implementarias|mi empresa)\b/.test(
        q,
      ))
  )
    return;
  const es = l === "es";
  const name =
    config.model === "deepseek-flash" &&
    /\b(modelo|model|llm|version)\b/.test(q)
      ? " (deepseek-flash)"
      : "";
  const parts = [];
  if (stack || how)
    parts.push(
      es
        ? "Soy Nexo, el asistente virtual de Alexis. El portafolio está construido con Astro y mi backend funciona en Node.js. El robot 3D y sus animaciones se ejecutan en el navegador."
        : "I’m Nexo, Alexis’s virtual assistant. The portfolio uses Astro and my backend runs on Node.js. The 3D robot and its animations run in your browser.",
    );
  parts.push(
    es
      ? "Utilizo DeepSeek" +
          name +
          " para las respuestas generativas. Selecciono información de una base de conocimiento profesional sobre Alexis, sus proyectos y su experiencia."
      : "I use DeepSeek" +
          name +
          " to generate answers. I select relevant information from a professional knowledge base about Alexis, his projects and his experience.",
  );
  if (how || stack)
    parts.push(
      es
        ? "Respondo en español e inglés y resuelvo consultas frecuentes de forma local. La pestaña Voz requiere Azure Speech y tu permiso para usar el micrófono."
        : "I answer in English and Spanish and handle common questions locally. The Voice tab requires Azure Speech and your permission to use the microphone.",
    );
  return parts.join("\n\n");
}

export function timeline(l: Language) {
  const date = (iso: string) =>
    new Intl.DateTimeFormat(l === "es" ? "es-MX" : "en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(iso + "-01T00:00:00Z"));
  return kb.experience.map((job) => {
    const name =
      job.organization +
      (job.former_name
        ? (l === "es" ? " (antes " : " (formerly ") + job.former_name + ")"
        : "");
    return (
      "**" +
      name +
      "** · " +
      job.role[l] +
      "\n" +
      date(job.start) +
      " – " +
      (job.end ? date(job.end) : l === "es" ? "actualidad" : "present") +
      ". " +
      job.work[l]
    );
  });
}

export function recruiting(q: string, l: Language) {
  const es = l === "es";
  const growth =
    /\b(growth (engineer\w*|developer)|ingenier\w* (de )?(growth|crecimiento))\b/.test(
      q,
    );
  const gtm = /\b(go to market|gtm engineer\w*)\b/.test(q);
  const full = /\bfull ?stack\b/.test(q);
  if (!growth && !gtm && !full) return;
  if (
    /\b(proyecto|project|aplicacion|app|architecture|arquitectura|sitio|website)\b/.test(
      q,
    ) &&
    !/\b(rol|role|contrat\w*|hire|vacante|candidato|candidate|perfil|puesto)\b/.test(
      q,
    )
  )
    return;
  const role = gtm
    ? "Go-to-Market Engineer"
    : growth
      ? "Growth Engineer"
      : "Full Stack Developer";
  const history = timeline(l);
  const formal =
    /\b(ha (ocupado|trabajado|sido|tenido)|cargo formal|puesto formal|fue|formally|officially|ever (been|worked|held)|worked as|held the|job title|has (alexis|he) been|was (alexis|he))\b/.test(
      q,
    );
  const intro = es
    ? "Alexis lidera el desarrollo web en Keeg. Cuenta con más de cuatro años de experiencia, más de 50 proyectos web y más de 40 automatizaciones."
    : "Alexis leads web development at Keeg. He brings over four years of experience, more than 50 web projects and over 40 automations.";
  const examples = [];
  if (growth)
    examples.push(
      es
        ? "**Growth Engineer** · Alexis combina SEO técnico, GEO, AEO y analítica digital para conectar captación y seguimiento. En General Paint se registraron más de 2,000 registros de prospectos. Su formación en Economía le ayuda a evaluar el impacto comercial de las decisiones técnicas."
        : "**Growth Engineer** · Alexis connects technical SEO, GEO, AEO and digital analytics with lead capture and follow-up. General Paint recorded over 2,000 lead registrations. His economics background helps him assess the business impact of technical decisions.",
    );
  if (gtm)
    examples.push(
      es
        ? "**Go-to-Market Engineer** · Conectó CRM y WhatsApp en Keeg. En Devox automatizó la entrega de fichas técnicas y facilitó las solicitudes de cotización. El proyecto superó los 3,500 registros de prospectos."
        : "**Go-to-Market Engineer** · He connected CRM systems with WhatsApp at Keeg. At Devox he automated technical datasheet delivery and streamlined quote requests. The project generated over 3,500 lead records.",
    );
  if (full)
    examples.push(
      es
        ? "**Full Stack** · Alexis combina interfaces en React y Next.js, como las de Eurolab, con experiencia de backend. En DNA Evoluciona desarrolló un chatbot de soporte para web y WhatsApp con Node.js y la API de OpenAI."
        : "**Full Stack** · Alexis pairs React and Next.js frontend work on Eurolab with hands-on backend experience. At DNA Evoluciona he built a web and WhatsApp support chatbot with Node.js and the OpenAI API.",
    );
  const facts = [intro, ...examples, ...history, kb.profile.education[l]];
  if (growth || gtm) facts.push(salesEvidence(l));
  const text = [
    formal
      ? es
        ? "El cargo actual de Alexis es Jefe de Desarrollo Web. " +
          role +
          " es un perfil al que se orienta su experiencia."
        : "Alexis’s current title is Head of Web Development. His responsibilities align with a " +
          role +
          " role."
      : intro,
    ...examples,
  ].join("\n\n");
  return { text, facts, formal };
}

const topics: Record<string, RegExp> = {
  sales:
    /\b(comercial\w*|ventas|prospectos|sales|leads?|seguimiento|cotizaciones)\b/,
  crm: /\b(crm|integraciones|integrations|hubspot|kommo)\b/,
  ai: /\b(ia|ai|chatbots?|inteligencia artificial|artificial intelligence)\b/,
  commerce:
    /\b(e ?commerce|comercio electronico|tiendas?|stores?|shopify|pedidos|inventario|online shops?|carritos?)\b/,
  analytics: /\b(seo|analitica|analytics|reportes|rendimiento|performance)\b/,
  operations:
    /\b(operacion\w*|intern\w*|operations|tareas|procesos administrativos|administrativ\w*)\b/,
};
const confirmed = new Map(
  kb.automation_experience
    .filter((a) => a.status === "confirmed_by_alexis")
    .map((a) => [a.id, a]),
);
export function workflows(q: string, l: Language) {
  const all =
    /\b(20|veinte|twenty|todas|todos|complet\w*|all|full list|catalogo)\b/.test(
      q,
    );
  const groups = kb.automation_groups.filter(
    (g) => all || topics[g.id]?.test(q),
  );
  if (!groups.length) return;
  const lines = groups.flatMap((g) =>
    g.items.flatMap((id) => {
      const a = confirmed.get(id);
      return a ? ["**" + g.label[l] + "** · " + a.name[l]] : [];
    }),
  );
  const intro = all
    ? l === "es"
      ? "Alexis ha realizado más de 40 automatizaciones. Estos son los " +
        lines.length +
        " tipos documentados."
      : "Alexis has built over 40 automations. Here are the " +
        lines.length +
        " documented types."
    : l === "es"
      ? "Ejemplos de automatizaciones implementadas por Alexis"
      : "Examples of automations Alexis has built";
  return {
    all,
    lines,
    text:
      intro +
      "\n" +
      lines
        .map((v, i) =>
          all
            ? i + 1 + ". " + v
            : "- " + (groups.length === 1 ? v.split(" · ")[1] : v),
        )
        .join("\n"),
  };
}

// Resolve a quote against the latest solution, never against an old intake form.
// Visitor-supplied details guide the question but are not evidence of prior work.
export function quote(q: string, history: Turn[], l: Language) {
  const es = l === "es";
  const refers =
    /\b(esa|ese|esta|este|eso|esto|anterior|solucion|implementarl[ao]|hacerlo|hacerla|integrarl[ao]|it|this|that|such|solution|the integration)\b/.test(
      q,
    ) || /^(y |and )/.test(q);
  const recent = refers ? history.slice(-8).reverse() : [];
  const mentions =
    /\b(crm|whats ?app|hubspot|kommo|salesforce|go ?high ?level|zoho|clientify)\b/;
  const ecommerce = /\b(tienda|store|shopify|woo ?commerce|e ?commerce)\b/;
  const web = /\b(seo|web|website|sitio)\b/;
  const service = (s: string) =>
    mentions.test(s) || ecommerce.test(s) || web.test(s);
  const topics = recent.map((t) => norm(t.question));
  const topic = service(q)
    ? q
    : (topics.find(service) ?? recent.map((t) => norm(t.answer)).find(service));
  if (topic && !mentions.test(topic) && refers && !service(q)) {
    if (ecommerce.test(topic))
      return es
        ? "Para cotizar la tienda, Alexis revisaría el tamaño del catálogo, los pagos, los envíos y la sincronización del inventario."
        : "For the store, Alexis would scope the catalog, payments, shipping and inventory synchronization.";
    if (/\bseo\b/.test(topic))
      return es
        ? "Para estimar el trabajo de SEO, Alexis revisaría el tamaño del sitio, su estado técnico y el alcance de los cambios de contenido."
        : "For SEO work, Alexis would review site size, technical health and the scope of content changes.";
    return es
      ? "Para cotizar el sitio, Alexis revisaría las secciones, las funciones a medida, las integraciones y el mantenimiento."
      : "To quote the website, Alexis would review the pages, custom features, integrations and maintenance.";
  }
  if (!topic || !mentions.test(topic)) return;
  // Do not carry details from a different website or store into a CRM quote.
  const boundary = topics.findIndex(
    (s) => !mentions.test(s) && (web.test(s) || ecommerce.test(s)),
  );
  const detail = [
    q,
    ...(boundary < 0 ? topics : topics.slice(0, boundary)),
  ].join(" ");
  const whatsapp = /whats ?app/.test(detail + " " + topic);
  const crm = detail.match(
    /\b(hubspot|kommo|salesforce|go ?high ?level|zoho|clientify)\b/,
  )?.[0];
  const name = crm
    ? ({
        hubspot: "HubSpot",
        kommo: "Kommo",
        salesforce: "Salesforce",
        zoho: "Zoho",
        clientify: "Clientify",
      }[crm] ?? "GoHighLevel")
    : "CRM";
  const integration = whatsapp
    ? es
      ? name + " con WhatsApp"
      : name + " with WhatsApp"
    : name;
  let text = es
    ? "Para integrar " +
      integration +
      ", Alexis evaluaría el CRM actual, el volumen de conversaciones y la cantidad y complejidad de los flujos. También influyen el uso de IA, otras integraciones, la infraestructura y el mantenimiento. El precio depende del alcance."
    : "To integrate " +
      integration +
      ", Alexis would assess the current CRM, conversation volume and the number and complexity of workflows. AI features, additional integrations, infrastructure and maintenance also affect the quote.";
  const questions = [
    [
      !!crm ||
        /sin crm|no (usamos|tenemos|hay) crm|no crm|ninguno/.test(detail),
      "¿Qué CRM utilizan actualmente?",
      "Which CRM do you currently use?",
    ],
    [
      /\b\d+ (mensajes|conversaciones|chats?|consultas|messages|conversations|al mes|per month)|volumen (alto|bajo)|high volume/.test(
        detail,
      ),
      "¿Cuántas conversaciones reciben al mes aproximadamente?",
      "Roughly how many conversations do you handle per month?",
    ],
  ] as const;
  const next = questions.find(
    ([known, sp, en]) =>
      !known &&
      !recent.some((t) => t.answer.includes(sp) || t.answer.includes(en)),
  );
  if (next) text += "\n\n" + next[es ? 1 : 2];
  return text;
}

export function projectDetail(
  id: string,
  l: Language,
  query: string,
  history: Turn[],
) {
  const es = l === "es";
  const card = kb.projects.find((p) => p.id === id)?.[l];
  if (!card) return;
  const previous = norm(history.map((t) => t.answer).join(" "));
  if (id === "devox") {
    const catalog = es
      ? "Alexis desarrolló un catálogo de recubrimientos industriales para que los compradores pudieran localizar el producto adecuado por resina, superficie, industria o especificaciones. La galería RAL facilita identificar los tonos por familia y código."
      : "Alexis built an industrial coatings catalog where buyers can narrow products by resin, surface, industry or technical specifications. A RAL gallery helps them identify colors by family and code.";
    const forms = es
      ? "Alexis usó Google Apps Script para enviar automáticamente por correo la ficha técnica que solicita cada visitante. Un segundo formulario permite pedir una cotización desde el producto y registrar el interés para dar seguimiento comercial."
      : "Alexis used Google Apps Script to email visitors the technical datasheet for the product they selected. A separate quote form on each product page captures inquiries for sales follow-up.";
    const more = es
      ? "Cada ficha reúne características, usos recomendados y acceso a la documentación técnica. El catálogo se construyó con WordPress, Elementor y JavaScript."
      : "Each product page brings together features, recommended uses and access to technical documentation. The catalog uses WordPress, Elementor and JavaScript.";
    const details = /automat|formular|correo|email|quote form/.test(query)
      ? [forms, catalog, more]
      : [catalog, forms, more];
    const fresh = details.filter((s) => !previous.includes(norm(s)));
    return (fresh.length ? fresh : [more]).slice(0, 2).join("\n\n");
  }
  if (id === "general-paint")
    return es
      ? "Alexis convirtió el catálogo de pintura en una guía de compra. Un cuestionario recomienda productos según la superficie, el visualizador con IA permite probar colores y las calculadoras ayudan a estimar la cantidad de pintura. Desde cada producto se puede solicitar asesoría."
      : "Alexis turned the paint catalog into a buying guide. A quiz recommends products by surface, an AI visualizer lets visitors preview colors and calculators help estimate paint quantities. Visitors can request advice from each product page.";
  const features = card.description
    .slice(1)
    .filter((s) => s.includes(":"))
    .map((s) => s.split(":")[0])
    .filter((s) => s.length < 85);
  const fresh = features.filter((s) => !previous.includes(norm(s)));
  const items = (fresh.length ? fresh : features).slice(0, 3);
  return (
    (es ? "Alexis trabajó en " : "Alexis worked on ") +
    kb.projects.find((p) => p.id === id)!.name +
    " (" +
    card.sector +
    "). " +
    (items.length
      ? (es ? "Funciones destacadas" : "Key features") +
        "\n" +
        items.map((s) => "- " + s).join("\n")
      : card.summary + ".")
  );
}
