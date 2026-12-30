import {
  kb,
  norm,
  cases,
  salesEvidence,
  type Turn,
  type Language,
} from "./knowledge.ts";

// Match longest names first at each position (Mesofrance Cursos ≠ Mesofrance).
function dictionary(items: [string, string[]][]) {
  const aliases = new Map<string, string>();
  for (const [id, names] of items)
    for (const name of names) {
      const key = norm(name);
      aliases.set(key, id);
      aliases.set(key.replaceAll(" ", ""), id);
    }
  const pattern = new RegExp(
    "\\b(" +
      [...aliases.keys()].sort((a, b) => b.length - a.length).join("|") +
      ")\\b",
    "g",
  );
  return (s: string) => [
    ...new Set(Array.from(s.matchAll(pattern), (m) => aliases.get(m[0])!)),
  ];
}
const aliases: Record<string, string[]> = {
  "piso-by-devam": ["piso devam", "devam"],
  "general-paint": ["general paints"],
  "german-labs": ["german lab"],
  "parfo-lab": ["parfo labs"],
  "grupo-dna": ["dna group"],
  "dna-cursos": ["dna courses"],
  "4-limits": ["four limits"],
  villabauza: ["villa bauza"],
  keeg: ["keeglab"],
};
const catalog = new Map(kb.projects.map((p) => [p.id, p]));
const projects = dictionary(
  [
    ...new Set([
      ...catalog.keys(),
      ...kb.public_case_metrics
        .filter((m) => m.authorized)
        .map((m) => m.project_id),
    ]),
  ].map((id) => [
    id,
    [id, catalog.get(id)?.name ?? id, ...(aliases[id] ?? [])],
  ]),
);
const variants: Record<string, string[]> = {
  "Next.js": ["next js"],
  WordPress: ["word press", "wp"],
  React: ["react js"],
  JavaScript: ["java script", "js"],
  "Google Apps Script": ["apps script", "google app script"],
  GA4: ["google analytics 4"],
  "Google Tag Manager": ["gtm"],
  "HubSpot CRM": ["hubspot", "hub spot"],
  WhatsApp: ["whats app"],
  GoHighLevel: ["high level", "ghl"],
  WooCommerce: ["woo commerce"],
  "OpenAI API": ["openai", "api de openai"],
  "Node.js": ["node js"],
  Kommo: ["kommo crm"],
};
const tools = dictionary(
  [
    ...new Set([
      ...Object.values(kb.profile.skills).flat(),
      ...kb.projects.flatMap((p) => p.es.technologies),
      ...kb.ai_experience.tools,
      ...Object.keys(variants),
    ]),
  ].map((name) => [name, [name, ...(variants[name] ?? [])]]),
);
const metrics =
  /\b(metrics?|metricas?|result\w*|cifras|registros|ventas|leads?|sales|litros|inversion|liters|revenue|histor\w*|organ\w*|cv|impact\w*|prospectos|ingresos|logros|achievements)\b/;
const workflow =
  /\b(automat\w*|workflows?|flujos?|integraci\w*|crm|chatbots?)\b/;
const guidance =
  /\b(recom\w*|asesoria|aconsej\w*|sugier\w*|suggest\w*|advice|advise|conviene|elegir\w*|priori[tz]\w*|should|ayudaria|ayudarian|beneficiaria|benefit|help my|would that help|best for|mas utiles|most useful|automatizarias?|would you automate)\b/;
const profile = (q: string) => {
  if (
    /\b(growth engineer\w*|go to market|gtm engineer\w*|full ?stack|recruit\w*|reclut\w*|talento|talent|vacante|vacancy|entrevista|interview|hiring|candidate|candidato|puesto|contratarlo|job opening|equipo de seleccion)\b/.test(
      q,
    )
  )
    return "recruiter";
  if (
    /\b(mi empresa|mi negocio|nuestra empresa|our company|my business|my company|para una empresa|for a company|for an industrial|necesito|i need|cotiza\w*|presupuesto|quote|budget|contratar|hire)\b/.test(
      q,
    )
  )
    return "client";
  if (
    /\b(arquitectura|architecture|tecnic\w*|technical|implement\w*|api|stack|programador|ingeniero|developer|desarrollador|framework|integrar)\b/.test(
      q,
    )
  )
    return "technical";
  return "general";
};
export function context(q: string, history: Turn[], l: Language) {
  const recent = history
    .slice(-8)
    .reverse()
    .map((h) => ({ q: norm(h.question), a: norm(h.answer) }));
  const last = recent[0]?.q ?? "";
  const ordinal = q.match(
    /\b(primer[oa]?|first|segund[oa]|second|tercer[oa]?|third)\b/,
  );
  const position = ordinal
    ? /^(primer|first)/.test(ordinal[1])
      ? 0
      : /^(segund|second)/.test(ordinal[1])
        ? 1
        : 2
    : undefined;
  const follow =
    /^(y |and |what about|how about|que hay de|cuentame mas|tell me more|mas |more |que tecnologia|what tech|sus |its |como lo|dame ejemplos|give me examples)|\b(eso|esa|esas|ese|esos|aquell\w+|anterior\w*|that|those|these|them|it|dich[ao]s?)\b/.test(
      q,
    ) || !!ordinal;
  const aboutTool =
    /\b(esa tecnologia|esa herramienta|ese lenguaje|that tool|that technology|that framework)\b/.test(
      q,
    );
  const advice = guidance.test(q);
  const aboutAutomation = /\b(automat\w*|workflows?|flujos?)\b/.test(q);
  const automation =
    workflow.test(q) ||
    ((follow || advice) && workflow.test(last + " " + (recent[0]?.a ?? "")));
  let ids = projects(q);
  const explicit = ids.length > 0;
  const pastProjects = recent.map((x) => projects(x.a + " " + x.q));
  if (
    !explicit &&
    follow &&
    !aboutTool &&
    !aboutAutomation &&
    (!automation ||
      ordinal ||
      /proyecto|project|tecnolog|tech|result|metrica/.test(q))
  ) {
    const prior = pastProjects.find((p) => p.length > (position ?? 0)) ?? [];
    ids = position === undefined ? prior : prior.slice(position, position + 1);
  }
  let tech = tools(q);
  if (!tech.length && aboutTool) {
    const prior =
      recent.map((x) => tools(x.q + " " + x.a)).find((a) => a.length) ?? [];
    tech = prior.slice(position ?? 0, (position ?? 0) + 1);
  }
  const role = profile(q);
  const visitor =
    role !== "general"
      ? role
      : follow || advice
        ? (recent.map((x) => profile(x.q)).find((r) => r !== "general") ?? role)
        : role;
  const results =
    metrics.test(q) ||
    (/^(y |and |what about|how about|que hay de)/.test(q) &&
      metrics.test(last) &&
      !tech.length &&
      !/tecnolog|stack|tech|automat/.test(q));
  const historical =
    /histor|\bcv\b|leads organicos|organic leads/.test(q) &&
    !/venta|sales|conver/.test(q);
  const entities = ids.map((id) => {
    const card = catalog.get(id);
    const name =
      card?.name ??
      (id === "villabauza"
        ? "Villabauza"
        : id.replaceAll("-", " ").replace(/\b\w/g, (c) => c.toUpperCase()));
    const all = cases(id);
    const preferred = all.filter(
      (x) => x.type === (historical ? "historical_cv" : "lead_records"),
    );
    const facts = (preferred.length ? preferred : all).map(
      (x) => (x.type === "historical_cv" ? "CV · " : "") + x.meaning[l],
    );
    return {
      id,
      name,
      card: card?.[l],
      facts,
      leadRecords: preferred.some((m) => m.type === "lead_records"),
    };
  });
  const related = kb.projects.filter((p) =>
    p.es.technologies.some((t) => tech.includes(t)),
  );
  const facts = entities.map((e) =>
    [e.name, ...e.facts, e.card?.summary, e.card?.technologies.join(", ")]
      .filter(Boolean)
      .join(" · "),
  );
  if (entities.some((e) => e.leadRecords)) facts.push(salesEvidence(l));
  const mentioned = recent[0]?.a ?? "";
  const listed = kb.automation_experience
    .filter((x) => x.status === "confirmed_by_alexis")
    .map((x) => ({
      entry: x,
      at: Math.max(
        mentioned.indexOf(norm(x.name.es)),
        mentioned.indexOf(norm(x.name.en)),
      ),
    }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at);
  const selection =
    position !== undefined && automation && !ids.length
      ? listed[position]?.entry.name[l]
      : undefined;
  if (selection) facts.unshift(selection);
  if (automation) {
    if (/crm|whats ?app/.test(q)) facts.push(kb.examples[3].answer[l]);
    const entries = kb.automation_experience.filter(
      (x) => x.status === "confirmed_by_alexis",
    );
    const industrial = /industr|fichas tecnicas|data sheets/.test(
      q + " " + last,
    );
    const ids = industrial ? [8, 1, 3, 4] : [1, 2, 4, 5, 7];
    facts.push(
      ...entries.filter((x) => ids.includes(x.id)).map((a) => a.name[l]),
    );
    if (industrial && !entities.length)
      facts.unshift("Devox · " + catalog.get("devox")![l].description[1]);
  }
  if (tech.length)
    for (const tool of tech) {
      const matches = related
        .filter((p) => p.es.technologies.includes(tool))
        .map((p) => p.name);
      if (matches.length) facts.push(tool + " · " + matches.join(", "));
    }
  const query = [
    q,
    ...ids,
    ...tech,
    automation ? "automation" : "",
    follow || advice ? last : "",
  ].join(" ");
  return {
    visitor,
    selection,
    follow,
    position,
    explicit,
    entities,
    tech,
    related,
    results,
    automation,
    advice,
    aboutTool,
    query,
    facts,
  };
}
