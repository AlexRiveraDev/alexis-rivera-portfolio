import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bindRobot } from "./rig.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
function studio(optical = false) {
  const w = 512,
    h = 256,
    data = new Float32Array(w * h * 4);
  // Narrow softboxes only in the optical environment. Keep the shell lighting.
  const lights = optical
    ? [
        [2.416, 0.414, 0.117, 0.074, 8.3],
        [2.245, 0.414, 0.022, 0.074, 4.4],
        [1.94, 0.609, 0.147, 0.079, 2.6],
        [1.565, 0.53, 0.045, 0.17, 3.4],
        [1.06, 0.38, 0.045, 0.32, 3.1],
        [2.71, -0.21, 0.04, 0.27, 1.3],
        [-2.9, 0.55, 0.12, 0.37, 4.2],
      ]
    : [
        [-2.33, 0.76, 0.32, 0.5, 4.7],
        [-1.89, 0.76, 0.07, 0.5, 2.2],
        [-0.68, 0.68, 0.19, 0.64, 3.6],
        [0.9, 0.6, 0.42, 0.65, 3.4],
        [2.1, 0.3, 0.23, 0.78, 5.5],
        [-2.9, -0.52, 0.2, 0.28, 1.6],
        [-0.7, -0.7, 0.45, 0.2, 0.65],
      ];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x / w - 0.5) * Math.PI * 2,
        v = (y / h - 0.5) * Math.PI;
      let brightness = optical ? 0.016 : 0.25 + 0.18 * Math.sin(v);
      for (const [a, b, width, height, power] of lights) {
        let d = Math.max(Math.abs(u - a) / width, Math.abs(v - b) / height);
        const d2 = d * d,
          d4 = d2 * d2,
          d8 = d4 * d4,
          d16 = d8 * d8;
        brightness += power / (1 + (optical ? d8 * d2 : d16 * d16));
      }
      data.set(
        [brightness, brightness * 1.01, brightness * 1.05, 1],
        (y * w + x) * 4,
      );
    }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
// One front-face pass, using the actual curved surface and Schlick Fresnel.
// No copy of the framebuffer, refraction or extra geometry in this path.
function reflectionMaterial(env, ior) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      studioMap: { value: env },
      f0: { value: ((ior - 1) / (ior + 1)) ** 2 },
    },
    vertexShader: `varying vec3 N, V;
      void main(){
        N = mat3(modelMatrix) * normal;
        V = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `#include <common>
      varying vec3 N, V;
      uniform sampler2D studioMap;
      uniform float f0;
      void main(){
        vec3 n = normalize(N), v = normalize(V);
        float f = f0 + (1. - f0) * pow(1. - saturate(dot(v,n)), 5.);
        float power = texture2D(studioMap, equirectUv(reflect(-v,n))).r;
        gl_FragColor = vec4(.93,.96,1.,min(.74,sqrt(f * power)));
      }`,
  });
}

function batch(body) {
  body.updateWorldMatrix(true, true);
  const inv = body.matrixWorld.clone().invert(),
    groups = new Map();
  body.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry
      .clone()
      .applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(g);
  });
  body.clear();
  for (const [material, parts] of groups)
    body.add(new T.Mesh(mergeGeometries(parts), material));
}

// The original studio, batching, materials and glass from Hito 3.
// The site owns the camera and uses the original WebP when WebGL is absent.
export async function createRobot(canvas, context, signal, response) {
  if (!response.ok) throw new Error("GLB " + response.status);
  const { scene: model } = await new GLTFLoader().parseAsync(
    await response.arrayBuffer(),
    "",
  );
  signal.throwIfAborted();
  const optical = studio(true);
  const renderer = context
    ? new T.WebGLRenderer({
        canvas,
        context,
        alpha: true,
        antialias: true,
      })
    : (await import("./software.js")).softwareRenderer(canvas, optical);
  signal.throwIfAborted();
  if (context) renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(12, 1, 0.05, 80);
  scene.add(model);
  const part = (name) => model.getObjectByName(name);
  const materials = new Map();
  model.traverse((o) => {
    if (o.isMesh) materials.set(o.material.name, o.material);
  });
  const lights = [...materials.values()]
    .filter((m) => m.emissive?.getHex())
    .map((m) => [m, m.emissiveIntensity]);
  for (const [m] of lights) {
    m.toneMapped = false;
    m.envMapIntensity = 0.025;
    m.color.multiplyScalar(0.018);
  }
  const glass = part("Eye_Protective_Glass");
  if (context) glass.material = reflectionMaterial(optical, glass.material.ior);
  glass.renderOrder = 2;
  materials.get("Lens").envMapIntensity = 0.23;
  materials.get("Obsidian").roughness = 0.12;
  materials.get("Obsidian").envMapIntensity = 0.76;
  materials.get("Graphite").envMapIntensity = 0.62;
  materials.get("Midnight").envMapIntensity = 0.74;
  materials.get("Electric").emissive.g = 0.105;
  materials.get("Diode").emissive.g = 0.09;
  // Reduce incident light inside the recessed bore without darkening the body.
  {
    scene.environment = studio();
    for (const [name, intensity] of Object.entries({
      Socket: 0.08,
      Iris_Bezel: 0.2,
      Eye_Seal: 0.11,
      Eye_Inner_Ring: 0.24,
      Iris_Well: 0.14,
      Barrel: 0.24,
      Optic: 0.46,
      Eyelid_Top: 0.32,
      Eyelid_Bottom: 0.32,
    })) {
      const piece = part(name);
      piece.material = piece.material.clone();
      piece.material.envMap = scene.environment;
      piece.material.envMapIntensity = intensity;
    }
  }
  // Local light falloff without a full-screen bloom pass.
  const glow = new T.Mesh(
    new T.RingGeometry(0.105, 0.279, 80),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { power: { value: 1 } },
      vertexShader: `varying vec2 point;
    void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 point; uniform float power;
    void main(){
      float r=length(point);
      float halo=exp(-pow(abs(r-.222)*26.,2.))+.42*exp(-pow(abs(r-.15)*72.,2.));
      gl_FragColor=vec4(0.,.18,1.,power*halo*.82);
    }`,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.018;
  part("Eye_Iris").add(glow);
  batch(part("Body"));
  const sun = new T.DirectionalLight(0xffffff, 1.65);
  sun.position.set(-4, 5, 4);
  scene.add(sun, new T.HemisphereLight(0xeaf2ff, 0xced6e2, 0.68));
  const paper = document.createElement("canvas");
  paper.width = paper.height = 128;
  const ctx = paper.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(7,15,34,.29)");
  gradient.addColorStop(0.55, "rgba(12,21,38,.09)");
  gradient.addColorStop(1, "rgba(12,21,38,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(paper),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.scale.set(1.84, 0.27, 1);
  shadow.position.y = -1.12;
  scene.add(shadow);
  const arc = part("Expression_Arc");
  arc.material = arc.material.clone();
  arc.material.side = T.DoubleSide;

  const apply = bindRobot({ model, part, shadow, glow, lights });
  // Same frontal view as the approved viewer. Rotate around the GLB origin
  // rather than the camera so the ground shadow and lights stay put.
  camera.position.set(0, 0, 11.94);
  const orientation = new T.Quaternion();
  const angles = new T.Euler();
  const dispose = () => {
    signal.removeEventListener("abort", dispose);
    const resources = new Set([
      optical,
      scene.environment,
      shadow.material.map,
    ]);
    scene.traverse((o) => {
      if (o.geometry) resources.add(o.geometry);
      if (o.material) resources.add(o.material);
    });
    for (const item of resources) item.dispose();
    renderer.dispose?.();
  };
  signal.addEventListener("abort", dispose, { once: true });
  return {
    dispose,
    draw(pose, view, pixels, manual) {
      if (canvas.width !== pixels)
        renderer.setSize(pixels, pixels, context ? false : 1);
      const free = 1 - manual.weight;
      apply(
        {
          ...pose,
          x: pose.x * free,
          y: pose.y * (0.18 + 0.82 * free),
          z: pose.z * free,
          yaw: pose.yaw * free,
          pitch: pose.pitch * free,
          roll: pose.roll * free + view.bank,
          turn: pose.turn * free + view.bank * 0.72,
          tilt: pose.tilt * free,
        },
        camera,
      );
      if (manual.weight)
        model.quaternion.premultiply(
          orientation.setFromEuler(
            angles.set(manual.pitch, manual.yaw, 0, "XYZ"),
          ),
        );
      renderer.render(scene, camera);
    },
  };
}
