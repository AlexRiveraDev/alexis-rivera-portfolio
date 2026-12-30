import { clamp, ease } from "./motion.js";

const rad = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const limit = 70 * rad;

// Input changes angles only. Travel and rendering share the host's single clock.
export function rotation(body, on, robot, cues, reduced, invalidate) {
  let pointer,
    drag = false,
    manual = false,
    ignoreClick = false;
  let yaw = 0,
    pitch = 0,
    vx = 0,
    vy = 0,
    elapsed = 0,
    home = null;
  function release() {
    const id = pointer?.id;
    pointer = null;
    if (id != null && body.hasPointerCapture(id))
      body.releasePointerCapture(id);
    if (drag) {
      drag = false;
      delete body.dataset.dragging;
      elapsed = 0;
      invalidate();
    }
  }
  function reset() {
    release();
    vx = vy = yaw = pitch = elapsed = 0;
    home = null;
    manual = false;
    delete body.dataset.rotation;
    robot.setCameraBusy(false);
    invalidate();
  }
  function returnHome(seconds = 1.25) {
    release();
    if (!manual) return;
    if (reduced.matches || !seconds) {
      reset();
      return;
    }
    home = { yaw: wrap(yaw), pitch, seconds };
    body.dataset.rotation = "return";
    elapsed = 0;
    invalidate();
  }
  on(body, "pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || pointer || body.disabled) return;
    ignoreClick = false;
    const diameter = body.getBoundingClientRect().width;
    pointer = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: e.timeStamp,
      sensitivity: Math.PI / Math.max(105, diameter * 0.94),
    };
    body.setPointerCapture(e.pointerId);
    if (manual) {
      home = null;
      vx = vy = 0;
    }
  });
  on(body, "pointermove", (e) => {
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y;
    if (!drag) {
      if (Math.hypot(dx, dy) < (e.pointerType === "touch" ? 8 : 5)) return;
      if (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) {
        ignoreClick = true;
        release();
        return;
      }
      drag = manual = ignoreClick = true;
      body.dataset.dragging = "";
      body.dataset.rotation = "drag";
      cues.cancel();
      robot.setCameraBusy(true);
    }
    const dt = Math.max(12, e.timeStamp - pointer.time) / 1000;
    const x = dx * pointer.sensitivity,
      y = dy * pointer.sensitivity;
    yaw = wrap(yaw + x);
    pitch = clamp(pitch + y, -limit, limit);
    vx = clamp(x / dt, -3, 3);
    vy = clamp(y / dt, -2, 2);
    Object.assign(pointer, { x: e.clientX, y: e.clientY, time: e.timeStamp });
    invalidate();
  });
  on(body, "pointerup", (e) => {
    if (pointer?.id !== e.pointerId) return;
    if (e.timeStamp - pointer.time > 85 || reduced.matches) vx = vy = 0;
    if (manual) {
      body.dataset.rotation = "hold";
      elapsed = 0;
    }
    release();
  });
  for (const type of ["pointercancel", "lostpointercapture"])
    on(body, type, (e) => {
      if (pointer?.id === e.pointerId) returnHome();
    });
  on(body, "click", (e) => {
    if (!e.detail || !ignoreClick) {
      if (manual) returnHome(0.45);
      cues.play("tap");
    }
    ignoreClick = false;
  });
  function update(dt) {
    if (!manual || pointer) return;
    elapsed += dt;
    if (home) {
      const remaining = 1 - ease(elapsed / home.seconds);
      yaw = home.yaw * remaining;
      pitch = home.pitch * remaining;
      if (!remaining) reset();
    } else {
      const decay = Math.exp(-dt / 0.115);
      yaw = wrap(yaw + vx * 0.115 * (1 - decay));
      pitch = clamp(pitch + vy * 0.115 * (1 - decay), -limit, limit);
      vx *= decay;
      vy *= decay;
      if (elapsed >= 3) returnHome();
    }
  }
  return {
    update,
    returnHome,
    reset,
    get busy() {
      return manual || !!pointer;
    },
    get active() {
      return manual;
    },
    get angles() {
      return {
        yaw,
        pitch,
        weight: manual ? (home ? 1 - ease(elapsed / home.seconds) : 1) : 0,
      };
    },
  };
}
