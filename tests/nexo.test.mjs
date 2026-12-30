import test from "node:test";
import assert from "node:assert/strict";
import { answer } from "../src/scripts/nexo/demo.js";
const samples = [
  ["¿Quién es Alexis?", "Who is Alexis?", "Web & Growth"],
  ["Experiencia profesional", "Work experience", "Keeglab"],
  ["¿Qué proyectos ha desarrollado?", "Portfolio projects", "Eurolab"],
  ["Desarrollo web", "Web development", "Shopify"],
  ["SEO técnico y GEO", "SEO and AEO", "Parfo Lab"],
  ["Automatizaciones", "Workflow automation", "n8n"],
  ["Inteligencia artificial", "AI", "OpenAI"],
  ["Habilidades técnicas", "Technical skills", "GA4"],
  ["Servicios", "Services", "projects"],
  ["Currículum", "Resume", "cv"],
  ["Quiero contactar a Alexis", "Contact Alexis", "whatsapp"],
  ["Gracias", "Bye", "goodbye"],
  ["El tiempo de mañana", "Tomorrow’s weather", "Alexis"],
];
for (const [index, lang] of ["es", "en"].entries())
  test("Respuestas locales y acciones en " + lang, () => {
    for (const sample of samples) {
      const result = answer(sample[index], lang);
      assert.ok(
        [result.text, result.gesture, ...result.actions]
          .join(" ")
          .includes(sample[2]),
        sample[index],
      );
    }
  });
