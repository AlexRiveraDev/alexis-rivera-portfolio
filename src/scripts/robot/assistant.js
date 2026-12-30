import { RobotController } from "./controller.js";
import { clamp, ease } from "./motion.js";
import { reactions } from "./reactions.js";
import { flight, measure } from "./travel.js";

import { mountPanel } from "../nexo/panel.js";
import { rotation } from "./rotation.js";
const welcomeKey = "alexis-robot-welcomed";

export function mountAssistant(anchor) {
  const root = anchor.querySelector("[data-companion]");
  if (!root) return;
  const abort = new AbortController();
  const { signal } = abort;
  const on = (target, type, listener, options = {}) =>
    target.addEventListener(type, listener, { ...options, signal });
  // Explicit local preview for virtual desktops without a graphics driver.
  // Normal visits, including production, always fall back to the WebP.
  const cpu =
    ["127.0.0.1", "localhost"].includes(location.hostname) &&
    new URLSearchParams(location.search).get("modo") === "cpu";
  const rendererName = cpu ? "cpu" : "webgl";
  const compact = matchMedia("(max-width:640px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const body = root.querySelector("[data-robot]");
  const canvas = root.querySelector("canvas");
  const dock = root.querySelector(".robot-dock");
  const actions = dock.querySelector(".assistant-actions");
  const dialog = document.querySelector("[data-project-dialog]");
  const menu = document.querySelector("[data-mobile-menu]");
  const sections = [
    document.getElementById("proyectos"),
    document.getElementById("experiencia"),
  ];
  const robot = new RobotController({ reduced: reduced.matches });
  const cues = reactions(robot, root, () => {
    redraw = true;
    wake();
  });
  const spin = rotation(body, on, robot, cues, reduced, () => {
    redraw = true;
    wake();
  });
  let scene,
    primed = false,
    activated = false,
    failed = false,
    revealStart;
  let lastPointer = -Infinity;
  let handle = 0,
    last = 0,
    hidden = false,
    blocked = false,
    lastPaint = 0;
  let layout, position, trip, docked;
  let measureNeeded = true,
    scrolled = true,
    redraw = true,
    section = "";
  let deepLink = Boolean(
    document
      .getElementById(location.hash.slice(1))
      ?.closest("main > section:not(#inicio),footer"),
  );
  let tier = 1,
    frames = 0,
    sampleStart = 0;

  // Escape the Hero's clipping and reveal transforms. The empty anchor reserves
  // exactly the original layout box, including the oversized mobile artwork.
  document.body.append(root);
  root.dataset.mounted = "";
  function wake() {
    if (!handle && !blocked && !hidden && !document.hidden && !signal.aborted)
      handle = requestAnimationFrame(frame);
  }
  function observeLayout() {
    measureNeeded = scrolled = redraw = true;
    wake();
  }
  function observeScroll() {
    scrolled = true;
    wake();
  }
  let windowMode,
    slot,
    restoreFocus = false;
  const panel = mountPanel(
    root,
    on,
    observeLayout,
    (cue) => {
      if (spin.busy) spin.reset();
      robot.leave();
      cues.cancel();
      if (cue !== "idle") cues.play(cue);
    },
    signal,
  );
  function mode(value) {
    dock.inert = !["hero", "floating"].includes(value);
    if (root.dataset.mode === value) return;
    root.dataset.mode = value;

    if (!dock.inert || value === "hero") {
      if (restoreFocus) panel.restoreFocus();
      restoreFocus = false;
    }
    redraw = true;
  }
  function suggest() {
    if (
      panel.mode ||
      !docked ||
      trip ||
      (!activated && !failed) ||
      blocked ||
      spin.busy
    )
      return;
    const readingLine = innerHeight * 0.37;
    const visible = sections.find((el) => {
      const r = el.getBoundingClientRect();
      return r.top <= readingLine && r.bottom > readingLine;
    });
    const next = visible?.id ?? "";
    if (section === next) return;
    section = next;
    if (section === "proyectos") cues.play("projects");
    if (section === "experiencia") cues.play("experience");
  }
  function arrange(now) {
    const resize = measureNeeded;
    if (resize) {
      layout = measure(anchor, dock, compact.matches);
      measureNeeded = false;
    }
    const y = window.scrollY;
    const hero = { ...layout.hero, y: layout.hero.y - y };
    if (y > layout.start) deepLink = false;
    const target = deepLink || y > layout.start + (docked ? -28 : 0);
    const changed = windowMode !== panel.mode;
    if (changed) {
      windowMode = panel.mode;
      restoreFocus = !windowMode;
      body.inert = !!windowMode;
      root.toggleAttribute("data-restoring", !windowMode);
    }
    if (windowMode && (changed || resize)) slot = panel.destination();
    if (changed || target !== docked) {
      const initial = !position;
      docked = target;
      if (!target) section = "";
      robot.leave();
      if (!initial)
        spin.returnHome(reduced.matches ? 0 : layout.duration / 1000);
      if (
        !initial &&
        (changed || !windowMode) &&
        !reduced.matches &&
        (activated || failed)
      ) {
        const distance = Math.abs(Number(docked) - position.mix);
        const from = {
          ...position,
          y: clamp(
            position.y,
            position.d * 0.4,
            innerHeight - position.d * 0.3,
          ),
        };
        trip = {
          from,
          start: now,
          duration: changed ? 360 : layout.duration * Math.max(0.28, distance),
        };
        mode("travelling");
      }
    }
    // The dock belongs to the fixed viewport layer. Never measure content
    // behind it or change its anchor in response to a section or a control.
    const destination = windowMode ? slot : docked ? layout.corner : hero;
    if (reduced.matches || (trip && now - trip.start >= trip.duration))
      trip = null;
    const next = trip
      ? flight(trip.from, destination, (now - trip.start) / trip.duration)
      : destination;
    if (!trip) {
      root.removeAttribute("data-restoring");
      mode(windowMode || (docked ? "floating" : "hero"));
    }
    if (next === position) {
      scrolled = false;
      suggest();
      return;
    }
    const scale = next.d / layout.hero.d;
    body.style.transform =
      "translate3d(" +
      (next.x - next.d / 2) +
      "px," +
      (next.y - next.d / 2) +
      "px,0) scale(" +
      scale +
      ")";
    body.style.setProperty("--glow", String(next.mix));
    // Keep the dock's measuring box fixed. The same two controls follow
    // the model's center and eased progress, including mid-flight reversals.
    if (!windowMode && (!trip || !restoreFocus)) {
      const banner = 1 - next.mix;
      const small = compact.matches;
      const button = small ? 44 : 46;
      const spacing = small ? Math.min(144, innerWidth * 0.43) : 160;
      const gap = small ? 13 : 17;
      const x = next.x - layout.corner.x;
      const y =
        next.y -
        layout.corner.y +
        (next.d - layout.corner.d) / 2 +
        banner * ((small ? 90 : 108) - gap - button / 2);
      actions.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      actions.style.setProperty(
        "--size",
        button + banner * ((small ? 52 : 60) - button) + "px",
      );
      actions.style.setProperty(
        "--spread",
        (banner * (spacing - button - 10)) / 2 + "px",
      );
      actions.style.setProperty(
        "--caption",
        String(ease((banner - 0.46) / 0.54)),
      );
    }
    robot.setIntensity(1 - 0.24 * next.mix);
    position = next;
    scrolled = false;
    suggest();
  }
  function activate(now) {
    revealStart = now;
    root.dataset.renderer = rendererName;
    body.disabled = false;
    redraw = true;
    activated = true;
    if (!windowMode && !docked && !reduced.matches) {
      try {
        if (sessionStorage.getItem(welcomeKey) !== "true") {
          cues.play("welcome");
          sessionStorage.setItem(welcomeKey, "true");
        }
      } catch {
        if (!root.dataset.cue) cues.play("welcome");
      }
    }
    suggest();
  }
  function poster() {
    failed = true;
    root.dataset.renderer = "poster";
    body.disabled = true;
    spin.reset();
    cues.cancel();
    if (scene) scene.dispose();
    scene = null;
    root.dataset.ready = "";
  }
  async function load() {
    try {
      const context = cpu
        ? null
        : canvas.getContext("webgl2", {
            alpha: true,
            antialias: true,
            powerPreference: "low-power",
          });
      if (!context && !cpu) throw new Error("WebGL 2");
      const [{ createRobot }, response] = await Promise.all([
        import("./scene.js"),
        fetch("/robot/Alexis-Robot-Web-V2.1.glb", { signal }),
      ]);
      if (signal.aborted) return;
      scene = await createRobot(canvas, context, signal, response);
      if (failed) {
        scene.dispose();
        scene = null;
        return;
      }
      redraw = true;
    } catch {
      if (!signal.aborted) poster();
    } finally {
      last = 0;
      wake();
    }
  }
  function paint(now, pose) {
    // Hold a single buffer during flight. Resize at the endpoints instead of
    // allocating GPU storage for every intermediate diameter.
    const pixels =
      trip && canvas.width > 1 && (docked || windowMode)
        ? canvas.width
        : Math.round(
            Math.min(
              cpu ? 480 : 850,
              (trip ? layout.hero.d : position.d) *
                1.25 *
                Math.min(devicePixelRatio, docked ? 2 : 1.5),
            ) * tier,
          );
    scene.draw(pose, position, pixels, spin.angles);
    lastPaint = now;
    if (!trip && !reduced.matches) {
      if (!sampleStart) sampleStart = now;
      else frames++;
      if (now - sampleStart > 1300) {
        const fps = (1000 * frames) / (now - sampleStart);
        if (fps < 29) tier = Math.max(0.72, tier - 0.14);
        else if (fps > 53) tier = Math.min(1, tier + 0.07);
        frames = sampleStart = 0;
      }
    }
    redraw = false;
  }
  function frame(now) {
    handle = 0;
    const dt = last ? Math.min(0.5, (now - last) / 1000) : 0;
    last = now;
    if (measureNeeded || scrolled || trip) arrange(now);
    if (!scene && !failed) {
      last = 0;
      return;
    }
    const visible = position.y - position.d * 0.15 < innerHeight || trip;
    // First render with the actual materials, lighting and shader programs
    // while the canvas is invisible. A slow request never triggers a poster swap.
    if (scene && !primed) {
      try {
        paint(now, robot.pose);
      } catch {
        poster();
        return;
      }
      primed = true;
      last = sampleStart = frames = 0;
      wake();
      return;
    }
    if (!visible) {
      last = 0;
      return;
    }
    if (scene && !activated) {
      if (!reduced.matches && now < 900) {
        last = 0;
        wake();
        return;
      }
      activate(now);
    }
    if (revealStart !== undefined) {
      const progress = reduced.matches ? 1 : clamp((now - revealStart) / 820);
      const rise = ease((progress - 0.1) / 0.9);
      canvas.style.opacity = String(rise);
      canvas.style.transform =
        rise === 1 || docked || trip
          ? "none"
          : "translateY(" +
            24 * (1 - rise) +
            "px) scale(" +
            (0.95 + 0.05 * rise) +
            ")";
      body.style.setProperty(
        "--shadow",
        String(ease(progress * 4) * (1 - rise)),
      );
      if (progress === 1) revealStart = undefined;
    }
    if (revealStart === undefined && !root.hasAttribute("data-ready"))
      root.dataset.ready = "";
    spin.update(dt);
    if (now - lastPointer > 1600) robot.leave();
    const pose = cues.update(dt);
    if (root.dataset.state !== robot.label) root.dataset.state = robot.label;
    const interval =
      cpu || compact.matches || ((docked || windowMode) && !trip)
        ? 1000 / 30
        : 1000 / 60;
    if (
      scene &&
      (redraw || (!reduced.matches && now - lastPaint >= interval - 0.8))
    ) {
      try {
        paint(now, pose);
      } catch {
        poster();
        return;
      }
    }
    if (
      trip ||
      spin.active ||
      revealStart !== undefined ||
      (scene && activated && !reduced.matches) ||
      root.dataset.cue
    )
      wake();
  }
  function syncPause() {
    blocked = dialog.open || !menu.hidden;
    root.toggleAttribute("data-suspended", blocked);
    root.inert = blocked;
    if (blocked) panel.suspend();
    cancelAnimationFrame(handle);
    handle = 0;
    last = sampleStart = frames = 0;
    if (blocked || document.hidden || hidden) {
      spin.reset();
    }
    if (!document.hidden && !hidden && !blocked) observeLayout();
  }
  function direction(x, y) {
    const range = Math.max(position.d, innerWidth * 0.32);
    return {
      x: clamp((x - position.x) / range, -1, 1),
      y: clamp((position.y - y) / range, -1, 1),
    };
  }
  function projectOpen(event) {
    if (!position) return;
    const bounds = event.target.getBoundingClientRect();
    // The native dialog opens synchronously. Freeze the aimed pose while
    // covered so the user sees the attention gesture when the case closes.
    cues.play(
      "project",
      direction(
        bounds.left + bounds.width * 0.5,
        bounds.top + bounds.height * 0.5,
      ),
    );
  }
  function follow(event) {
    if (
      panel.mode ||
      !activated ||
      spin.busy ||
      root.dataset.cue === "welcome" ||
      revealStart !== undefined
    )
      return;
    if (
      !position ||
      blocked ||
      trip ||
      reduced.matches ||
      event.pointerType === "touch" ||
      event.buttons
    )
      return;
    const { x, y } = direction(event.clientX, event.clientY);
    lastPointer = performance.now();
    robot.point(x * 0.58, y * 0.58);
  }
  function context(event) {
    const link = event.target.closest("a");
    if (!link || dialog.open) return;
    if (panel.mode && link.closest("#nexo")) {
      if (!link.hash)
        cues.play(link.pathname.startsWith("/cv/") ? "resume" : "contact");
      return;
    }
    if (link.pathname.startsWith("/cv/")) cues.play("resume");
    else if (
      link.hostname === "wa.me" ||
      link.getAttribute("href") === "#contacto" ||
      link.closest("#contacto")
    )
      cues.play("contact");
  }

  // One lifetime per document, including back/forward cache restores.

  on(window, "scroll", observeScroll, { passive: true });
  on(anchor.closest(".hero__robot"), "animationend", observeLayout);
  on(window, "resize", observeLayout);
  on(window.visualViewport ?? window, "resize", observeLayout);
  on(window, "pointermove", follow, { passive: true });
  on(document, "pointerleave", () => robot.leave());
  on(window, "blur", () => {
    robot.leave();
    if (spin.busy) spin.returnHome();
  });
  on(document, "click", context, { capture: true });
  on(document, "portfolio:project-open", projectOpen);
  on(document, "visibilitychange", syncPause);
  on(reduced, "change", () => {
    spin.reset();
    cues.cancel();
    robot.setReducedMotion(reduced.matches);
    observeLayout();
  });
  on(canvas, "webglcontextlost", poster);
  const observer = new ResizeObserver(observeLayout);
  for (const el of [anchor, document.querySelector("[data-hero]"), ...sections])
    observer.observe(el);
  const modals = new MutationObserver(syncPause);
  for (const el of [menu, dialog])
    modals.observe(el, {
      attributes: true,
      attributeFilter: ["open", "hidden"],
    });
  on(window, "pagehide", (event) => {
    hidden = true;
    syncPause();
    if (!event.persisted) {
      observer.disconnect();
      modals.disconnect();

      abort.abort();
    }
  });
  on(window, "pageshow", () => {
    hidden = false;
    syncPause();
  });
  syncPause();
  load();
}
