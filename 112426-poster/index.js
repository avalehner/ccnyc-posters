import { vertexShader, fragmentShader } from "./shader.js";
import * as THREE from "three";

// ---------- config ----------
const W = 1080,
  H = 1350; // Instagram 4:5 portrait
const TEXT_PITCH = 9; // pixels between particles in the lettering
const DOT_SIZE = 5;
const FIELD_MARGIN = 36; // inset of the expanded circle from the canvas edges
const FIELD_RADIUS = (Math.min(W, H) / 2 - FIELD_MARGIN) / W;
const TEXT_FIELD_RATIO = 0.68; // text width relative to the expanded diameter
const LOOP = 10; // seconds per cycle
const FONT = '"Archivo Black", "Arial Black", sans-serif';

// ---------- text mask ----------
await document.fonts.load(`100px "Archivo Black"`);

function makeMask() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // fit a line of text to a target width
  const line = (txt, y, maxW, maxSize) => {
    let size = maxSize;
    ctx.font = `${size}px ${FONT}`;
    const w = ctx.measureText(txt).width;
    if (w > maxW) size = Math.floor((size * maxW) / w);
    ctx.font = `${size}px ${FONT}`;
    ctx.fillText(txt, W / 2, y);
  };

  const drawText = () => {
    line("CCNYC", 560, 960, 260);
    line("DECEMBER 1ST", 790, 820, 100);
    line("HEX HOUSE 6PM–8PM", 900, 820, 100);
  };
  drawText();

  // Measure actual ink, then redraw at the smaller size before particle sampling.
  const ink = ctx.getImageData(0, 0, W, H).data;
  let left = W,
    right = 0,
    top = H,
    bottom = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (ink[(y * W + x) * 4] > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  const width = Math.max(1, right - left + 1);
  const height = Math.max(1, bottom - top + 1);
  const diameter = FIELD_RADIUS * W * 2;
  // Also fit all four corners inside the circle, with a generous radial inset.
  const scale = Math.min(
    (diameter * TEXT_FIELD_RATIO) / width,
    (diameter * 0.8) / Math.hypot(width, height),
    1,
  );
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-(left + right) / 2, -(top + bottom) / 2);
  ctx.fillStyle = "#fff";
  drawText();
  ctx.restore();

  return ctx.getImageData(0, 0, W, H).data;
}
const mask = makeMask();

// Map occupied text rows into a disk, preserving left-to-right and
// top-to-bottom order so neighboring regions follow coherent paths.
const textRows = [];
for (let y = TEXT_PITCH / 2; y < H; y += TEXT_PITCH) {
  const xs = [];
  for (let x = TEXT_PITCH / 2; x < W; x += TEXT_PITCH) {
    if (mask[(Math.floor(y) * W + Math.floor(x)) * 4] > 200) xs.push(x);
  }
  if (xs.length) textRows.push({ y, xs });
}
const targets = [];
const field = [];
textRows.forEach(({ y, xs }, row) => {
  xs.forEach((x, column) => {
    targets.push(x / W - 0.5, (H / 2 - y) / W, 0);
    // Square-to-disk mapping avoids a dense pileup at the center or poles.
    const u = (2 * (column + 0.5)) / xs.length - 1;
    const v = 1 - (2 * (row + 0.5)) / textRows.length;
    field.push(
      FIELD_RADIUS * u * Math.sqrt(1 - (v * v) / 2),
      FIELD_RADIUS * v * Math.sqrt(1 - (u * u) / 2),
      0,
    );
  });
});
const geo = new THREE.BufferGeometry();
geo.setAttribute(
  "position",
  new THREE.BufferAttribute(new Float32Array(field), 3),
);
geo.setAttribute(
  "aText",
  new THREE.BufferAttribute(new Float32Array(targets), 3),
);

// ---------- shader ----------
const material = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  uniforms: {
    uDotSize: { value: DOT_SIZE },
    uProgress: { value: 0 },
    uRelease: { value: 0 },
    uPhase: { value: 0 },
    uWaveSpread: { value: 0.7 },
    uFieldRadius: { value: FIELD_RADIUS },
    uFoldStrength: { value: 0.65 },
    uDepth: { value: 0.8 },
  },
  vertexShader,
  fragmentShader,
});

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.setClearColor(0x000000, 1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.625, -0.625, -10, 10);
const points = new THREE.Points(geo, material);
points.frustumCulled = false; // positions are computed in the shader
scene.add(points);

// All stages scale with LOOP: 15% field, 30% gather, 25% text, 30% release.
// The shader eases each region separately after its wave delay.
function transitionAt(phase) {
  if (phase < 0.15) return { progress: 0, release: 0 };
  if (phase < 0.45) return { progress: (phase - 0.15) / 0.3, release: 0 };
  if (phase < 0.7) return { progress: 1, release: 0 };
  return { progress: (phase - 0.7) / 0.3, release: 1 };
}

// Override with ?t=5 to preview the text hold with a ten-second loop.
const freeze = new URLSearchParams(location.search).get("t");
const freezeTime = freeze === null ? null : Number(freeze);
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t =
    freezeTime !== null && Number.isFinite(freezeTime)
      ? freezeTime
      : clock.getElapsedTime();
  const cycle = ((t % LOOP) + LOOP) % LOOP;
  const phase = cycle / LOOP;
  const { progress, release } = transitionAt(phase);
  material.uniforms.uProgress.value = progress;
  material.uniforms.uRelease.value = release;
  material.uniforms.uPhase.value = phase * Math.PI * 2;
  renderer.render(scene, camera);
});

// ---------- export ----------
addEventListener("keydown", (e) => {
  if (e.key === "r") {
    const type = MediaRecorder.isTypeSupported("video/mp4")
      ? "video/mp4"
      : "video/webm";
    const rec = new MediaRecorder(renderer.domElement.captureStream(60), {
      mimeType: type,
      videoBitsPerSecond: 20e6,
    });
    const chunks = [];
    rec.ondataavailable = (ev) => chunks.push(ev.data);
    rec.onstop = () => {
      const a = document.createElement("a");
      a.download = "ccnyc." + (type.includes("mp4") ? "mp4" : "webm");
      a.href = URL.createObjectURL(new Blob(chunks, { type }));
      a.click();
    };
    clock.start(); // restart loop so the clip starts with the spread field
    rec.start();
    setTimeout(() => rec.stop(), LOOP * 1000);
  }
});
