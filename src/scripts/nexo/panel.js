import { formatReply } from "./format.js";
import { chat } from "./client.js";
import { voiceSession } from "./voice.js";

export function mountPanel(root, on, layout, react, signal) {
  const panel = root.querySelector("#nexo");
  const get = (s) => panel.querySelector(s);
  const content = get(".nexo-content"),
    confirm = get(".nexo-confirm");
  const tabs = [...panel.querySelectorAll("[role=tab]")],
    panes = [get("#nexo-thread"), get("#nexo-call")];
  const log = get(".nexo-scroll"),
    typing = get(".nexo-dots"),
    options = get(".nexo-options");
  const input = get("textarea"),
    send = get("[type=submit]"),
    mute = get("[data-mute]"),
    end = get("[data-end]");
  const launchers = [...root.querySelectorAll("[data-action]")];
  const lang = panel.dataset.lang;
  const stop = get("[data-stop]");
  const projects = new Map(
    JSON.parse(document.querySelector("[data-project-data]").textContent).map(
      (p) => [p.id, p.title],
    ),
  );
  let history = [],
    locale = lang,
    request,
    restarting = false;
  const links = JSON.parse(panel.dataset.links);
  let current = "chat",
    userMessages = 0,
    pending = false,
    processing,
    lastFocus,
    scrollTop = 0;
  const open = () => !!root.dataset.panel;
  const focus = (el) => el.focus({ preventScroll: true });
  const inChat = () => open() && current === "chat";
  const voice = voiceSession(
    lang,
    (state, text, language = lang) => {
      panel.dataset.voice = state;
      get(".nexo-caption").scrollTop = 0;
      for (const el of panel.querySelectorAll("[data-state-label]"))
        el.hidden = el.dataset.stateLabel !== state;
      get(".nexo-caption p").textContent = text;
      get(".nexo-caption p").lang = language;
      const replay = ["ready", "ended", "error"].includes(state);
      const interrupt = [
        "thinking",
        "recognizing",
        "preparing",
        "responding",
        "starting",
        "next",
      ].includes(state);
      mute
        .querySelectorAll("b")
        .forEach(
          (el, i) =>
            (el.hidden =
              i !== (interrupt ? 3 : replay ? 2 : state === "muted" ? 1 : 0)),
        );
      if (state === "ended" && document.activeElement === end) focus(mute);
      end.disabled = replay;
      react(
        {
          listening: "mic",
          recognizing: "thinking",
          preparing: "thinking",
          thinking: "thinking",
          responding: "speaking",
          ended: "goodbye",
        }[state] ?? "idle",
      );
    },
    ask,
    () => pending,
  );
  function suspend() {
    if (current === "voice" && open()) voice.pause();
  }
  on(document, "visibilitychange", () => {
    if (document.hidden) suspend();
  });
  on(window, "pagehide", suspend);
  on(mute, "click", voice.toggle);
  on(end, "click", voice.end);

  function fit() {
    const vp = window.visualViewport;
    if (!open() || !vp) return;
    panel.style.setProperty("--vh", vp.height + "px");
    panel.style.setProperty(
      "--offset",
      Math.max(0, innerHeight - vp.height - vp.offsetTop) + "px",
    );
    layout();
  }
  if (window.visualViewport) {
    on(visualViewport, "resize", fit);
    on(visualViewport, "scroll", fit);
  }
  // A virtual keyboard changes the available history height without changing
  // the layout viewport. Keep the latest reply visible unless reading back.
  let atEnd = true;
  on(log, "scroll", () => {
    if (inChat())
      atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 32;
  });
  const observer = new ResizeObserver(() => {
    if (inChat() && userMessages && atEnd) log.scrollTop = log.scrollHeight;
    layout();
  });
  observer.observe(log);
  for (const el of panel.querySelectorAll("[data-slot]")) observer.observe(el);
  observer.observe(panel);
  function size() {
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
    send.hidden = pending;
    stop.hidden = !pending;
    send.disabled = pending || !input.value.trim();
  }
  function select(mode, viaTab = false) {
    if (open() && current === mode) return;
    if (inChat()) scrollTop = log.scrollTop;
    current = mode;
    root.dataset.panel = mode;
    panel.inert = false;
    for (const btn of launchers) btn.setAttribute("aria-expanded", "true");
    const active = mode === "chat" ? 0 : 1;
    tabs.forEach((el, i) => {
      el.tabIndex = i === active ? 0 : -1;
      el.setAttribute("aria-selected", String(i === active));
      panes[i].hidden = i !== active;
    });
    fit();
    if (mode === "voice") voice.play();
    else {
      voice.pause();
      size();
      log.scrollTop = Math.min(scrollTop, log.scrollHeight);
      react(pending ? "thinking" : "chat");
    }
    focus(
      !viaTab && mode === "chat" && !matchMedia("(pointer:coarse)").matches
        ? input
        : tabs[active],
    );
  }
  function dismiss(clear = false) {
    if (inChat()) scrollTop = log.scrollTop;
    voice.pause();
    if (clear) {
      atEnd = true;
      clearTimeout(processing);
      request?.abort();
      request = null;
      history = [];
      locale = lang;
      userMessages = scrollTop = 0;
      pending = false;
      input.value = "";
      typing.hidden = true;
      log.querySelectorAll("[data-from]").forEach((el) => el.remove());
      options.hidden = false;
      for (const button of options.children) button.hidden = false;
    }
    confirm.hidden = true;
    content.inert = false;
    panel.inert = true;
    delete root.dataset.confirming;
    delete root.dataset.panel;
    for (const btn of launchers) btn.setAttribute("aria-expanded", "false");
    react(clear ? "goodbye" : "idle");
    layout();
  }
  function close(restart = false) {
    suspend();
    restarting = restart;
    if (restart && !userMessages) {
      input.value = "";
      size();
      select("chat");
      focus(input);
      return;
    }
    if (!userMessages) return dismiss(true);
    get("#nexo-question").textContent = restart
      ? lang === "es"
        ? "¿Iniciar otra conversación?"
        : "Start a new chat?"
      : lang === "es"
        ? "¿Cerrar la conversación?"
        : "Close this conversation?";
    get("[data-clear]").textContent = restart
      ? lang === "es"
        ? "Borrar e iniciar"
        : "Clear and start"
      : lang === "es"
        ? "Cerrar y borrar"
        : "Close and delete";
    lastFocus = document.activeElement;
    content.inert = true;
    root.dataset.confirming = "";
    confirm.hidden = false;
    focus(get("[data-keep]"));
  }
  function cancel() {
    delete root.dataset.confirming;
    confirm.hidden = true;
    content.inert = false;
    focus(panel.contains(lastFocus) ? lastFocus : get("[data-close]"));
  }
  on(get("[data-minimize]"), "click", () => dismiss());
  on(get("[data-close]"), "click", () => close());
  on(get("[data-new]"), "click", () => close(true));
  on(stop, "click", () => {
    request?.abort();
    focus(input);
  });
  on(get("[data-keep]"), "click", cancel);
  on(get("[data-clear]"), "click", () => {
    dismiss(true);
    if (restarting) select("chat");
  });
  for (const btn of launchers)
    on(btn, "click", () => {
      const action = btn.dataset.action;
      select(action === "chat" ? "chat" : "voice");
      root.dispatchEvent(
        new CustomEvent("assistant:" + action, { bubbles: true }),
      );
    });
  tabs.forEach((el, i) => {
    on(el, "click", () => select(i ? "voice" : "chat", true));
    on(el, "keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - i;
      if (i !== next) select(next ? "voice" : "chat", true);
    });
  });
  on(document, "keydown", (e) => {
    if (!open() || root.inert) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (confirm.hidden) dismiss();
      else cancel();
    }
    if (
      e.key === "Tab" &&
      (!confirm.hidden || matchMedia("(max-width:640px)").matches)
    ) {
      const items = [
        ...panel.querySelectorAll("button,textarea,a,[tabindex]"),
      ].filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.disabled &&
          !el.closest("[inert]") &&
          el.getClientRects().length,
      );
      const first = items[0],
        last = items.at(-1);
      if (
        document.activeElement === (e.shiftKey ? first : last) ||
        !panel.contains(document.activeElement)
      ) {
        e.preventDefault();
        focus(e.shiftKey ? last : first);
      }
    }
  });
  function append(from, text) {
    const bubble = document.createElement("div");
    bubble.className = "nexo-bubble";
    bubble.dataset.from = from;
    bubble.dir = "auto";
    bubble.textContent = text;
    typing.before(bubble);
    return bubble;
  }
  function decorate(bubble, result) {
    const es = result.lang === "es";
    bubble.lang = result.lang;
    const label = document.createElement("small");
    label.className = "nexo-source";
    label.textContent =
      result.source === "deepseek"
        ? "DeepSeek"
        : result.unavailable
          ? es
            ? "Local · IA no disponible"
            : "Local · AI unavailable"
          : "Local";
    bubble.append(label);
    for (const id of result.actions) {
      if (id.startsWith("project:") || id === "draft") {
        const button = document.createElement("button");
        button.type = "button";
        if (id === "draft") {
          button.textContent = es ? "Preparar mensaje" : "Prepare message";
          button.onclick = () => {
            const draft = document.createElement("textarea");
            draft.setAttribute(
              "aria-label",
              es ? "Revisa y edita tu mensaje" : "Review and edit your message",
            );
            const details = history
              .filter((h) => h.commercial)
              .map((h) => "• " + h.question);
            if (details.length)
              details.unshift(es ? "Resumen de mi solicitud" : "Project brief");
            draft.value = [
              es
                ? "Hola, Alexis. Me gustaría conversar sobre mi proyecto."
                : "Hi Alexis, I’d like to discuss my project.",
              ...details,
            ]
              .join("\n")
              .slice(0, 1600);
            draft.maxLength = 1600;
            const launch = document.createElement("button");
            launch.type = "button";
            launch.textContent = es ? "Abrir en WhatsApp" : "Open in WhatsApp";
            launch.onclick = () => {
              const url = new URL(links.whatsapp[0]);
              url.searchParams.set("text", draft.value);
              window.open(url.href, "_blank", "noopener,noreferrer");
            };
            button.replaceWith(draft, launch);
            focus(draft);
            log.scrollTop +=
              launch.getBoundingClientRect().bottom -
              log.getBoundingClientRect().bottom;
          };
        } else {
          const slug = id.slice(8);
          button.textContent =
            (es ? "Ver caso · " : "View case · ") + projects.get(slug);
          button.onclick = () => {
            const card = [
              ...document.querySelectorAll("[data-open-case]"),
            ].find((el) => el.dataset.openCase === slug);
            if (card) {
              dismiss();
              card.click();
            }
          };
        }
        bubble.append(button);
        continue;
      }
      const target = links[id === "cv" ? result.lang + "CV" : id];
      const [href] = target;
      if (!href) continue;
      const link = document.createElement("a");
      link.href = href;
      link.textContent = target[es ? 1 : 2];
      if (!href.startsWith("#")) {
        link.target = "_blank";
        link.rel = "noopener";
      }
      bubble.append(link);
    }
  }
  async function ask(text, turn) {
    const message = text.trim().slice(0, input.maxLength);
    if (!message || pending) return;
    pending = true;
    userMessages++;
    atEnd = true;
    append("visitor", message);
    if (!turn) input.value = "";
    typing.hidden = false;
    options.hidden = true;
    size();
    if (!turn) {
      focus(input);
      react("typing");
    }
    log.scrollTop = log.scrollHeight;
    const controller = (request = new AbortController());
    if (turn)
      turn.signal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
    function think() {
      if (inChat()) react("thinking");
      processing = setTimeout(think, 2200);
    }
    if (!turn) processing = setTimeout(think, 220);
    let response;
    function display(text) {
      if (controller !== request || controller.signal.aborted) return;
      const follow = atEnd;
      if (!response) {
        clearTimeout(processing);
        typing.hidden = true;
        response = append("nexo", "");
        if (inChat()) react("reply");
      }
      formatReply(response, text);
      if (follow) log.scrollTop = log.scrollHeight;
    }
    const context = history
      .slice(-8)
      .map(({ question, answer }) => ({ question, answer }));
    const result = await chat(
      message,
      turn?.locale ?? locale,
      context,
      projects,
      controller.signal,
      display,
      turn,
    );
    if (request !== controller) return;
    request = null;
    clearTimeout(processing);
    const nearEnd = atEnd;
    typing.hidden = true;
    if (!response) response = append("nexo", "");
    formatReply(response, result.text);
    decorate(response, result);
    locale = result.lang;
    if (!result.error) {
      history.push({
        question: message,
        answer: result.text.slice(0, 900),
        commercial:
          result.actions.includes("draft") &&
          !/^(whats *app|contacto?|contact alexis|contactar a alexis)$|resumen|mensaje|message|summary/i.test(
            message,
          ),
      });
      history = history.slice(-8);
    }
    pending = false;
    size();
    const related = result.actions.includes("draft")
      ? ["projects", "contact"]
      : result.actions.includes("cv") || result.actions.includes("linkedin")
        ? ["experience", "projects"]
        : result.actions.includes("skills") ||
            result.actions.some((a) => a.startsWith("project:"))
          ? ["experience", "cv"]
          : ["skills", "cv"];
    for (const button of options.children)
      button.hidden = !related.includes(button.dataset.topic);
    options.hidden = false;
    if (inChat()) {
      if (nearEnd) log.scrollTop = log.scrollHeight;
      react(result.gesture);
    } else scrollTop = Infinity;
    return result;
  }
  on(options, "click", (e) => {
    const btn = e.target.closest("[data-topic]");
    if (!btn || pending) return;
    const topic = btn.dataset.topic;
    if (topic === "cv") {
      window.open(links[lang + "CV"][0], "_blank", "noopener,noreferrer");
      return;
    }
    // Services are described in the specialties section.
    const hash = links[topic === "services" ? "skills" : topic]?.[0];
    if (!hash?.startsWith("#")) return;
    const section = document.getElementById(hash.slice(1));
    if (!section) return;
    dismiss();
    if (!section.hasAttribute("tabindex")) section.tabIndex = -1;
    focus(section);
    if (location.hash !== hash) location.hash = hash;
    else section.scrollIntoView();
  });
  on(input, "input", () => {
    const near = log.scrollHeight - log.clientHeight - log.scrollTop < 40;
    size();
    if (near) log.scrollTop = log.scrollHeight;
    if (!pending && input.value.trim() && root.dataset.cue !== "typing")
      react("typing");
  });
  on(input, "keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask(input.value);
    }
  });
  on(get("form"), "submit", (e) => {
    e.preventDefault();
    ask(input.value);
  });
  on(log, "click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    if (a.hash && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      dismiss();
      const section = document.getElementById(a.hash.slice(1));
      if (section) {
        if (!section.hasAttribute("tabindex")) section.tabIndex = -1;
        focus(section);
      }
    }
  });
  signal.addEventListener(
    "abort",
    () => {
      clearTimeout(processing);
      request?.abort();
      request = null;
      history = [];
      locale = lang;
      voice.pause();
      observer.disconnect();
    },
    { once: true },
  );
  return {
    suspend,
    get mode() {
      return root.dataset.panel;
    },
    destination() {
      const r = get('[data-slot="' + current + '"]').getBoundingClientRect();
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        d: r.width,
        mix: current === "voice" ? 1 : 0,
        bank: 0,
      };
    },
    restoreFocus() {
      if (
        document.activeElement !== document.body &&
        !panel.contains(document.activeElement)
      )
        return;
      focus(launchers[current === "chat" ? 0 : 1]);
    },
  };
}
