import { clamp, ease, lerp } from "./motion.js";

// All dimensions are in CSS pixels. Only the WebGL drawing buffer uses DPR.
export function measure(anchor, dock, mobile) {
  const bounds = anchor.getBoundingClientRect();
  const d = bounds.width * 0.8;
  const diameter = mobile
    ? clamp(Math.round(0.27 * d), 75, 90)
    : clamp(Math.round(0.27 * d), 110, 140);
  const root = dock.parentElement;
  root.style.setProperty("--hero-size", d + "px");
  root.style.setProperty("--diameter", diameter + "px");
  const space = dock.querySelector(".robot-space").getBoundingClientRect();
  const y = bounds.top + scrollY + bounds.height * 0.45;
  const start = y - Math.max(d * 0.47, Math.min(innerHeight * 0.23, d * 0.78));
  const hero = { x: bounds.left + bounds.width / 2, y, d, mix: 0, bank: 0 };
  const corner = {
    x: space.left + space.width / 2,
    y: space.top + space.height / 2,
    d: diameter,
    mix: 1,
    bank: 0,
  };
  return {
    hero,
    corner,
    start: Math.max(50, start),
    duration: mobile ? 600 : 800,
  };
}

// Reverse from the last displayed coordinates, even halfway through a flight.
export function flight(from, to, t) {
  const p = ease(t);
  const curve = Math.sin(Math.PI * p);
  const direction = Math.sign(to.mix - from.mix);
  const distance = Math.abs(to.mix - from.mix);
  return {
    x: lerp(from.x, to.x, p) + curve * distance * (to.x - from.x) * 0.15,
    y:
      lerp(from.y, to.y, p) -
      curve * distance * Math.min(52, innerHeight * 0.05),
    d: lerp(from.d, to.d, p),
    bank: from.bank * (1 - p) + direction * curve * distance * 6,
    mix: lerp(from.mix, to.mix, p),
  };
}
