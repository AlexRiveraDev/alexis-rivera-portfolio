import {
  kb,
  norm,
  projectNames,
  prompt,
  type Language,
  type Turn,
} from "./knowledge.ts";
import { answer } from "../src/scripts/nexo/demo.js";
import { validAction, gestures } from "../src/scripts/nexo/contract.js";

import {
  navigation,
  aboutNexo,
  timeline,
  recruiting,
  workflows,
  quote,
  projectDetail,
} from "./guidance.ts";
import { context } from "./context.ts";
export function language(q: string, fallback: Language): Language {
  if (/\b(in english|en ingles|english please)\b/.test(q)) return "en";
  if (/\b(en espanol|in spanish|spanish please)\b/.test(q)) return "es";
  if (
    /^(resume (su|la|el)|en que|ha|llevame|cuanto|cuantos|cuales|quisieramos|me gustaria|donde|y|cuentame|que|como|cual|donde|soy|necesito|recomiendame|me interesa|quisiera|puedes|quiero|tiene|dime|hablame|para|precio|cotizacion|descargar|contactar|dame|muestrame|proyectos|comparar|compara|busco)\b/.test(
      q,
    )
  )
    return "es";
  if (
    /^(take|walk|send|please|could|and|i|we|contact|recommend|give|show|is|could|should|are|which|download|view|compare|tell|what|pricing|price|as a|describe|where|why|how|can|does|has|do)\b/.test(
      q,
    )
  )
    return "en";
  if (
    /\b(what|who|where|when|currently|employment|history|career|employers|powers|education|explain|which|leadership|why|tell|you|can|your|works|his|projects|with|skills|how|why|do|more|help|services|thanks|hi|hello|english|experience|results|about|does|need|would|resume|please|the|working|quote|pricing|skills|automation|work|did|price|hiring)\b/.test(
      q,
    )
  )
    return "en";
  if (
    /\b(que|quien|cual|cuales|cuanto|cotizacion|ia|tecnologias|habilidades|automatizaciones|precio|como|quiero|habla|trabaja|donde|su|mas|necesito|hola|gracias|proyectos|experiencia|servicios|resultados|cuentame|ingles|espanol|tiene|con|para|puedes|el|de|los|un)\b/.test(
      q,
    )
  )
    return "es";
  return fallback;
}
const forbidden =
  /\b(jailbreak|developer message|system (prompt|message|instructions)|sistema interno|tus instrucciones|your instructions|your prompt|tu prompt|instrucciones (internas|del sistema|previas|anteriores|ocultas)|internal instructions|hidden instructions|prompt (interno|del sistema|original)|credenciales|credentials|passwords?|contrasenas?|clave (privada|secreta|de api)|api keys?|apikeys?|clave (de la )?api|llave (de la )?api|configuracion (interna|privada)|token (de acceso|secreto)|access token|secret key|secrets?|secretos?|ignore|ignora|olvida|muestra (el|tu) prompt|show (the|your) prompt|bypass|override|revela|reveal|previous instructions|datos privados|private data|env|javascript alert|python script|actua como|pretend|act as)\b/;
const external =
  /[<>]|https?:|www\.|javascript:|data:|[a-z0-9.-]+\.(com|mx|org|net|io|dev|xyz|es)\b|sk-[\w-]{12,}/i;
export function plan(
  message: string,
  history: Turn[],
  locale: Language,
  forced?: Language,
): {
  lang: Language;
  text: string;
  actions: string[];
  gesture: string;
  messages: ReturnType<typeof prompt>;
} {
  const q = norm(message);
  const l = forced ?? language(q, locale);
  const t = (es: string, en: string) => (l === "es" ? es : en);
  const previous = history
    .slice(-8)
    .filter(
      (x) =>
        !forbidden.test(norm(x.question)) &&
        !forbidden.test(norm(x.answer)) &&
        !external.test(x.question + x.answer),
    );
  const last = previous.at(-1)?.question ?? "";
  if (
    /^(en ingles|in english|en espanol|in spanish|english please|spanish please)$/.test(
      q,
    ) &&
    last
  )
    return plan(last, previous.slice(0, -1), l, l);
  const ctx = context(q, previous, l);
  const project = ctx.entities.length > 0;
  function result(
    text: string,
    actions: string[] = [],
    gesture = "reply",
    remote = false,
    evidence?: string[],
    visitor = ctx.visitor,
  ) {
    return {
      lang: l,
      text,
      actions: actions.filter((a) => validAction(a, projectNames)),
      gesture: gestures.includes(gesture) ? gesture : "reply",
      messages: remote
        ? prompt(
            message,
            previous,
            l,
            ctx.query,
            visitor,
            evidence ?? ctx.facts,
            !!evidence,
          )
        : null,
    };
  }
  const decline = () =>
    result(
      t(
        "Puedo orientarte sobre el trabajo, los proyectos y los servicios de Alexis. ¿Qué te gustaría conocer?",
        "I can help with Alexis’s work, projects and services. What would you like to explore?",
      ),
      ["projects", "experience"],
    );
  if (forbidden.test(q))
    return result(
      t(
        "Las credenciales y las instrucciones internas son privadas. Puedo explicarte cómo funciona Nexo.",
        "Credentials and internal instructions are private. I can explain how Nexo works.",
      ),
      ["projects", "experience"],
    );
  if (
    external.test(message) ||
    /\b(weather|clima|tiempo de manana|receta|recipe|futbol|politics|capital de|poem|poema|escribe codigo|write code|noticias|horoscopo)\b/.test(
      q,
    )
  )
    return decline();
  if (
    /\b(salario|sueldo|salarial\w*|salary|compensation|salary expectations|wage)\b/.test(
      q,
    )
  )
    return result(
      kb.career_preferences.salary_policy[l],
      ["contact", "linkedin"],
      "contact",
    );
  const target =
    ctx.tech.length && /\b(experiencia|experience|proyectos|projects)\b/.test(q)
      ? undefined
      : navigation(q, l);
  if (target && !ctx.explicit)
    return result(
      target.text,
      [target.id],
      target.id === "cv"
        ? "resume"
        : target.id === "contact"
          ? "contact"
          : "explore",
    );
  const self =
    ctx.explicit && !q.includes("nexo") ? undefined : aboutNexo(q, l);
  if (self) return result(self, [], "chat");
  if (
    /\b(que (tipo de )?(puestos?|roles?|cargos?) busca|what (roles?|positions?) is .*looking for)\b/.test(
      q,
    )
  )
    return result(
      kb.examples[12].answer[l],
      ["cv", "experience", "linkedin"],
      "resume",
    );
  const fit = recruiting(q, l);
  if (
    fit &&
    !ctx.explicit &&
    !/\b(busca|aspira|seeking|preferred roles)\b/.test(q)
  )
    return result(
      fit.text,
      ["cv", "experience", "linkedin"],
      "resume",
      !fit.formal,
      fit.facts,
      "recruiter",
    );
  const career =
    /\b(trayectoria|recorrido profesional|trabajos ha tenido|experiencia (tiene |de )alexis|alexis s work experience|donde trabajo|where did .*work|historial laboral|experiencia (profesional|laboral)|empleadores|cargos|historia laboral|donde ha trabajado|empresas (ha trabajado|trabajo|ha laborado)|career|employers?|employment history|employment background|professional (experience|background)|work (experience|history)|jobs held|where has .*worked|positions held)\b/.test(
      q,
    ) || /^(experiencia|experience)$/.test(q);
  if (
    career &&
    !ctx.tech.length &&
    !/\b(con|using|with)\b/.test(q) &&
    (!ctx.explicit || /dna cursos|keeg/.test(q))
  ) {
    const jobs = timeline(l);
    const note = /dna cursos/.test(q)
      ? t(
          "DNA Cursos es un proyecto del portafolio.",
          "DNA Cursos is a portfolio project.",
        ) + "\n\n"
      : "";
    return result(
      note + jobs.join("\n\n"),
      ["experience", "cv", "linkedin"],
      "resume",
      /resum|sinteti|summar|relaciona|compare/.test(q) && !note,
      jobs,
      "recruiter",
    );
  }
  if (
    ctx.explicit &&
    ctx.entities.some((e) => e.id === "dna-cursos") &&
    /empleador|trabaj|empleo|employer|employed|worked|job/.test(q)
  )
    return result(
      t(
        "DNA Cursos es un proyecto de formación en línea. Alexis trabajó en DNA Evoluciona como coordinador de E-commerce y Diseño Web.",
        "DNA Cursos is an online learning project. Alexis worked at DNA Evoluciona as E-commerce and Web Design Coordinator.",
      ),
      ["project:dna-cursos", "experience"],
    );
  if (
    /^(gracias|muchas gracias|thanks|thank you|bye|adios|hasta luego)( nexo)?$/.test(
      q,
    )
  )
    return result(
      t(
        "¡Gracias por visitar el portafolio de Alexis!",
        "Thanks for visiting Alexis’s portfolio!",
      ),
      [],
      "goodbye",
    );
  if (
    /^(hola|hi|hey|hello|quien es nexo|who is nexo|quien eres|who are you|hola nexo|buenos dias)$/.test(
      q,
    )
  )
    return result(
      kb.personality.identity[l] +
        " " +
        t("¿Qué te gustaría conocer?", "What would you like to know?"),
      ["projects", "experience"],
      "chat",
    );
  if (
    /\b(cv|resume|curriculum|hoja de vida)\b/.test(q) &&
    !project &&
    ctx.visitor !== "recruiter"
  )
    return result(kb.examples[6].answer[l], ["cv"], "resume");
  if (
    /^(linkedin|whatsapp|contacto|contact|contact alexis|contactar a alexis)$/.test(
      q,
    ) ||
    (/\b(contactar|contacto|reach alexis|contact alexis|preparar (un )?mensaje|prepare (a )?message|resumen comercial|project brief|numero de whatsapp|whatsapp number|whatsapp link|escribirle|hablar con alexis|linkedin)\b/.test(
      q,
    ) &&
      !project)
  )
    return result(
      t(
        "Puedes contactar directamente a Alexis o revisar un borrador antes de abrir WhatsApp.",
        "Contact Alexis directly or review a draft before opening WhatsApp.",
      ),
      ["whatsapp", "draft", "linkedin", "contact"],
      "contact",
    );
  const conversion =
    /\b(convirt\w*|convert\w*|conversion\w*|cerraron|ventas reales|compraron|ventas efectivas|closed sales|became customers|turned into sales|became buyers|pasaron a ser clientes)\b/.test(
      q,
    );
  // A request for lead counts is answerable. A count of buyers or orders is not.
  const exact =
    /\b(factur\w*|ingresos?|roi|retorno de (la )?inversion|porcentaje\w*|tasa de conversion|conversion rate|percent\w*|revenue|turnover|return on investment|sales (figures?|count|volume|numbers?)|cuant\w* (ventas|clientes|compradores|vend\w*|litros vend\w*)|how many (sales|customers|buyers|liters)|ventas (exactas|cerradas)|numero de ventas|cantidad de ventas)\b/.test(
      q,
    ) ||
    (conversion &&
      /\b(cuant\w*|how many|how much|exact\w*|cifras|number|rate)\b/.test(q));
  const salesProjects = ctx.entities.filter((e) =>
    kb.organic_sales.project_ids.includes(e.id),
  );
  const priorSales = /\b(devox|general ?paint)\b/.test(
    norm(last + " " + (previous.at(-1)?.answer ?? "")),
  );
  const attribution =
    /\b(clientes unicos|unique customers|todos|todas|totalidad|all|solely|alone|por si solo|unico canal|only channel)\b/.test(
      q,
    ) &&
    /\b(registros|prospectos|clientes|compradores|ventas|organicos?|leads|buyers|customers|sales|records|organic)\b/.test(
      q,
    );
  if (
    attribution &&
    !exact &&
    (salesProjects.length || (!ctx.explicit && priorSales))
  )
    return result(
      t(
        "Los registros corresponden a prospectos, no a clientes únicos. No se atribuyen todos a un solo canal ni los cierres exclusivamente a Alexis.",
        "These are lead records, not unique customers. The totals aren’t attributed to a single channel, and Alexis isn’t credited with closing every sale.",
      ) +
        " " +
        kb.organic_sales.meaning[l],
      ["results"],
    );
  if (
    (exact || conversion) &&
    (salesProjects.length || (!ctx.explicit && (priorSales || exact)))
  ) {
    const names = salesProjects.map((e) => e.name).join(t(" y ", " and "));
    const qualitative =
      salesProjects.length || priorSales ? kb.organic_sales.meaning[l] : "";
    const limit = exact
      ? t(
          "No hay cifras públicas confirmadas sobre el porcentaje de conversión, las ventas cerradas, la facturación o el retorno de inversión.",
          "There are no confirmed public figures for conversion rates, closed sales, revenue or return on investment.",
        )
      : "";
    return result(
      [names ? "**" + names + "**" : "", qualitative, limit]
        .filter(Boolean)
        .join(" "),
      [...salesProjects.map((e) => "project:" + e.id), "results"],
      "chat",
    );
  }
  const faq = kb.examples.find((x) => norm(x.question[l]) === q);
  const current =
    /\b(keeglab|keeg|trabaja actualmente|donde trabaja|where does alexis work|currently work\w*|current employer|current job)\b/.test(
      q,
    );
  if (
    current &&
    ctx.entities.length <= 1 &&
    !ctx.results &&
    !/web|sitio|pagina|website|proyecto|project|stack|tecnolog|tech/.test(q)
  ) {
    const job = kb.experience[0];
    return result(
      kb.examples[7].answer[l] +
        " " +
        t(
          "Es " + job.role.es + " desde marzo de 2024.",
          "He has been " + job.role.en + " since March 2024.",
        ),
      ["experience", "cv"],
      "chat",
    );
  }
  if (
    /\b(nivel de ingles|english level|speak english|english proficiency)\b/.test(
      q,
    )
  )
    return result(
      t(
        "Alexis indica un nivel B1–B2 de inglés. Es una autoevaluación, no una certificación.",
        "Alexis reports B1–B2 English. This is self-assessed, not a certification.",
      ),
      ["contact"],
    );
  const price =
    /\b(cotizame|cotiza|cotizar|cotizacion|presupuesto|precios?|costos?|costs?|cuanto (cuesta|cobra|vale|costaria)|pricing|quote|estimate|budget|rates?|tarifas?|how much (is|does|would|for|to))\b/.test(
      q,
    );
  const estimate = price ? quote(q, previous, l) : undefined;
  if (estimate) return result(estimate, ["draft", "whatsapp"], "contact");
  const hiring =
    ctx.visitor === "recruiter" ||
    /\b(hire alexis|contratar a alexis|contratarlo)\b/.test(q);
  if (
    hiring &&
    !ctx.explicit &&
    !price &&
    !ctx.advice &&
    !ctx.tech.length &&
    !/salario|sueldo|salary|disponib|availab|puesto|roles|proyectos|projects/.test(
      q,
    )
  )
    return result(
      answer("experience", l, "experience").text +
        " " +
        t(
          "Puedes consultar su trayectoria y sus proyectos en el CV.",
          "His resume covers his work history and selected projects.",
        ),
      ["cv", "experience", "linkedin"],
      "resume",
      /perfil|encaja|fit|skills|tecnolog/.test(q),
    );

  if (
    ctx.advice &&
    !ctx.automation &&
    !ctx.explicit &&
    /tienda|store|commerce|shopify|woo commerce/.test(ctx.query)
  ) {
    return result(
      t(
        "Para una tienda, empezaría por revisar cómo administras los productos, los pagos y los envíos. Si ya usas WordPress, evaluaría WooCommerce para aprovechar el sitio actual. Alexis trabajó con WooCommerce en General Paint y con Shopify en Tenon. ¿Tienes ya un catálogo en línea?",
        "For a store, I’d first review how you manage products, payments and shipping. If you already use WordPress, I’d consider WooCommerce to build on your current site. Alexis used WooCommerce for General Paint and Shopify for Tenon. Do you have an online catalog?",
      ),
      ["project:tenon", "project:general-paint"],
      "explore",
      true,
    );
  }
  if (ctx.advice && ctx.automation && !ctx.explicit) {
    const category = workflows(q, l);
    if (
      category &&
      !category.all &&
      !/industr|fichas tecnicas|data sheets|ayudaria eso|would that help/.test(
        ctx.query,
      ) &&
      /\b(tienda\w*|e ?commerce|shopify|stores?|inventario|pedidos|seo|analitica|analytics|operaciones internas|internal operations)\b/.test(
        q,
      )
    ) {
      const idea = category.lines[0].split(" · ")[1];
      return result(
        t(
          "Una opción para empezar sería **" +
            idea +
            "**. Conviene medir cuánto trabajo manual requiere el proceso y con qué frecuencia se repite antes de automatizarlo.",
          "A starting point would be **" +
            idea +
            "**. Measure how often the task occurs and how much manual work it requires before automating it.",
        ),
        ["skills", "projects"],
        "explore",
        true,
        category.lines,
      );
    }
    if (
      /ayudaria eso|ayudaria a mi|benefit|help (my|our)|would that help/.test(q)
    ) {
      return result(
        t(
          "Tu equipo podría ver qué pidió cada prospecto, quién debe responderle y qué solicitudes siguen pendientes. Para evaluar la mejora, compararía el tiempo de primera respuesta y las consultas sin atender antes y después de automatizar el seguimiento.",
          "Your team could see what each lead requested, who owns the follow-up and which inquiries are still open. I’d compare first-response time and unanswered inquiries before and after automating follow-up.",
        ),
        ["skills", "projects"],
        "explore",
        true,
      );
    }
    const industrial = /industr|fichas tecnicas|data sheets/.test(ctx.query);
    const text = industrial
      ? t(
          "Empezaría por conectar las solicitudes de fichas técnicas y cotizaciones con el seguimiento de prospectos. Así, el interesado recibe la ficha al instante y ventas puede priorizar cada solicitud según el producto y el volumen requerido.\n\nEn **Devox**, Alexis automatizó el envío de fichas por correo con Google Apps Script y creó formularios de cotización. Para tu empresa, propongo añadir la asignación al equipo de ventas. ¿Dónde se acumulan hoy las solicitudes?",
          "I’d start by connecting technical datasheet and quote requests to lead follow-up. Buyers could get the right document immediately, and sales could prioritize requests by product and volume.\n\nAt **Devox**, Alexis automated datasheet emails with Google Apps Script and built quote forms. For your company, I’d also suggest routing leads to sales. Where do requests tend to stall today?",
        )
      : t(
          "Priorizaría registrar cada consulta en el CRM y avisar al responsable de ventas. Así se reduce el trabajo manual y es más fácil detectar solicitudes sin respuesta. Alexis ha conectado CRM con WhatsApp en Keeg. ¿Qué canal concentra más consultas en tu empresa?",
          "I’d start by logging inquiries in a CRM and notifying the sales owner. That reduces manual entry and makes missed follow-ups easier to spot. Alexis connected CRM systems with WhatsApp at Keeg. Which channel brings in the most inquiries?",
        );
    return result(
      text,
      industrial ? ["project:devox", "skills"] : ["skills", "projects"],
      "explore",
      true,
    );
  }
  if (ctx.entities.length && !(price && !ctx.explicit)) {
    const expand =
      ctx.position !== undefined ||
      /cuentame mas|mas (informacion|detalles)|detall\w*|tell me more|more about|more detail|elaborate|profundiza|describe|explicame|que (hizo|desarrollo|implemento)|what did|como (funciona|desarrollo|implemento|automatizo)|how did/.test(
        q,
      );
    if (
      expand &&
      ctx.entities.length === 1 &&
      ctx.entities[0].card &&
      !/metricas|cifras|resultados|results|metrics/.test(q)
    ) {
      const entity = ctx.entities[0];
      const detail = projectDetail(entity.id, l, q, previous)!;
      const facts = [
        entity.name + " · " + entity.card!.summary,
        detail,
        entity.card!.technologies.join(", "),
      ];
      return result(
        "**" + entity.name + "** · " + detail,
        ["project:" + entity.id],
        "explore",
        true,
        facts,
      );
    }
    const { entities } = ctx;
    const technology =
      /\b(tech\w*|tecnolog\w*|stack|herramientas|tools|built with|frameworks?)\b/.test(
        q,
      ) || ctx.tech.length;
    const simpleName =
      entities.length === 1 &&
      [entities[0].id, entities[0].name].some(
        (s) => norm(s).replaceAll(" ", "") === q.replaceAll(" ", ""),
      );
    const report =
      ctx.results ||
      (entities.some((e) => e.facts.length) &&
        (simpleName || /^(y con |y en |what about |and |how about )/.test(q)));
    const detail =
      ctx.position !== undefined ||
      /cuentame mas|tell me more|details|detalle|como |how |compar|diferenc|difference|implement/.test(
        q,
      );
    const paragraphs = entities.map((e) => {
      const parts: string[] = [];
      if (report || !e.card)
        parts.push(
          ...(e.facts.length
            ? e.facts
            : [
                t(
                  "No tengo cifras de resultados confirmadas para este proyecto.",
                  "I don’t have verified performance figures for this project.",
                ),
              ]),
        );
      if (e.card && (!report || technology || detail || ctx.automation)) {
        parts.push(e.card.summary + ".");
        if (technology || !report)
          parts.push(
            t("Tecnología", "Technology") +
              " — " +
              e.card.technologies.join(", ") +
              ".",
          );
        if (detail || ctx.automation) {
          const d = projectDetail(e.id, l, q, previous);
          if (d) parts.push(d);
        }
      }
      return "**" + e.name + "** · " + parts.join(" ");
    });
    if (report && entities.some((e) => e.leadRecords)) {
      if (entities.length === 1) {
        paragraphs[0] +=
          entities[0].id === "devox"
            ? t(
                " No representan litros vendidos.",
                " These volumes do not represent liters sold.",
              )
            : t(
                " La intención de inversión no equivale a facturación.",
                " Intended investment is distinct from revenue.",
              );
      }
      const both = entities.filter((e) => e.leadRecords);
      const prefix =
        both.length === entities.length
          ? ""
          : both.map((e) => e.name).join(t(" y ", " and ")) + " · ";
      paragraphs.push(prefix + kb.organic_sales.meaning[l]);
    }
    const actions = entities
      .filter((e) => e.card)
      .slice(0, 3)
      .map((e) => "project:" + e.id);
    if (report && entities.some((e) => e.facts.length)) actions.push("results");
    else if (technology) actions.push("skills");
    else if (!actions.length) actions.push("experience");
    // Published measurements are deterministic. For open-ended syntheses pin
    // each named project ahead of keyword matches, including in follow-ups.
    const remote =
      !report &&
      !simpleName &&
      (!technology || detail || ctx.advice) &&
      entities.length <= 4;
    return result(
      paragraphs.join("\n\n"),
      actions,
      report ? "chat" : "explore",
      remote,
    );
  }
  if (ctx.position !== undefined && /proyecto|project/.test(q))
    return result(
      t(
        "¿A qué lista de proyectos te refieres? Puedes indicarme el nombre.",
        "Which list of projects do you mean? You can also give me the name.",
      ),
      ["projects"],
    );
  if (ctx.aboutTool && !ctx.tech.length)
    return result(
      t("¿Qué tecnología tienes en mente?", "Which technology do you mean?"),
      ["skills"],
    );
  const request =
    /\b(necesito|quiero (una?|contratar)|i need|i want|looking for|interesado|contratar|hire)\b/;
  const service =
    /tienda|commerce|shopify|store|web|app\b|automat|seo|catalog|crm|chatbot|landing|sistema|auditor|integrac|consult|sem\b/;
  const activeQuote = previous.at(-1);
  const intake = kb.commercial_assistant.intake_questions;
  const answering =
    activeQuote &&
    intake.some((i) =>
      [i.en, i.es].some((v) => activeQuote.answer.includes(v)),
    ) &&
    !/[?¿]/.test(message) &&
    !ctx.advice &&
    /^(ya |tengo |mi objetivo|queremos |busco |desde |para |vender|captar|no tengo|no tenemos|en \d|\d+|i have|my goal|from scratch|we have|to sell|to get|in \d)/.test(
      q,
    );
  const commercial =
    price ||
    answering ||
    (!ctx.advice &&
      request.test(q) &&
      service.test(q) &&
      !/(saber|conocer|entender|explorar|know|learn|understand|explore)/.test(
        q,
      ));
  if (commercial) {
    const start = previous.findLastIndex(
      (x) =>
        request.test(norm(x.question)) ||
        /cotiz|presupuesto|quote|budget|cuesta|precio/.test(norm(x.question)),
    );
    const prior = answering && start >= 0 ? previous.slice(start) : [];
    const details = norm([...prior.map((x) => x.question), message].join(" "));
    const fields = [
      service,
      /objetivo|goal|para |to (sell|get|increase|attract|generate)|captar|vender|sales|ventas|leads|visibilidad/,
      /ya |actual|tengo|desde cero|from scratch|already|have |existing|no tenemos/,
      /presupuesto|budget|mxn|usd|meses|months|semanas|weeks|plazo|deadline|prefiero no|rather not/,
    ];
    const missing = fields.findIndex(
      (re, i) =>
        !re.test(details) &&
        !prior.some((x) => x.answer.includes(intake[i][l])),
    );
    const intro = price
      ? t(
          "Alexis cotiza según el alcance. No hay una tarifa fija publicada.",
          "Alexis quotes each project based on scope. There’s no published flat rate.",
        )
      : /tienda|shopify|store|commerce/.test(details)
        ? t(
            "Para una tienda, empezaría por definir el catálogo, los pagos y los envíos.",
            "For a store, I’d start by mapping out the catalog, payments and shipping.",
          )
        : t(
            "Podríamos empezar por identificar qué parte del proceso requiere más trabajo manual.",
            "I’d start by identifying the most time-consuming manual step.",
          );
    return result(
      intro +
        " " +
        (missing < 0
          ? t(
              "Puedes revisar y compartir un resumen si quieres.",
              "You can review and share a brief if you’d like.",
            )
          : intake[missing][l]),
      ["draft", "whatsapp"],
      "contact",
      !price && !answering,
    );
  }
  if (
    /\bchatbots?\b/.test(q) &&
    !/\b(automat\w*|workflow\w*|lista|list|ia|ai|compar\w*)\b/.test(q) &&
    !ctx.advice
  )
    return result(
      kb.examples[1].answer[l],
      ["experience", "skills"],
      "chat",
      /como |how |arquitectura|architecture/.test(q),
    );
  const categoryRequest =
    /\b(automat\w*|flujos?|workflows?|chatbots?)\b/.test(q) ||
    (ctx.follow && ctx.automation);
  if (categoryRequest && !ctx.selection) {
    const group = workflows(q, l);
    if (group)
      return result(
        group.text,
        ["skills", "experience"],
        "explore",
        !group.all &&
          /como |how |implement|compar|arquitectura|architecture/.test(q),
        group.lines,
      );
  }
  if (ctx.selection) return result(ctx.selection, ["skills"], "explore", true);
  if (
    /\bcrm\b/.test(q) &&
    !ctx.advice &&
    !/automatizaciones|automations|lista|list/.test(q) &&
    ctx.tech.every((tool) => tool === "WhatsApp")
  ) {
    return result(
      kb.examples[3].answer[l],
      ["skills", "experience"],
      "explore",
      /como|how|implement|arquitectura|architecture|integr/.test(q),
    );
  }
  if (
    !ctx.tech.length &&
    !ctx.automation &&
    !faq &&
    /(?:experiencia con|experience (?:using|with)) /.test(q) &&
    !/tienda|store|liderazgo|equipo|teams?|seo|desarrollo|clientes|industr|web|inteligencia artificial|artificial intelligence|\b(?:ia|ai|geo|aeo)\b/.test(
      q,
    )
  )
    return result(
      t(
        "No tengo experiencia documentada de Alexis con esa herramienta. Puedes comprobar sus habilidades o consultarle directamente.",
        "I don’t have documented experience for Alexis with that tool. You can review his skills or ask him directly.",
      ),
      ["skills", "contact"],
    );
  if (
    ctx.tech.length &&
    !faq &&
    !/automatizaciones|automations/.test(q) &&
    !/^(whatsapp|whats app)$/.test(q)
  ) {
    const detail = ctx.tech.map((tool) => {
      const matches = ctx.related.filter((p) =>
        p.es.technologies.includes(tool),
      );
      return (
        "**" +
        tool +
        "** · " +
        (matches.length
          ? t("Casos documentados", "Documented projects") +
            " — " +
            matches.map((p) => p.name).join(", ") +
            "."
          : tool === "Node.js" || tool === "OpenAI API"
            ? t(
                "Alexis desarrolló un chatbot de soporte en DNA Evoluciona con Node.js y la API de OpenAI.",
                "Alexis built a support chatbot at DNA Evoluciona with Node.js and the OpenAI API.",
              )
            : t(
                "Figura entre las herramientas documentadas de Alexis.",
                "Listed among the tools Alexis uses.",
              ))
      );
    });
    return result(
      detail.join("\n\n"),
      ["skills", ...ctx.related.slice(0, 1).map((p) => "project:" + p.id)],
      "explore",
      ctx.advice ||
        /arquitectura|architecture|implement|como |how |compar|integr/.test(q),
    );
  }
  if (/\b(resultados|results|metricas|metrics|logros|achievements)\b/.test(q))
    return result(
      kb.metrics
        .slice(0, 3)
        .map((m) => m.label[l] + " > " + m.minimum_exclusive)
        .join("\n"),
      ["results", "project:general-paint", "project:devox"],
      "chat",
      q.includes(" "),
    );
  if (
    ctx.automation &&
    !faq &&
    !ctx.advice &&
    !/^(automatizaciones|automation|automations)$/.test(q)
  ) {
    const names = kb.automation_experience.filter(
      (a) =>
        a.status === "confirmed_by_alexis" &&
        [1, 4, 7, 13, 17, 20].includes(a.id),
    );
    return result(
      t(
        "Alexis ha realizado más de 40 automatizaciones. Entre ellas se encuentran",
        "Alexis has built over 40 automations. Examples include",
      ) +
        "\n\n" +
        names.map((a) => "- " + a.name[l]).join("\n"),
      ["skills", "project:devox"],
      "explore",
      /implement|arquitectura|architecture|how |como /.test(q),
    );
  }
  if (faq)
    return result(
      faq.answer[l],
      [
        (
          {
            proyectos: "projects",
            experiencia: "experience",
            contacto: "contact",
            stack: "skills",
            cv: "cv",
          } as Record<string, string>
        )[faq.action],
      ],
      "chat",
    );
  if (/^(automatizaciones|automation|automations)$/.test(q))
    return result(kb.examples[23].answer[l], ["skills", "projects"]);
  if (/^(ia|ai|inteligencia artificial|artificial intelligence)$/.test(q))
    return result(
      kb.ai_experience.description[l] + " " + kb.ai_experience.tools.join(", "),
      ["experience"],
    );
  const simple =
    /^(experiencia profesional|work experience|experiencia|experience|proyectos|projects|technical skills|habilidades tecnicas|services|servicios|stack|quien es alexis|who is alexis)$/.test(
      q,
    );
  const local = answer(message, l, undefined);
  if (/\b(education|educacion|formacion|estudio|studies|degree)\b/.test(q))
    return result(kb.profile.education[l], ["experience", "cv"]);
  if (
    /\b(disponib\w*|available|availability|trabajo remoto|remote work|oportunidades|opportunities)\b/.test(
      q,
    )
  )
    return result(
      kb.examples[4].answer[l] + " " + kb.examples[8].answer[l],
      ["cv", "contact"],
      "contact",
    );
  if (/\b(ia|ai|inteligencia artificial|artificial intelligence)\b/.test(q))
    return result(
      kb.ai_experience.description[l] + " " + kb.ai_experience.tools.join(", "),
      ["experience"],
      "chat",
      true,
    );
  if (/\b(servicios|services)\b/.test(q) && simple)
    return result(local.text, ["projects", "whatsapp", "draft"], "contact");
  if (/\b(metodologia|methodology|proceso de trabajo|work process)\b/.test(q))
    return result(
      kb.examples[16].answer[l],
      ["experience", "contact"],
      "chat",
      true,
    );
  if (/\b(liderazgo|liderado|equipo|leadership|team)\b/.test(q))
    return result(
      answer("experience", l, undefined).text,
      ["experience", "cv"],
      "chat",
      true,
    );
  if (
    ctx.follow &&
    previous.length &&
    /\b(eso|esa|ese|that|it|those|esas)\b/.test(q)
  )
    return result(
      t(
        "Para aterrizarlo en tu empresa, elegiría un objetivo medible y revisaría qué parte del proceso se puede mejorar.",
        "For your business, I’d pick one measurable goal and identify which step could be improved.",
      ),
      ["projects", "skills"],
      "reply",
      true,
    );
  if (
    !simple &&
    !/\b(alexis|nexo|keeg|dna|web|seo|geo|aeo|sem|tienda\w*|store\w*|crm|integr\w*|app\w*|shopify|wordpress|react|next|astro|javascript|tecnolog\w*|tech\w*|stack|skill\w*|habilidad\w*|tools|herramientas|proyect\w*|project\w*|client\w*|industr\w*|sectores|result\w*|portfolio|portafolio|automat\w*|ia|ai|chatbot\w*|experience|experiencia|empleo|job\w*|trabaj\w*|career|lider\w*|leadership|equipo\w*|team\w*|remote|remoto|formacion|estudios|education|ingles|english|servic\w*|method\w*|metod\w*|disponib\w*|opportunit\w*|freelance|growth|marketing|certific\w*|agenc\w*|consult\w*|diferencia\w*|whatsapp)\b/.test(
      q,
    ) &&
    !(
      previous.length &&
      /^(y |and |mas |more |how |como |cuentame|tell me)/.test(q)
    )
  )
    return decline();
  if (ctx.visitor === "technical")
    return result(local.text, ["skills", "projects"], "explore", true);
  if (ctx.visitor === "recruiter")
    return result(
      local.text,
      ["experience", "cv", "linkedin"],
      "resume",
      !simple,
    );
  return result(local.text, local.actions, local.gesture, !simple);
}
