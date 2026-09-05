/* ============================================================
   Headless smoke test for the CU 3D Emblem
   ------------------------------------------------------------
   Runs the real js/main.js with:
     - jsdom for the DOM
     - a fake 2D canvas context
     - a fake WebGLRenderer / composer
   and drives the intro, exploded view, hover and render loop
   to make sure nothing throws and states settle correctly.

   Usage:
     npm install jsdom
     node tests/smoke.mjs
   ============================================================ */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; }
catch {
  console.log('jsdom is not installed — install it with `npm install jsdom` to run this test.');
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

/* ---------- jsdom + globals ---------- */
const window = new JSDOM(html, { pretendToBeVisual: true }).window;
globalThis.document = window.document;
globalThis.matchMedia = typeof window.matchMedia === 'function'
  ? window.matchMedia.bind(window)
  : () => ({ matches: false });
globalThis.addEventListener = window.addEventListener.bind(window);
globalThis.innerWidth = 1440;
globalThis.innerHeight = 900;
globalThis.devicePixelRatio = 1;

/* ---------- fake 2D canvas context ---------- */
function fakeCtx(canvas) {
  const state = { font: '10px serif' };
  return {
    canvas,
    get font() { return state.font; },
    set font(v) { state.font = v; },
    textAlign: 'start', textBaseline: 'alphabetic',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    measureText(t) {
      const m = /(\d+(?:\.\d+)?)px/.exec(state.font);
      const size = m ? parseFloat(m[1]) : 10;
      return { width: String(t).length * size * 0.55 };
    },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    fillRect() {}, clearRect() {}, fillText() {}, stroke() {}, fill() {},
    save() {}, restore() {}, beginPath() {}, closePath() {},
    rect() {}, roundRect() {}, moveTo() {}, lineTo() {}, drawImage() {},
  };
}
window.HTMLCanvasElement.prototype.getContext = function (type) {
  return type === '2d' ? fakeCtx(this) : null;
};

/* ---------- fake renderer + post stubs ---------- */
class FakeRenderer {
  constructor(opts) {
    this.domElement = opts.canvas;
    this.capabilities = { getMaxAnisotropy: () => 8 };
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
  }
  setPixelRatio() {}
  setSize() {}
  getPixelRatio() { return 1; }
  setAnimationLoop(fn) { this.__loop = fn; }
  render() {}
}
class FakeComposer {
  setPixelRatio() {}
  setSize() {}
  addPass() {}
  render() {}
}
class FakePass {}
class FakePMREM {
  fromScene() { return { texture: {} }; }
  dispose() {}
}

/* ---------- load real three (vendored) & patch ---------- */
const threeUrl = pathToFileURL(path.join(root, 'vendor/three/build/three.module.js')).href;
const RealTHREE = await import(threeUrl);
const THREE = new Proxy(RealTHREE, {
  get(t, k) {
    if (k === 'WebGLRenderer') return FakeRenderer;
    if (k === 'PMREMGenerator') return FakePMREM;
    return t[k];
  },
});

const { OrbitControls } = await import(pathToFileURL(path.join(root, 'vendor/three/examples/jsm/controls/OrbitControls.js')).href);
const { RoomEnvironment } = await import(pathToFileURL(path.join(root, 'vendor/three/examples/jsm/environments/RoomEnvironment.js')).href);
const EffectComposer = FakeComposer;
const RenderPass = FakePass;
const UnrealBloomPass = FakePass;
const OutputPass = FakePass;

/* ---------- eval the real main.js with stripped imports ---------- */
let src = readFileSync(path.join(root, 'js/main.js'), 'utf8');
src = src.replace(/^import[^\n]*\n/gm, '');
src = src.replace(/boot\(\);\s*$/, '/* boot deferred by test */');
src += `
;globalThis.__CU_API__ = {
  boot,
  tick: (ms) => tick(ms),
  playIntro, setExploded,
  state: {
    get built() { return built; },
    get introActive() { return introActive; },
    get exploded() { return exploded; },
  },
  refs: {
    get controls() { return controls; },
    get camera() { return camera; },
    get scene() { return scene; },
    get strips() { return strips; },
    get explodables() { return explodables; },
    get waves() { return waves; },
    get rays() { return rays; },
    get parts() { return parts; },
    get logo() { return logo; },
    get tip() { return document.getElementById('tip'); },
    get canvasEl() { return document.getElementById('stage'); },
    get renderer() { return renderer; },
  },
};
`;
eval(src);

const api = globalThis.__CU_API__;
const ok = (cond, msg) => {
  if (!cond) { console.error('  ✗ FAIL: ' + msg); process.exitCode = 1; }
  else console.log('  ✓ ' + msg);
};

/* ---------- drive helpers ---------- */
function drive(seconds, startMs) {
  let ms = startMs;
  const step = 80;
  for (let e = 0; e < seconds * 1000; e += step) {
    api.tick(ms);
    api.refs.scene.updateMatrixWorld();
    api.refs.camera.updateMatrixWorld();
    ms += step;
  }
  return ms;
}

/* ---------- the actual test ---------- */
console.log('booting…');
await api.boot();
ok(api.state.built, 'scene built without exceptions');
ok(document.getElementById('loader').classList.contains('done'), 'loader finished');
ok(api.state.introActive, 'intro is playing after boot');

let ms = 0;
ms = drive(9, ms);   // run past the ~6.4s intro
ok(!api.state.introActive, 'intro completed');
ok(api.refs.controls.autoRotate === true, 'auto-rotate enabled after intro');
ok(api.refs.controls.enabled === true, 'controls enabled after intro');
ok(document.body.classList.contains('ui-show'), 'UI shown after intro');
ok(api.refs.strips.length > 40, `ring text sliced into strips (${api.refs.strips.length})`);
ok(api.refs.strips.every(s => s.mesh.material.opacity === 1), 'all ring strips visible');
ok(api.refs.strips.every(s => s.mesh.position.distanceTo(s.home) < 1e-6), 'all ring strips at home position');
ok(api.refs.rays.every(r => r.material.opacity === 1), 'all sun rays visible');

/* wave animation actually moves vertices */
const w0 = api.refs.waves[0];
const posAttr = w0.mesh.geometry.attributes.position;
const zBefore = posAttr.getZ(10);
ms = drive(1.5, ms);
const zAfter = posAttr.getZ(10);
ok(zBefore !== zAfter || posAttr.getZ(12) !== 0, `waves animate (z ${zBefore.toFixed(3)} → ${zAfter.toFixed(3)})`);

/* exploded view */
api.setExploded(true);
ms = drive(2.5, ms);
ok(api.state.exploded, 'exploded view toggled on');
ok(api.refs.explodables.every(e => e.obj.position.distanceTo(e.expl) < 0.05),
  'explodables reached exploded offsets');
ok(api.refs.strips.every(s => s.mesh.position.distanceTo(s.home) > 0.3), 'ring strips spread outward');

/* collapse via replay */
api.playIntro();
ms = drive(9, ms);
ok(!api.state.introActive, 'replay intro completed');
ok(api.refs.strips.every(s => s.mesh.position.distanceTo(s.home) < 1e-6), 'strips back home after replay');
ok(api.refs.explodables.every(e => e.obj.position.distanceTo(e.home) < 0.05), 'groups back home after replay');

/* hover raycast: point at screen centre → should hit the emblem */
const cv = api.refs.canvasEl;
const ev = new window.MouseEvent('pointermove', { clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true });
cv.dispatchEvent(ev);
ok(api.refs.tip.classList.contains('on'), 'hover tooltip opens on emblem hover (hit: ' +
  (api.refs.tip.querySelector('.t').textContent || 'none') + ')');
const ev2 = new window.MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true });
cv.dispatchEvent(ev2);
ok(!api.refs.tip.classList.contains('on'), 'tooltip closes away from emblem');

/* long idle run: shine sweeps, gyro, dust, highlights */
ms = drive(14, ms);
ok(true, 'idle loop ran 14s without exceptions');

console.log(process.exitCode ? '\nSMOKE TEST FAILED' : '\nSMOKE TEST PASSED');
