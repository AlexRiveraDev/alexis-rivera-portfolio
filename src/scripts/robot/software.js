// Opt-in preview on localhost only, using the Hito 3 CPU rasterizer.
import * as T from "three";
export function softwareRenderer(canvas, optical) {
  const ctx = canvas.getContext("2d");
  const info = { render: { calls: 0 } };
  let width, height, frame, depth, rearLimit;
  const view = new T.Matrix4(),
    normalMatrix = new T.Matrix3();
  const pos = new T.Vector3(),
    normal = new T.Vector3();
  const buffers = new WeakMap();
  const base = new T.Color(),
    emission = new T.Color();
  // The analytic key, strip and fill lights depend only on the normal.
  // Sample their smooth falloff from a small, shared table.
  const falloff = Float32Array.from({ length: 4097 }, (_, i) =>
    Math.exp(-i / 256),
  );
  const gaussian = (value) =>
    value >= 16 ? 0 : falloff[Math.round(value * 256)];
  function setSize(w, h, ratio=1) {
    width = canvas.width = Math.round(w * ratio);
    height = canvas.height = Math.round(h * ratio);
    frame = ctx.createImageData(width, height);
    depth = new Float32Array(width * height);
  }
  function triangle(a, b, c, points, glass) {
    if (
      points[a + 2] > rearLimit &&
      points[b + 2] > rearLimit &&
      points[c + 2] > rearLimit
    )
      return;
    const ax = points[a],
      ay = points[a + 1],
      bx = points[b],
      by = points[b + 1],
      cx = points[c],
      cy = points[c + 1];
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if ((glass && area >= 0) || Math.abs(area) < 0.001) return;
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx)));
    const top = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy)));
    if (right < left || bottom < top) return;
    // The two barycentric coordinates change linearly along a scanline.
    // Compute their gradients once per triangle, not twice for each pixel.
    const ux = (by - cy) / area,
      uy = (cx - bx) / area,
      vx = (cy - ay) / area,
      vy = (ax - cx) / area;
    const pixels = frame.data;
    const near = Math.min(points[a + 2], points[b + 2], points[c + 2]);
    for (let y = top; y <= bottom; y++) {
      let u = ux * (left - cx) + uy * (y - cy);
      let v = vx * (left - cx) + vy * (y - cy);
      for (let x = left; x <= right; x++, u += ux, v += vx) {
        if (u < 0 || v < 0 || u + v > 1) continue;
        const i = y * width + x;
        if (near >= depth[i]) continue;
        const w = 1 - u - v;
        const z = u * points[a + 2] + v * points[b + 2] + w * points[c + 2];
        if (z >= depth[i]) continue;
        depth[i] = z;
        if (glass) {
          const alpha =
            u * points[a + 3] + v * points[b + 3] + w * points[c + 3];
          for (let k = 0; k < 3; k++) {
            const index = 4 * i + k;
            pixels[index] += alpha * (237 + 9 * k - pixels[index]);
          }
          continue;
        }
        for (let k = 0; k < 3; k++)
          pixels[4 * i + k] =
            u * points[a + 3 + k] +
            v * points[b + 3 + k] +
            w * points[c + 3 + k];
        pixels[4 * i + 3] = 255;
      }
    }
  }
  function render(scene, camera) {
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    frame.data.fill(0);
    depth.fill(Infinity);
    info.render.calls = 0;
    // Only the CPU path needs this conservative occlusion test. The opaque
    // chassis of the unit sphere hides faces deep in the rear hemisphere.
    const center = scene.getObjectByName("Body").getWorldPosition(pos);
    rearLimit = -center.applyMatrix4(camera.matrixWorldInverse).z + 0.46;
    const focal = (height * camera.projectionMatrix.elements[5]) / 2;
    function draw(mesh, glass) {
      info.render.calls++;
      view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      normalMatrix.getNormalMatrix(view);
      const g = mesh.geometry,
        m = mesh.material;
      const { position, normal: n } = g.attributes;
      if (!buffers.has(g)) buffers.set(g, new Float32Array(position.count * 6));
      const points = buffers.get(g);
      base.copy(m.color).convertLinearToSRGB();
      emission
        .copy(m.emissive)
        .multiplyScalar(m.emissiveIntensity)
        .convertLinearToSRGB();
      for (let i = 0; i < position.count; i++) {
        pos.fromBufferAttribute(position, i).applyMatrix4(view);
        normal.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix);
        const { x, y, z } = normal;
        const offset = 6 * i;
        points[offset] = width / 2 - (focal * pos.x) / pos.z;
        points[offset + 1] = height / 2 + (focal * pos.y) / pos.z;
        points[offset + 2] = -pos.z;
        if (glass) {
          const ray = pos.normalize();
          const f0 = ((m.ior - 1) / (m.ior + 1)) ** 2;
          const f =
            f0 +
            (1 - f0) * (1 - T.MathUtils.clamp(-ray.dot(normal), 0, 1)) ** 5;
          ray.reflect(normal).transformDirection(camera.matrixWorld);
          const { data, width: w, height: h } = optical.image;
          const u =
            Math.floor((0.5 + Math.atan2(ray.z, ray.x) / (2 * Math.PI)) * w) %
            w;
          const v = Math.min(
            h - 1,
            Math.floor(
              (0.5 + Math.asin(T.MathUtils.clamp(ray.y, -1, 1)) / Math.PI) * h,
            ),
          );
          points[offset + 3] = Math.min(
            0.74,
            Math.sqrt(f * data[(v * w + u) * 4]),
          );
          continue;
        }
        const diffuse =
          0.48 + 0.47 * Math.max(0, -0.4 * x + 0.65 * y + 0.58 * z);
        const reflectance = (1 - m.roughness) * (0.46 + 0.42 * m.metalness);
        const key = gaussian((x + 0.36) ** 2 * 27 + (y - 0.54) ** 2 * 60);
        const strip = gaussian((x - 0.42) ** 2 * 135 + (y - 0.44) ** 2 * 9);
        const fill = gaussian((x + 0.66) ** 2 * 110 + (y + 0.22) ** 2 * 7);
        const highlight =
          reflectance *
          (key + strip + fill + 0.38 * (1 - Math.abs(z)) ** 4) *
          Math.max(0, z * 1.3);
        const signal = g.attributes.signal?.array[i] ?? 1;
        points[offset + 3] =
          255 * (base.r * diffuse + highlight + signal * emission.r);
        points[offset + 4] =
          255 * (base.g * diffuse + highlight + signal * emission.g);
        points[offset + 5] =
          255 * (base.b * diffuse + highlight + signal * emission.b);
      }
      const ids = g.index.array;
      for (let k = 0; k < ids.length; k += 3)
        triangle(ids[k] * 6, ids[k + 1] * 6, ids[k + 2] * 6, points, glass);
    }
    let windowMesh;
    scene.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      if (mesh.name === "Eye_Protective_Glass") windowMesh = mesh;
      else if (!mesh.material.transparent) draw(mesh, false);
    });
    if (windowMesh) draw(windowMesh, true);
    ctx.putImageData(frame, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    const shadow = scene.children.find((o) => o.isSprite);
    const projected = pos
      .copy(shadow.position)
      .applyMatrix4(camera.matrixWorldInverse);
    const scale = -focal / projected.z;
    ctx.globalAlpha = shadow.material.opacity;
    ctx.drawImage(
      shadow.material.map.image,
      width / 2 + (projected.x - shadow.scale.x / 2) * scale,
      height / 2 - (projected.y + shadow.scale.y / 2) * scale,
      shadow.scale.x * scale,
      shadow.scale.y * scale,
    );
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  return { info, setSize, render };
}
