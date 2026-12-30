// The provider supplies no executable metadata. Both sides enforce this catalog.
export const gestures = [
  "reply",
  "chat",
  "explore",
  "contact",
  "resume",
  "goodbye",
];
const actions = [
  "projects",
  "experience",
  "skills",
  "results",
  "contact",
  "cv",
  "linkedin",
  "whatsapp",
  "draft",
];
export function validAction(id, projects) {
  return (
    typeof id === "string" &&
    (actions.includes(id) ||
      (id.startsWith("project:") && projects.has(id.slice(8))))
  );
}
