import test from "node:test";
import assert from "node:assert/strict";
import { RobotController } from "../src/scripts/robot/controller.js";
import { neutral, names, durations, reactions } from "../src/scripts/robot/motion.js";

function step(robot, s, dt = 0.01) {
  for (let i = 0; i < Math.round(s / dt); i++) robot.update(dt);
  return robot.pose;
}
const make = () => new RobotController({ random: () => 0.5 });
const still = () => {
  const r = make();
  for (const key of ["floating", "lighting", "autonomy", "blink"])
    r.setOption(key, false);
  return r;
};
test("Bienvenida, encendido, elevación y saludo sin repetición", () => {
  const r = make();
  r.welcome();
  const initial = r.update(0);
  assert.ok(
    initial.y < 0 &&
      initial.light < 0.12 &&
      initial.led < 0.04 &&
      initial.upper === initial.lower,
  );
  const waking = step(r, 0.87);
  assert.ok(
    waking.progress > 0 &&
      waking.progress < 1 &&
      waking.upper < 0 &&
      waking.led > 0.97,
  );
  const lifted = step(r, 0.82);
  assert.ok(lifted.y > 0 && lifted.pupil > 1);
  assert.ok(step(r, 0.55).tilt >= 9.9);
  step(r, 1);
  assert.equal(r.state, "idle");
  step(r, 10);
  assert.equal(r.state, "idle");
  r.welcome();
  assert.equal(r.state, "welcome");
});
test("Flotación orgánica, ciclos y respiración", () => {
  const r = make();
  r.setOption("autonomy", false);
  const frames = Array.from({ length: 1800 }, () => r.update(1 / 60));
  const peaks = frames.flatMap((p, i) =>
    p.y > frames[i - 1]?.y && p.y > frames[i + 1]?.y ? [i / 60] : [],
  );
  assert.ok(peaks.length >= 5);
  for (const [i, t] of peaks.slice(1).entries())
    assert.ok(t - peaks[i] > 4 && t - peaks[i] < 6);
  assert.ok(Math.max(...frames.map((p) => p.y)) > 0.04);
  for (const p of frames) {
    assert.ok(
      Math.abs(p.y) < 0.06 && Math.abs(p.roll) < 2 && Math.abs(p.tilt) < 2,
    );
    for (const key of ["sensor", "led", "inner", "light"])
      assert.ok(Math.abs(p[key] - 1) < 0.1);
  }
});
test("Ojo adelantado al cuerpo, límites, suspensión y retorno", () => {
  const r = still();
  r.point(9, 9);
  const p = r.update(0.08);
  assert.ok(p.yaw / 9 > p.turn / 12 && p.pitch / 9 > -p.tilt / 8);
  r.setIntensity(1.35);
  const q = step(r, 1.4);
  assert.deepEqual([q.yaw, q.pitch, q.turn, q.tilt], [9, 9, 12, -8]);
  r.point(-1, -1);
  assert.ok(r.update(1 / 60).yaw > 0);
  r.setCameraBusy(true);
  assert.equal(step(r, 4).turn, 0);
  r.setCameraBusy(false);
  r.point(-1, -1);
  assert.ok(step(r, 0.15).yaw < 0);
  r.leave();
  assert.equal(step(r, 4).pitch, 0);
});
test("Parpadeo 70/30, doble, cierre visible incluso a baja frecuencia", () => {
  const r = new RobotController({ random: () => 0 });
  assert.equal(r.nextBlink, 5);
  step(r, 5.11);
  assert.equal(r.pose.slit, 1);
  assert.ok(Math.abs((r.pose.upper + 37) / 74 - 0.7) < 1e-6);
  step(r, 0.25);
  assert.ok(r.second);
  step(r, 0.22);
  assert.equal(r.pose.slit, 1);
  step(r, 0.28);
  assert.ok(r.nextBlink - r.time > 4.8);
  r.blink();
  assert.equal(r.update(0.45).slit, 1);
  r.update(0.45);
  assert.equal(r.state, "idle");
  r.setOption("blink", false);
  step(r, 10);
  assert.equal(r.closure, null);
});
test("Gestos y duraciones, saltos amortiguados, curva y reverencia", () => {
  for (const name of ["blink", "curious", "excited", "happy", "grateful"]) {
    const r = still();
    r.playEmotion(name);
    const seq = Array.from({ length: durations[name] * 100 - 1 }, () =>
      r.update(0.01),
    );
    assert.equal(r.state, name);
    if (name === "curious")
      assert.ok(seq[80].roll < -10 && seq[80].pupil > 1.2 && seq[80].z > 0);
    if (name === "excited") {
      const peaks = seq.filter(
        (p, i) => p.y > 0.01 && p.y > seq[i - 1]?.y && p.y >= seq[i + 1]?.y,
      );
      assert.ok(peaks.length === 2 && peaks[0].y > peaks[1].y);
    }
    if (name === "happy") assert.equal(seq[89].arc, 1);
    if (name === "grateful")
      assert.ok(seq[89].tilt > 20 && seq[89].lower > seq[89].upper);
    step(r, 0.4);
    assert.equal(r.state, "idle");
    assert.deepEqual(r.pose, neutral());
  }
});
test("Escucha y pensamiento persistentes, entrada de audio y tap sin cola", () => {
  const r = make();
  r.setState("listening");
  r.setAudioLevel(-5);
  const dim = step(r, 8);
  r.setAudioLevel(5);
  const bright = step(r, 1);
  assert.equal(r.state, "listening");
  assert.ok(bright.led > dim.led);
  assert.ok(r.react());
  assert.ok(!r.react());
  assert.ok(step(r, 0.15).pupil < 0.85);
  step(r, 1.5);
  assert.equal(r.state, "listening");
  r.setState("thinking");
  const focus = step(r, 30);
  assert.ok(focus.sweep && focus.pitch > 5 && focus.iris > 360);
  r.reset();
  assert.equal(step(r, 0.3).iris, 0);
  assert.equal(r.audioTarget, null);
});
test("Inactividad, siete reacciones sin repetición y recuperación de la atención", () => {
  let seed = 23;
  const r = new RobotController({
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  });
  const seen = [];
  for (let i = 0; i < 30000; i++) {
    const prev = r.action;
    r.update(0.04);
    if (!prev && r.action) {
      assert.notEqual(seen.at(-1), r.action.name);
      seen.push(r.action.name);
    }
    if (prev && !r.action)
      assert.ok(r.nextAction >= r.time + 15 && r.nextAction <= r.time + 25);
  }
  assert.deepEqual(new Set(seen), new Set(reactions));
  while (!r.action) r.update(0.05);
  r.point(1, 0);
  assert.equal(r.action, null);
  assert.ok(step(r, 0.4).yaw > 7);
});
test("Demostración secuencial, pausa, interrupción y repetición", () => {
  const r = make();
  r.playDemo();
  const seen = new Set();
  for (let i = 0; i < 2150; i++) {
    r.update(0.01);
    seen.add(r.state);
  }
  assert.deepEqual([...seen], Object.keys(names));
  assert.equal(r.demoActive, false);
  r.playDemo();
  step(r, 3.6);
  r.setPaused(true);
  const freeze = r.pose;
  assert.equal(step(r, 7), freeze);
  r.setPaused(false);
  r.stopDemo();
  step(r, 0.4);
  assert.equal(r.demoActive, false);
  assert.equal(r.state, "idle");
  r.playEmotion("curious");
  for (let i = 0; i < 170; i++) {
    r.playEmotion("curious");
    r.update(0.01);
  }
  assert.ok(r.age > 1.6);
  r.playEmotion("excited");
  const old = r.pose;
  const next = r.update(0.001);
  assert.ok(Math.abs(old.roll - next.roll) < 0.01);
});
test("Movimiento reducido, ajuste manual y prioridades", () => {
  const r = new RobotController({ reduced: true });
  r.welcome();
  r.point(1, 1);
  assert.ok(!r.react());
  assert.deepEqual(step(r, 26), neutral());
  r.setState("happy");
  assert.deepEqual(step(r, 6), step(r, 1));
  r.setReducedMotion(false);
  r.setManual({ top: 100, bottom: 100, pupil: 125 });
  step(r, 7);
  assert.ok(!r.closure && r.pose.pupil > 1.2 && r.pose.slit === 1);
  assert.throws(() => r.playEmotion("other"), RangeError);
});
