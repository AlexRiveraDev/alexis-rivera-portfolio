// Times in seconds, rotations in degrees, distances in body radii.
export const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
export const ramp = (time, start, end) => ease((time - start) / (end - start));
export const envelope = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));
export const damp = (x, target, dt, tau) => {
  const y = lerp(x, target, 1 - Math.exp(-dt / tau));
  return Math.abs(y - target) < 1e-4 ? target : y;
};
export const wave = (t, period, phase = 0) =>
  Math.sin((t * 2 * Math.PI) / period + phase);
export const neutral = () => ({
  x: 0,
  y: 0,
  z: 0,
  roll: 0,
  tilt: 0,
  turn: 0,
  yaw: 0,
  pitch: 0,
  pupil: 1,
  iris: 0,
  upper: -37,
  lower: 37,
  light: 1,
  inner: 1,
  led: 1,
  sensor: 1,
  arc: 0,
  slit: 0,
  sweep: 0,
  progress: 1,
  phase: 0,
  shadow: 1,
});
export const names = {
  idle: "Reposo",
  blink: "Parpadeo",
  curious: "Curiosidad",
  listening: "Escucha",
  thinking: "Pensamiento",
  happy: "Alegría",
  excited: "Emoción",
  grateful: "Agradecimiento",
};
export const durations = {
  welcome: 3.16,
  blink: 0.28,
  curious: 1.8,
  happy: 2,
  excited: 2.5,
  grateful: 2,
  tap: 1.08,
};
export const demo = [
  ["idle", 2.3],
  ["blink", 0.82],
  ["curious", 2.36],
  ["listening", 3.3],
  ["thinking", 3.6],
  ["happy", 2.6],
  ["excited", 3.12],
  ["grateful", 2.75],
];
export const demoDuration = demo.reduce((sum, [, seconds]) => sum + seconds, 0);

// Both blades rotate about the optical pivot. They must meet at the same angle.
export function closeEye(p, amount, signal = true) {
  const joint = clamp(lerp(p.upper, p.lower, 0.7), -6, 20);
  p.upper = lerp(p.upper, joint, amount);
  p.lower = lerp(p.lower, joint, amount);
  if (signal) p.slit = ramp(amount, 0.94, 1);
}
export function blinkPhase(t, close = 0.09, hold = 0.05, open = 0.14) {
  return envelope(t, 0, close, close + hold, close + hold + open);
}

export function float(p, time, weight) {
  const phase = (time * 2 * Math.PI) / 5.04 + 0.19 * wave(time, 12.8);
  p.y += weight * (0.047 * Math.sin(phase) + 0.005 * wave(time, 7.31));
  p.x += weight * 0.011 * wave(time, 7.7);
  p.roll += weight * (1.03 * wave(time, 6.92) + 0.21 * wave(time, 4.23));
  p.tilt += weight * 0.64 * wave(time, 5.45);
  p.pupil += weight * 0.018 * wave(time, 3.48);
}
export function breathe(p, t, w) {
  p.light *= 1 + w * 0.076 * wave(t, 4.6);
  p.inner *= 1 + w * 0.064 * wave(t, 4.6, -0.34);
  p.led *= 1 + w * 0.08 * wave(t, 5.17, 0.5);
  p.sensor *= 1 + w * 0.064 * wave(t, 5.17, 0.85);
}

// Two ballistic arcs with a short compression before each impulse.
function jump(t, start, span, height) {
  const u = clamp((t - start) / span);
  return height * 4 * u * (1 - u);
}
export function expression(p, state, t, audio, dynamic) {
  let w;
  switch (state) {
    case "welcome": {
      const on = ramp(t, 0.33, 1.5),
        open = ramp(t, 0.48, 1.25);
      p.y +=
        -0.078 * (1 - ramp(t, 0.64, 1.88)) +
        0.042 * envelope(t, 1.05, 1.76, 1.76, 2.48);
      p.tilt += 6 * (1 - open) + 10 * envelope(t, 1.78, 2.22, 2.33, 3.02);
      p.roll -= 4 * envelope(t, 1.58, 2.04, 2.27, 3.16);
      p.led *= dynamic ? 0.025 + 0.975 * ramp(t, 0.05, 0.88) : 1;
      p.sensor *= dynamic ? 0.09 + 0.91 * ramp(t, 0, 0.65) : 1;
      p.light *= dynamic ? 0.1 + 0.9 * on : 1;
      p.inner *= dynamic ? 0.1 + 0.9 * ramp(t, 0.32, 1.04) : 1;
      p.progress = dynamic ? ramp(t, 0.55, 1.49) : 1;
      p.upper *= open;
      p.lower *= open;
      p.pupil *= 0.78 + 0.35 * ramp(t, 0.85, 1.41) - 0.13 * ramp(t, 1.41, 1.88);
      break;
    }
    case "blink":
      closeEye(p, blinkPhase(t));
      break;
    case "curious":
      w = envelope(t, 0, 0.53, 1.06, 1.8);
      p.roll -= 10.5 * w;
      p.yaw += 5.7 * envelope(t, 0, 0.29, 0.94, 1.56);
      p.pupil += 0.29 * envelope(t, 0.06, 0.46, 1.1, 1.69);
      p.z += 0.18 * w;
      p.y += 0.024 * w;
      break;
    case "tap":
      p.pupil -= 0.24 * envelope(t, 0, 0.14, 0.16, 0.6);
      p.roll -= 6.8 * envelope(t, 0.08, 0.4, 0.51, 1.08);
      p.y += 0.064 * envelope(t, 0.04, 0.37, 0.41, 0.98);
      if (dynamic) p.light *= 1 + 0.26 * envelope(t, 0.05, 0.25, 0.33, 0.92);
      break;
    case "listening": {
      w = ramp(t, 0, 0.58);
      p.tilt += 7.5 * w;
      p.z += 0.154 * w;
      p.pitch += 3.7 * w;
      p.pupil -= 0.062 * w;
      if (dynamic) {
        const level = audio ?? 0.44 + 0.27 * wave(t, 1.4) + 0.15 * wave(t, 2.1);
        p.led *= 1 + w * (0.1 + 0.48 * level);
        p.light *= 1 + w * (0.07 + 0.29 * level);
        p.inner *= 1 + w * 0.38 * level;
      }
      break;
    }
    case "thinking":
      w = ramp(t, 0, 0.52);
      p.pitch += 6.9 * w;
      p.yaw -= 4.6 * w;
      p.roll += 5.3 * w;
      p.upper += 6.66 * w;
      p.iris += w * t * 53;
      if (dynamic) {
        p.light *= 1 + w * (-0.21 + 0.113 * wave(t, 2.2));
        p.sweep = w;
        p.phase = (t / 2.35) % 1;
      }
      break;
    case "happy":
      w = envelope(t, 0, 0.51, 1.26, 2);
      p.y += 0.075 * w;
      p.roll -= 11 * w;
      p.upper *= 1 - envelope(t, 0.1, 0.42, 1.46, 1.83);
      p.lower *= 1 - envelope(t, 0.1, 0.42, 1.46, 1.83);
      p.arc = envelope(t, 0.42, 0.59, 1.26, 1.46);
      if (dynamic) p.light *= 1 + 0.28 * w;
      break;
    case "excited":
      w = envelope(t, 0, 0.38, 1.74, 2.5);
      p.upper = lerp(p.upper, -37, w);
      p.lower = lerp(p.lower, 37, w);
      p.pupil += 0.32 * w;
      p.y +=
        jump(t, 0.23, 0.81, 0.148) +
        jump(t, 1.16, 0.64, 0.098) -
        0.021 * envelope(t, 0, 0.16, 0.16, 0.23) -
        0.015 * envelope(t, 1.04, 1.1, 1.1, 1.16) -
        0.009 * envelope(t, 1.8, 1.9, 1.9, 2.17);
      p.roll += w * (8.5 * wave(t, 1.68, -0.6) + 1.2);
      if (dynamic) {
        p.light *= 1 + 0.38 * w;
        p.led *= 1 + 0.34 * w;
      }
      break;
    case "grateful":
      w = envelope(t, 0.05, 0.74, 1.07, 2);
      p.tilt += 22 * w;
      p.y -= 0.043 * w;
      closeEye(p, 0.83 * envelope(t, 0.13, 0.66, 1.08, 1.78), false);
      if (dynamic) {
        p.light *= 1 - 0.38 * w;
        p.led *= 1 - 0.21 * w;
      }
      break;
  }
}
export const reactions = [
  "left",
  "right",
  "up",
  "focus",
  "lean",
  "double",
  "turn",
];
export function idleAction(p, name, t) {
  const w = envelope(t, 0, 0.42, 0.87, 1.58);
  switch (name) {
    case "left":
    case "right":
      p.yaw += w * (name === "left" ? -6 : 6);
      break;
    case "up":
      p.pitch += 5.3 * w;
      break;
    case "focus":
      p.pupil += 0.11 * w - 0.12 * envelope(t, 0, 0.19, 0.19, 0.46);
      break;
    case "lean":
      p.roll -= 3.5 * w;
      break;
    case "turn":
      p.turn += 6 * w;
      p.yaw += 2 * w;
      break;
    case "double":
      closeEye(p, blinkPhase(t) + blinkPhase(t - 0.48));
      break;
  }
}
