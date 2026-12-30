import * as T from "three";
import { clamp } from "./motion.js";
const rad = T.MathUtils.degToRad;

// Derive one phase per physical iris vane. Vary emission on the existing mesh
// without 48 separate materials, draw calls or changes to the model file.
function segmentDriver(mesh) {
  const geometry = mesh.geometry;
  const pos = geometry.attributes.position;
  const signal = new T.BufferAttribute(new Float32Array(pos.count).fill(1), 1);
  signal.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("signal", signal);
  const levels = new Float32Array(48);
  const vane = Uint8Array.from(signal.array, (_, i) => {
    const a = Math.atan2(-pos.getZ(i), pos.getX(i)) / (2 * Math.PI);
    return Math.floor(48 * ((a + 1.002) % 1));
  });
  mesh.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute float signal; varying float powerLevel;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npowerLevel=signal;",
      );
    shader.fragmentShader =
      "varying float powerLevel;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=powerLevel;",
      );
  };
  let active = false;
  return ({ progress, sweep, phase: cycle }) => {
    if (!active && progress === 1 && sweep === 0) return;
    active = progress < 1 || sweep > 0;
    for (let i = 0; i < levels.length; i++) {
      const a = i / levels.length,
        d = Math.abs(a - cycle);
      const beam = Math.exp(-85 * Math.min(d, 1 - d) ** 2);
      levels[i] =
        clamp((progress * 1.1 - a) * 10) * (1 + sweep * (0.79 * beam - 0.34));
    }
    for (let i = 0; i < vane.length; i++) signal.array[i] = levels[vane[i]];
    signal.needsUpdate = true;
  };
}

export function bindRobot({ model, part, shadow, glow, lights }) {
  const top = part("Eyelid_Top"),
    bottom = part("Eyelid_Bottom"),
    pivot = part("Gaze_Pivot");
  const iris = part("Eye_Iris"),
    pupil = part("Eye_Pupil");
  const arc = part("Expression_Arc"),
    slit = part("Blink_Line");
  const updateSegments = segmentDriver(part("Eye_Iris_Segments"));
  const channel = {
    RearGlow: "led",
    Diode: "led",
    SensorGlow: "sensor",
    Cobalt: "inner",
  };
  return (pose, camera) => {
    const p = pose;
    model.position.set(p.x, p.y, p.z);
    model.rotation.set(rad(p.tilt), rad(p.turn), rad(p.roll), "YXZ");
    pivot.rotation.set(-rad(p.pitch), 0, -rad(p.yaw));
    pupil.scale.set(p.pupil, 1, p.pupil);
    iris.rotation.y = rad(p.iris % 360);
    top.rotation.x = rad(p.upper);
    bottom.rotation.x = rad(p.lower);
    pivot.visible = p.lower - p.upper > 0.0001;
    arc.visible = p.arc > 0.002 && !pivot.visible;
    arc.scale.setScalar(1);
    arc.material.emissiveIntensity = 4 * p.arc * p.light;
    slit.visible = p.slit > 0.01 && !pivot.visible;
    slit.rotation.x = rad(p.upper);
    slit.scale.setScalar(1);
    for (const [m, base] of lights)
      m.emissiveIntensity = base * p[channel[m.name] ?? "light"];
    glow.material.uniforms.power.value = p.light * (0.25 + 0.75 * p.progress);
    updateSegments(p);
    // A single soft sprite. Its centre stays on the receiving plane.
    const h = p.y * p.shadow;
    shadow.position.set(p.x * p.shadow, -1.12, p.z * p.shadow);
    shadow.scale.set(1.84 * (1 + 1.22 * h), 0.27 * (1 + 2.25 * h), 1);
    const visibility = clamp(
      1 - 2 * Math.abs(camera.position.y / camera.position.length()),
    );
    shadow.material.opacity = visibility * clamp(0.84 - 2.35 * h, 0.25, 1);
  };
}
