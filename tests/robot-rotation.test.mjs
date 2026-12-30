import test from "node:test";
import assert from "node:assert/strict";
import { RobotController } from "../src/scripts/robot/controller.js";
import { rotation } from "../src/scripts/robot/rotation.js";

function setup(width, reduced = false) {
  const robot = new RobotController({ random: () => 0.5 });
  const listeners = {},
    played = [];
  let captured;
  const body = {
    dataset: {},
    getBoundingClientRect: () => ({ width }),
    setPointerCapture: (id) => (captured = id),
    hasPointerCapture: (id) => captured === id,
    releasePointerCapture: () => (captured = null),
  };
  const spin = rotation(
    body,
    (_, key, cb) => (listeners[key] = cb),
    robot,
    { cancel: () => robot.reset(), play: (name) => played.push(name) },
    { matches: reduced },
    () => {},
  );
  const send = (type, x = 0, y = 0, timeStamp = 0) =>
    listeners[type]({
      pointerId: 1,
      isPrimary: true,
      button: 0,
      detail: 1,
      clientX: x,
      clientY: y,
      timeStamp,
    });
  return { send, spin, robot, played, body };
}

for (const width of [480, 132, 85]) {
  test(
    "Giro completo, límites y parpadeo durante la captura a " + width + " px",
    () => {
      const { spin, send, robot, played } = setup(width);
      send("pointerdown");
      const turn = 2 * Math.max(105, width * 0.94);
      for (let i = 1; i <= 8; i++) {
        send("pointermove", (turn * i) / 8, 0, 30 * i);
        assert.ok(
          Math.abs(Math.cos(spin.angles.yaw) - Math.cos((Math.PI * i) / 4)) <
            1e-7,
        );
      }
      assert.ok(Math.abs(spin.angles.yaw) < 1e-7);
      for (const sign of [1, -1]) {
        send("pointermove", turn, 1000 * sign, 300);
        assert.ok(
          Math.abs((spin.angles.pitch * 180) / Math.PI - 70 * sign) < 1e-6,
        );
      }
      let blink = false;
      for (let i = 0; i < 600; i++) {
        const pose = robot.update(0.02);
        blink ||= robot.label === "blink";
        assert.ok(pose.light > 0);
        assert.equal(robot.cameraBusy, true);
      }
      assert.ok(blink);
      send("pointerup");
      send("click");
      assert.deepEqual(played, []);
    },
  );
}

test("Inercia, retorno por el trayecto corto y nuevo arrastre", () => {
  const { send, spin, body, robot } = setup(120);
  send("pointerdown");
  send("pointermove", 145, 35, 100);
  const angle = spin.angles.yaw;
  send("pointerup", 145, 35, 115);
  spin.update(0.1);
  assert.ok(spin.angles.yaw > angle);
  spin.update(2.91);
  assert.equal(body.dataset.rotation, "return");
  const start = spin.angles.yaw;
  spin.update(0.625);
  assert.ok(Math.abs(spin.angles.yaw - start / 2) < 1e-6);
  send("pointerdown");
  spin.update(1);
  assert.equal(spin.angles.yaw, start / 2);
  send("pointermove", 30, 50, 50);
  assert.equal(body.dataset.rotation, "drag");
  spin.returnHome(0.8);
  spin.update(0.81);
  assert.equal(spin.busy, false);
  assert.equal(robot.cameraBusy, false);
  assert.deepEqual(spin.angles, { yaw: 0, pitch: 0, weight: 0 });
});

test("Clic breve y movimiento reducido sin inercia", () => {
  const { send, spin, played } = setup(85, true);
  send("pointerdown");
  send("pointermove", 2, 2, 20);
  send("pointerup");
  send("click");
  assert.deepEqual(played, ["tap"]);
  send("pointerdown");
  send("pointermove", 44, 8, 80);
  send("pointerup");
  const a = spin.angles;
  spin.update(0.6);
  assert.deepEqual(spin.angles, a);
  spin.update(2.41);
  assert.equal(spin.active, false);
});
