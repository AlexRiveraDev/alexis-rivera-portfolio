import assert from "node:assert/strict";
import test from "node:test";
import { optimize } from "svgo";
import sharp from "sharp";

// Exercise Astro's locked image toolchain, including SVGO's scoped overrides.
test("SVGO resolves CSS selectors and Sharp preserves the selected fill", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1">
    <style>g > .pixel:first-child { fill: blue }</style>
    <g><rect class="pixel" width="1" height="1"/>
       <rect class="pixel" x="1" width="1" height="1"/></g>
  </svg>`;
  const { data } = optimize(svg);
  assert.doesNotMatch(data, /<style/);
  const pixels = await sharp(Buffer.from(data)).removeAlpha().raw().toBuffer();
  assert.deepEqual([...pixels], [0, 0, 255, 0, 0, 0]);
});
