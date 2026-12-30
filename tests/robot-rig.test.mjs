import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Sprite, PerspectiveCamera } from "three";
import { bindRobot } from "../src/scripts/robot/rig.js";
import { RobotController } from "../src/scripts/robot/controller.js";
import { neutral } from "../src/scripts/robot/motion.js";

test("GLB aprobado, cristal fijo, holgura, iris segmentado y sombra", async () => {
  const b = readFileSync("public/robot/Alexis-Robot-Web-V2.1.glb");
  assert.equal(
    createHash("sha256").update(b).digest("hex"),
    "c8dbc6db765892384f816815f26a13ece592158db4b25ff4280b44532a2a754f",
  );
  const { scene: model } = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    "",
  );
  const part = (name) => model.getObjectByName(name);
  const glass = part("Eye_Protective_Glass");
  const camera = new PerspectiveCamera();
  camera.position.z = 12;
  const shadow = new Sprite(),
    glow = { material: { uniforms: { power: { value: 0 } } } };
  part("Expression_Arc").material = part("Expression_Arc").material.clone();
  const apply = bindRobot({ model, part, glow, shadow, lights: [] });
  const r = new RobotController();
  model.updateMatrixWorld();
  const origin = glass.matrix.clone();
  const signals = part("Eye_Iris_Segments").geometry.attributes.signal;
  let sweep = 0;
  r.playDemo();
  for (let i = 0; i < 1300; i++) {
    const p = r.update(1 / 60);
    apply(p, camera);
    model.updateMatrixWorld();
    assert.ok(glass.matrix.equals(origin));
    assert.ok(p.upper <= p.lower + 0.00001);
    assert.ok(Object.values(p).every(Number.isFinite));
    if (r.state === "thinking")
      sweep = Math.max(sweep, new Set(signals.array).size);
  }
  assert.ok(sweep >= 32);
  apply({ ...neutral(), y: -0.06 }, camera);
  const scale = shadow.scale.x,
    opacity = shadow.material.opacity;
  apply({ ...neutral(), y: 0.1, x: 0.03 }, camera);
  assert.ok(
    shadow.scale.x > scale &&
      shadow.material.opacity < opacity &&
      shadow.position.x === 0.03,
  );
  apply({ ...neutral(), shadow: 0, y: 0.1, x: 0.03 }, camera);
  assert.equal(shadow.position.x, 0);
  assert.equal(shadow.scale.x, 1.84);
});
