import {
  clamp,
  lerp,
  ease,
  damp,
  neutral,
  closeEye,
  blinkPhase,
  expression,
  breathe,
  float,
  idleAction,
  reactions,
  durations,
  demo,
  names,
} from "./motion.js";

const properties = Object.keys(neutral());
const still = {
  idle: 0,
  blink: 0.11,
  curious: 0.76,
  listening: 0.84,
  thinking: 1.3,
  happy: 1,
  excited: 0.63,
  grateful: 0.96,
};
const moving = ["x", "y", "z", "roll", "turn", "tilt", "yaw", "pitch"];
const rand = (r, low, high) => lerp(low, high, r());

// No DOM, render loop, timers or loaders. The host advances one local clock.
// Explicit commands replace the current clip. Eye, lighting and motion layers
// are mixed once per step and the scene consumes a single bounded pose.
export class RobotController {
  constructor({ random = Math.random, reduced = false } = {}) {
    this.random = random;
    this.options = {
      floating: true,
      tracking: true,
      blink: true,
      lighting: true,
      autonomy: true,
      click: true,
      shadow: true,
    };
    this.reduced = reduced;
    this.paused = false;
    this.time = 0;
    this.state = "idle";
    this.age = 0;
    this.demoIndex = -1;
    this.pose = neutral();
    this.manual = {};
    this.intensity = 1;
    this.amount = 1;
    this.weights = { floating: 0, lighting: 0, shadow: 1 };
    this.look = { x: 0, y: 0, bx: 0, by: 0 };
    this.pointer = null;
    this.audioTarget = this.audio = null;
    this.scheduleBlink();
    this.activity();
  }
  get demoActive() {
    return this.demoIndex >= 0;
  }
  get label() {
    return this.action?.name ?? (this.closure ? "blink" : this.state);
  }
  get blinkEnabled() {
    return (
      this.options.blink &&
      !this.reduced &&
      !this.editing &&
      (this.manual.top !== 100 || this.manual.bottom !== 100)
    );
  }
  blend(seconds = 0.28) {
    this.previous = !this.reduced && !this.paused ? { ...this.pose } : null;
    this.blendTime = 0;
    this.blendDuration = seconds;
  }
  setOption(key, on) {
    if (!Object.hasOwn(this.options, key)) throw new RangeError(key);
    this.options[key] = !!on;
    if (key === "tracking") this.pointer = null;
    if (key === "blink") {
      if (this.closure) this.blend(0.15);
      this.scheduleBlink();
    }
    this.activity();
  }
  setReducedMotion(value) {
    this.reduced = !!value;
    this.pointer = null;
    this.weights.floating = this.weights.lighting = 0;
    this.look = { x: 0, y: 0, bx: 0, by: 0 };
    this.reset();
  }
  setPaused(value) {
    this.paused = !!value;
  }
  setIntensity(value) {
    if (Number.isFinite(value)) this.intensity = clamp(value, 0, 1.35);
  }
  setAudioLevel(value) {
    this.audioTarget = Number.isFinite(value) ? clamp(value) : null;
  }
  activity() {
    this.nextAction = this.time + rand(this.random, 15, 25);
    if (this.action) {
      this.blend(0.25);
      this.action = null;
      this.scheduleBlink();
    }
  }
  point(x, y) {
    if (this.paused || this.reduced) return;
    if (!this.options.tracking) {
      this.activity();
      return;
    }
    this.pointer = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
    this.activity();
  }
  leave() {
    this.pointer = null;
  }
  setCameraBusy(busy) {
    this.cameraBusy = busy;
    if (busy) this.leave();
    this.activity();
  }
  setEditing(active) {
    this.editing = active;
    if (active && this.closure) this.blend(0.16);
    this.scheduleBlink();
    this.activity();
  }
  setManual(values) {
    if (this.state !== "idle" || this.demoActive) this.setState("idle");
    Object.assign(this.manual, values);
    this.activity();
    if ("top" in values || "bottom" in values) this.scheduleBlink();
  }
  scheduleBlink(delay = rand(this.random, 5, 7), second = false) {
    this.closure = null;
    this.second = second;
    this.nextBlink = this.time + delay;
  }
  change(state, transition = 0.28) {
    if (transition > 0) this.blend(transition);
    else this.previous = null;
    this.state = state;
    this.age = 0;
    this.sampledBlink = false;
    this.action = null;
    this.scheduleBlink();
    this.activity();
  }
  command(state) {
    if (!Object.hasOwn(names, state) && state !== "welcome")
      throw new RangeError(state);
    if (state === this.state && state !== "idle" && !this.demoActive) return;
    this.demoIndex = -1;
    this.resumeState = null;
    this.manual = {};
    this.change(state, state === "blink" ? 0.068 : 0.26);
  }
  welcome() {
    if (this.reduced) return;
    if (this.time === 0 && !this.demoActive && this.state === "idle")
      this.change("welcome", 0);
    else this.command("welcome");
  }
  setState(name) {
    this.command(name);
  }
  playEmotion(name) {
    this.command(name);
  }
  blink() {
    this.command("blink");
  }
  reset() {
    this.pointer = null;
    this.audioTarget = this.audio = null;
    this.command("idle");
  }
  react() {
    if (
      !this.options.click ||
      this.reduced ||
      this.paused ||
      this.demoActive ||
      this.editing ||
      !["idle", "thinking", "listening"].includes(this.state)
    )
      return false;
    this.resumeState = this.state;
    this.resumeTime = this.age;
    this.change("tap", 0.12);
    return true;
  }
  playDemo() {
    this.reset();
    this.demoIndex = 0;
    this.demoAge = 0;
  }
  stopDemo() {
    this.reset();
  }
  advance(dt) {
    this.time += dt;
    this.age += dt;
    if (this.demoActive) {
      this.demoAge += dt;
      const [name, seconds] = demo[this.demoIndex];
      if (this.demoAge >= seconds) {
        this.demoIndex++;
        this.demoAge -= seconds;
        if (this.demoIndex === demo.length) {
          this.stopDemo();
          return;
        }
        this.change(demo[this.demoIndex][0], 0);
        this.age = this.demoAge;
      } else if (this.state !== "idle" && this.demoAge >= seconds - 0.55) {
        this.change("idle", 0.34);
      }
    }
    // Even a slow software renderer should sample the closed lids once.
    if (
      !this.reduced &&
      this.state === "blink" &&
      !this.sampledBlink &&
      this.age >= 0.09
    ) {
      this.sampledBlink = true;
      if (this.age > 0.14) {
        if (this.demoActive) this.demoAge = 0.11;
        this.age = 0.11;
      }
    }
    if (!this.reduced && this.age >= durations[this.state]) {
      const next = this.state === "tap" ? this.resumeState : "idle";
      this.change(next ?? "idle", 0.12);
      if (next && next !== "idle") this.age = this.resumeTime + durations.tap;
    }
    if (
      this.demoActive ||
      this.reduced ||
      this.editing ||
      this.cameraBusy ||
      this.state !== "idle"
    )
      return;
    if (this.action) {
      if (this.time - this.action.start >= this.action.duration) {
        this.action = null;
        this.scheduleBlink();
        this.activity();
      }
    } else if (
      this.options.autonomy &&
      !this.closure &&
      this.time >= this.nextAction
    ) {
      const choices = reactions.filter(
        (x) => x !== this.lastAction && (x !== "double" || this.blinkEnabled),
      );
      const name = choices[Math.floor(this.random() * choices.length)];
      this.action = {
        name,
        start: this.time,
        duration: name === "double" ? 0.76 : 1.58,
      };
      this.lastAction = name;
    }
  }
  eyelids(p) {
    if (
      !this.blinkEnabled ||
      this.demoActive ||
      this.action ||
      !["idle", "listening", "thinking"].includes(this.state)
    )
      return;
    if (this.time < this.nextBlink) return;
    if (!this.closure) {
      const vary = (n) => n * rand(this.random, 0.92, 1.08);
      this.closure = {
        start: this.time,
        c: vary(0.09),
        h: vary(0.05),
        o: vary(0.14),
        met: false,
        repeat: !this.second && this.random() < 0.1,
      };
    }
    const b = this.closure,
      t = this.time - b.start;
    if (t >= b.c && !b.met) {
      b.met = true;
      closeEye(p, 1);
    } else if (t >= b.c + b.h + b.o) {
      if (b.repeat) this.scheduleBlink(0.2, true);
      else this.scheduleBlink();
    } else closeEye(p, blinkPhase(t, b.c, b.h, b.o));
  }
  update(dt) {
    if (this.paused) return this.pose;
    dt = Math.max(0, dt);
    this.advance(dt);
    const p = neutral();
    const {
      top = 0,
      bottom = 0,
      yaw = 0,
      pitch = 0,
      pupil = 100,
      iris = 0,
      light = 100,
      led = 100,
    } = this.manual;
    Object.assign(p, {
      upper: -37 * (1 - top / 100),
      lower: 37 * (1 - bottom / 100),
      yaw,
      pitch,
      pupil: pupil / 100,
      iris,
      light: light / 100,
      inner: light / 100,
      led: led / 100,
      sensor: led / 100,
    });
    if (top === 100 && bottom === 100) p.slit = 1;
    const auto = !this.reduced;
    this.amount = this.reduced
      ? this.intensity
      : damp(this.amount, this.intensity, dt, 0.12);
    for (const k of Object.keys(this.weights)) {
      const target = Number(this.options[k] && (auto || k === "shadow"));
      this.weights[k] = this.reduced
        ? target
        : damp(this.weights[k], target, dt, 0.24);
    }
    const enabled =
      this.state === "welcome" ? ease((this.age - 2.24) / 0.92) : 1;
    float(p, this.time, this.weights.floating * enabled);
    breathe(p, this.time, this.weights.lighting * enabled);
    const pointer =
      auto &&
      !this.demoActive &&
      !this.action &&
      !this.cameraBusy &&
      !this.editing &&
      ["idle", "tap", "curious"].includes(this.state)
        ? this.pointer
        : null;
    const look = this.look;
    for (const axis of ["x", "y"]) {
      look[axis] = damp(look[axis], pointer?.[axis] ?? 0, dt, 0.085);
      look["b" + axis] = damp(look["b" + axis], look[axis], dt, 0.285);
    }
    p.yaw += look.x * 9;
    p.pitch += look.y * 9;
    p.turn += look.bx * 12;
    p.tilt -= look.by * 8;
    this.audio =
      this.audioTarget === null
        ? null
        : damp(this.audio ?? 0, this.audioTarget, dt, 0.1);
    const age = this.reduced ? still[this.state] : this.age;
    if (this.state === "tap")
      expression(
        p,
        this.resumeState,
        this.resumeTime + age,
        this.audio,
        this.options.lighting,
      );
    expression(
      p,
      this.state,
      age,
      this.reduced ? null : this.audio,
      this.options.lighting,
    );
    if (this.action)
      idleAction(p, this.action.name, this.time - this.action.start);
    this.eyelids(p);
    for (const key of moving) {
      const base = key === "yaw" ? yaw : key === "pitch" ? pitch : 0;
      p[key] = lerp(base, p[key], this.amount);
    }
    p.turn = clamp(p.turn, -12, 12);
    if (["idle", "tap", "curious"].includes(this.state))
      p.tilt = clamp(p.tilt, -8, 8);
    p.yaw = clamp(p.yaw, -9, 9);
    p.pitch = clamp(p.pitch, -9, 9);
    p.pupil = clamp(p.pupil, 0.6, 1.35);
    p.y = clamp(p.y, -0.096, 0.2);
    p.shadow = this.weights.shadow;
    if (this.previous) {
      this.blendTime += dt;
      const q = ease(this.blendTime / this.blendDuration);
      const from = this.previous;
      // A circular channel must take the short way home after a long thought.
      from.iris += 360 * Math.round((p.iris - from.iris) / 360);
      for (const k of properties) p[k] = lerp(from[k], p[k], q);
      if (q === 1) this.previous = null;
    }
    this.pose = p;
    return p;
  }
}
