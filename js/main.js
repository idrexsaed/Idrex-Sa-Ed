/* ============================================================
   University of Chittagong — 3D Motion Emblem
   ------------------------------------------------------------
   An artistic, interactive 3D rendition of the CU seal:
   the rising sun, the Bay of Bengal, the hills of Hathazari,
   ringed by the university name — with a cinematic intro,
   exploded view, orbit controls and bloom post-processing.

   Unofficial fan tribute. Built with Three.js r160 (vendored).
   ============================================================ */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ------------------------------------------------------------
   0. Constants & state
------------------------------------------------------------ */
const BN_NAME = 'চট্টগ্রাম বিশ্ববিদ্যালয়';
const EN_NAME = 'UNIVERSITY OF CHITTAGONG';
const YEAR = '1966';

const COIN_R = 10;
const RING_TEXT_R = 8.55;
const STRIP_Z = 0.7;
const SUN_Y = 2.45;
const SUN_Z = 1.5;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer, scene, camera, controls, composer;
let nowSec = 0, lastSec = 0, built = false;
let introActive = false, exploded = false, explodeLock = 0;
let nextShine = Infinity;

const tweens = [];
const spin = { x: 0, y: 0 };            // intro spin of the whole logo
let glowBase = 0;                        // sun glow opacity driver
let sunLightBase = 0;                    // sun point-light driver

const camStart = new THREE.Vector3(0, 11, 66);

/* part groups */
const logo = new THREE.Group();
const coinGroup = new THREE.Group();
const stripGroup = new THREE.Group();
const sunGroup = new THREE.Group();
const wavesGroup = new THREE.Group();
const hillsGroup = new THREE.Group();
const gyroGroup = new THREE.Group();

/* element refs (filled by builders) */
let coinMesh, rimMesh, accentMesh, skyMesh, skyMat;
let sunCore, sunGlow, sunGlowMat, sunLight;
const rays = [];
const waves = [];          // { mesh, homeY, w, speed, phase, amp }
const hillsFront = [], hillsBack = [];
let yearPlate, sepL, sepR;
const strips = [];         // { mesh, home, start, expl, center01 }
let gyroA, gyroB;
let dustA, dustB, dustMatA, dustMatB;
let stars;
let shineMesh, shineMat, shineTex;
const labels = [];         // sprites for exploded view
const parts = [];          // hover parts
const hitList = [];        // raycast targets
const explodables = [];    // { obj, home, expl }

/* DOM */
const $ = (s) => document.querySelector(s);
const dom = {
  canvas: $('#stage'), tip: $('#tip'), loader: $('#loader'),
  loadFill: $('#loadFill'), loadStatus: $('#loadStatus'),
  skipHint: $('#skipHint'),
  btnReplay: $('#btnReplay'), btnRotate: $('#btnRotate'), btnExplode: $('#btnExplode'),
};

/* ------------------------------------------------------------
   1. Tiny tween engine
------------------------------------------------------------ */
const Ease = {
  linear: t => t,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  outExpo: t => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};

function tw(at, dur, ease, update, done) {
  tweens.push({ at, dur, ease, update, done });
}
function cancelTweens() { tweens.length = 0; }
function updateTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tn = tweens[i];
    if (now < tn.at) continue;
    const k = Math.min(1, (now - tn.at) / tn.dur);
    tn.update(tn.ease(k), k);
    if (k >= 1) { tweens.splice(i, 1); tn.done && tn.done(); }
  }
}
const smoothstep = (a, b, x) => {
  x = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/* ------------------------------------------------------------
   2. Canvas texture helpers
------------------------------------------------------------ */
function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function srgbTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function drawGoldText(ctx, text, font, x, y) {
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const size = parseInt(font.match(/(\d+)px/)[1], 10);
  const g = ctx.createLinearGradient(0, y - size, 0, y + size * 0.25);
  g.addColorStop(0, '#FFF0C4');
  g.addColorStop(0.45, '#F5C76A');
  g.addColorStop(1, '#D9992F');
  ctx.save();
  ctx.shadowColor = 'rgba(30,14,0,0.6)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
  ctx.restore();
  return ctx.measureText(text).width;
}

function makeSkyTexture() {
  const [c, ctx] = canvas2d(512, 512);
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0.00, '#081E3C');
  sky.addColorStop(0.45, '#0E3A5F');
  sky.addColorStop(0.78, '#155F88');
  sky.addColorStop(1.00, '#1E7FA8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);
  const halo = ctx.createRadialGradient(256, 178, 10, 256, 178, 205);
  halo.addColorStop(0, 'rgba(255,196,110,0.30)');
  halo.addColorStop(0.55, 'rgba(255,180,90,0.10)');
  halo.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);
  const vig = ctx.createRadialGradient(256, 256, 150, 256, 256, 258);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,8,18,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 512);
  return srgbTex(c);
}

function makeDotTexture() {
  const [c, ctx] = canvas2d(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWaveAlphaTexture() {
  const [c, ctx] = canvas2d(256, 8);
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.00, '#000');
  g.addColorStop(0.14, '#000');
  g.addColorStop(0.24, '#fff');
  g.addColorStop(0.76, '#fff');
  g.addColorStop(0.86, '#000');
  g.addColorStop(1.00, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 8);
  return new THREE.CanvasTexture(c);
}

function makeShineBandTexture() {
  const [c, ctx] = canvas2d(256, 16);
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.00, '#000');
  g.addColorStop(0.38, '#000');
  g.addColorStop(0.50, '#fff');
  g.addColorStop(0.62, '#000');
  g.addColorStop(1.00, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 16);
  return new THREE.CanvasTexture(c);
}

function makeLabelSprite(title, sub) {
  const [c, ctx] = canvas2d(760, 280);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 6, 748, 268, 26);
  else ctx.rect(6, 6, 748, 268);
  ctx.fillStyle = 'rgba(5,14,28,0.9)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(242,193,78,0.65)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 76px Cinzel, serif';
  ctx.fillStyle = '#F4D998';
  ctx.fillText(title, 380, 112);
  ctx.font = '600 56px "Noto Serif Bengali", serif';
  ctx.fillStyle = '#CFE2F5';
  ctx.fillText(sub, 380, 208);
  const mat = new THREE.SpriteMaterial({
    map: srgbTex(c), transparent: true, opacity: 0,
    depthTest: false, depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(5.6, 5.6 * 280 / 760, 1);
  sp.renderOrder = 20;
  sp.visible = false;
  return sp;
}

/* ------------------------------------------------------------
   3. Renderer / scene / camera / post
------------------------------------------------------------ */
function initStage() {
  renderer = new THREE.WebGLRenderer({ canvas: dom.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050d1c);
  scene.fog = new THREE.FogExp2(0x050d1c, 0.0052);

  camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 400);
  camera.position.copy(camStart);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 15;
  controls.maxDistance = 90;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI - 0.15;
  controls.autoRotateSpeed = 1.1;
  controls.enabled = false;
  camera.lookAt(controls.target);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new THREE.AmbientLight(0x2a3b52, 0.85));
  const key = new THREE.DirectionalLight(0xffe3b8, 2.4);
  key.position.set(16, 20, 26);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fb0ff, 1.5);
  rim.position.set(-22, -6, -16);
  scene.add(rim);

  composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(devicePixelRatio, 2));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.85, 0.5, 0.8));
  composer.addPass(new OutputPass());

  addEventListener('resize', onResize);
}

/* distance needed to keep the whole medallion in frame */
function fitDistance() {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dv = 13.4 / t;
  const dh = 15.0 / (t * camera.aspect);
  return Math.max(dv, dh);
}
function getCamEnd() {
  return new THREE.Vector3(0, 3.0, fitDistance());
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  const fd = fitDistance();
  controls.maxDistance = Math.max(90, fd * 2.4);
  // if the window got narrower, ease the camera out so nothing clips
  if (built && !introActive) {
    const d = camera.position.distanceTo(controls.target);
    if (d < fd) {
      camera.position.sub(controls.target).setLength(fd).add(controls.target);
    }
  }
}

/* ------------------------------------------------------------
   4. Emblem builders
------------------------------------------------------------ */
function goldMaterial(extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({
    color: 0xd9a93b, metalness: 1.0, roughness: 0.22,
    emissive: 0xffae45, emissiveIntensity: 0.14, envMapIntensity: 1.25,
  }, extra));
}

function buildCoin() {
  const geo = new THREE.CylinderGeometry(COIN_R, COIN_R + 0.12, 1.12, 128, 1, false);
  geo.rotateX(Math.PI / 2);
  coinMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x0e2c4e, metalness: 0.78, roughness: 0.34,
    emissive: 0x0a1830, emissiveIntensity: 0.22, envMapIntensity: 0.9,
  }));
  coinGroup.add(coinMesh);

  rimMesh = new THREE.Mesh(new THREE.TorusGeometry(10.02, 0.46, 28, 160), goldMaterial());
  coinGroup.add(rimMesh);

  accentMesh = new THREE.Mesh(new THREE.TorusGeometry(7.62, 0.055, 12, 140), goldMaterial({ roughness: 0.3 }));
  accentMesh.position.z = 0.6;
  coinGroup.add(accentMesh);

  const skyTex = makeSkyTexture();
  skyMat = new THREE.MeshStandardMaterial({
    map: skyTex, transparent: true, opacity: 0,
    roughness: 0.6, metalness: 0.15, envMapIntensity: 0.55,
    emissive: 0xffffff, emissiveIntensity: 0,
  });
  skyMat.emissiveMap = skyTex; // faint self-light so the sky never goes dead-black
  skyMesh = new THREE.Mesh(new THREE.CircleGeometry(7.55, 96), skyMat);
  skyMesh.position.z = 0.58;
  coinGroup.add(skyMesh);

  logo.add(coinGroup);
  registerExplodable(coinGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.5));
}

function buildSun() {
  sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 48, 32),
    new THREE.MeshStandardMaterial({
      color: 0xffc24d, emissive: 0xff9a2a, emissiveIntensity: 1.55,
      roughness: 0.28, metalness: 0.2,
    })
  );
  sunCore.scale.set(1, 1, 0.62);
  sunCore.position.set(0, SUN_Y, SUN_Z);
  sunGroup.add(sunCore);

  // fan of rays over the horizon
  const RAY_N = 15;
  for (let i = 0; i < RAY_N; i++) {
    const phi = THREE.MathUtils.degToRad(10 + i * (160 / (RAY_N - 1)));
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd98a, emissive: 0xffb347, emissiveIntensity: 0.9,
      metalness: 0.5, roughness: 0.35, transparent: true, opacity: 0,
    });
    const ray = new THREE.Mesh(new THREE.OctahedronGeometry(1), mat);
    ray.scale.set(0.15, 1.05, 0.11);
    ray.position.set(Math.cos(phi) * 2.62, SUN_Y + Math.sin(phi) * 2.62, SUN_Z);
    ray.rotation.z = phi - Math.PI / 2;
    ray.userData.pulse = 0;
    ray.userData.phase = i * 0.42;
    sunGroup.add(ray);
    rays.push(ray);
  }

  // halo sprite
  const [gc, gctx] = canvas2d(256, 256);
  const gg = gctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gg.addColorStop(0.00, 'rgba(255,205,130,0.95)');
  gg.addColorStop(0.22, 'rgba(255,180,95,0.5)');
  gg.addColorStop(0.55, 'rgba(255,160,70,0.14)');
  gg.addColorStop(1.00, 'rgba(255,160,70,0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 256, 256);
  sunGlowMat = new THREE.SpriteMaterial({
    map: srgbTex(gc), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  sunGlow = new THREE.Sprite(sunGlowMat);
  sunGlow.position.set(0, SUN_Y, 3.1);
  sunGlow.scale.set(6.4, 6.4, 1);
  sunGlow.renderOrder = 4;
  sunGroup.add(sunGlow);

  sunLight = new THREE.PointLight(0xffb057, 0, 34, 1.8);
  sunLight.position.set(0, SUN_Y, 3.4);
  sunGroup.add(sunLight);

  logo.add(sunGroup);
  registerExplodable(sunGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.5, 4.8));
}

function buildWaves() {
  const waveAlpha = makeWaveAlphaTexture();
  const rows = [
    { y: -0.35, w: 12.9, z: 0.86, color: 0x2e86c1, speed: 1.35, phase: 0.0, amp: 0.13 },
    { y: -1.50, w: 13.6, z: 0.96, color: 0x1e6fa8, speed: 1.05, phase: 1.9, amp: 0.16 },
    { y: -2.62, w: 12.4, z: 1.06, color: 0x48a9e6, speed: 0.85, phase: 3.7, amp: 0.18 },
  ];
  for (const r of rows) {
    const geo = new THREE.PlaneGeometry(r.w, 1.95, 48, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: r.color, metalness: 0.55, roughness: 0.3,
      emissive: r.color, emissiveIntensity: 0.22,
      transparent: true, opacity: 0, alphaMap: waveAlpha,
      envMapIntensity: 0.85,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, r.y, r.z);
    wavesGroup.add(m);
    waves.push({ mesh: m, homeY: r.y, w: r.w, speed: r.speed, phase: r.phase, amp: r.amp * (reducedMotion ? 0.45 : 1) });
  }
  logo.add(wavesGroup);
  registerExplodable(wavesGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.5, 2.9));
}

function peakShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(0, h);
  s.lineTo(w / 2, 0);
  s.lineTo(-w / 2, 0);
  return s;
}

function buildHills() {
  const frontMat = new THREE.MeshStandardMaterial({
    color: 0xf2f7ff, metalness: 0.18, roughness: 0.48,
    emissive: 0x3a5f8a, emissiveIntensity: 0, envMapIntensity: 0.7,
  });
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x93b7dc, metalness: 0.25, roughness: 0.55,
    emissive: 0x2a4666, emissiveIntensity: 0.12, envMapIntensity: 0.55,
  });

  // five peaks of Hathazari
  const front = [
    { x: -5.00, w: 2.30, h: 2.30 },
    { x: -2.55, w: 2.70, h: 2.90 },
    { x: 0.00, w: 3.20, h: 3.55 },
    { x: 2.55, w: 2.70, h: 2.90 },
    { x: 5.00, w: 2.30, h: 2.30 },
  ];
  for (const p of front) {
    const geo = new THREE.ExtrudeGeometry(peakShape(p.w, p.h), {
      depth: 0.72, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2,
    });
    const m = new THREE.Mesh(geo, frontMat);
    m.position.set(p.x, -5.7, 0.62);
    hillsGroup.add(m);
    hillsFront.push(m);
  }
  // a low foreground ridge rooting the peaks to the rim
  const ridge = new THREE.Mesh(
    new THREE.ExtrudeGeometry(peakShape(7.4, 1.75), { depth: 0.6, bevelEnabled: false }),
    frontMat
  );
  ridge.position.set(0, -6.55, 0.62);
  hillsGroup.add(ridge);
  hillsFront.push(ridge);

  // hazy distant peaks behind
  const back = [
    { x: -3.6, w: 2.9, h: 2.6 },
    { x: 3.6, w: 2.9, h: 2.6 },
  ];
  for (const p of back) {
    const geo = new THREE.ExtrudeGeometry(peakShape(p.w, p.h), { depth: 0.5, bevelEnabled: false });
    const m = new THREE.Mesh(geo, backMat);
    m.position.set(p.x, -4.9, 0.64);
    hillsGroup.add(m);
    hillsBack.push(m);
  }

  // the founding year, engraved on the face of the central peak
  const [yc, yctx] = canvas2d(420, 170);
  yctx.font = '700 108px Cinzel, serif';
  const wpx = yctx.measureText(YEAR).width;
  drawGoldText(yctx, YEAR, '700 108px Cinzel, serif', (420 - wpx) / 2, 128);
  const yearTex = srgbTex(yc);
  yearPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75 * 170 / 420),
    new THREE.MeshStandardMaterial({
      map: yearTex, transparent: true, opacity: 0, depthWrite: false,
      emissive: 0xffc46a, emissiveMap: yearTex, emissiveIntensity: 0.5,
      metalness: 0.55, roughness: 0.4, envMapIntensity: 0.7,
    })
  );
  yearPlate.position.set(0, -3.5, 1.55);
  hillsGroup.add(yearPlate);

  logo.add(hillsGroup);
  registerExplodable(hillsGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1.9, 1.4));
  registerExplodable(yearPlate, new THREE.Vector3(0, -3.5, 1.55), new THREE.Vector3(0, -4.2, 2.4));
}

/* --- ring text: render the full string, then slice the bitmap
       into thin strips placed along the arc. This preserves
       Bengali conjunct shaping AND gives us per-strip
       motion graphics. -------------------------------------- */
function sliceOntoArc(text, font, canvasH, baselineY, worldH, top, padPx) {
  const [mc, mctx] = canvas2d(8, canvasH);
  mctx.font = font;
  const textW = mctx.measureText(text).width;
  mc.width = Math.ceil(textW + padPx * 2);   // resets the canvas — font is re-set by drawGoldText

  drawGoldText(mctx, text, font, padPx, baselineY);

  const scale = worldH / canvasH;
  const swPx = 26;
  const n = Math.max(1, Math.ceil(mc.width / swPx));
  const stripW = swPx * scale;
  const halfAngle = (n * stripW / 2) / RING_TEXT_R;

  for (let i = 0; i < n; i++) {
    const [sc, sctx] = canvas2d(swPx, canvasH);
    sctx.drawImage(mc, i * swPx, 0, swPx, canvasH, 0, 0, swPx, canvasH);
    const tex = srgbTex(sc);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false,
      emissive: 0xffc46a, emissiveMap: tex, emissiveIntensity: 0.5,
      metalness: 0.55, roughness: 0.4, envMapIntensity: 0.7,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(stripW, worldH), mat);
    mesh.renderOrder = 6;

    let px, py, rot, dirX, dirY;
    if (top) {
      const th = -halfAngle + (i + 0.5) * (stripW / RING_TEXT_R);
      px = RING_TEXT_R * Math.sin(th);
      py = RING_TEXT_R * Math.cos(th);
      rot = -th;
      dirX = Math.sin(th); dirY = Math.cos(th);
    } else {
      const g = Math.PI + halfAngle + (i + 0.5) * (stripW / RING_TEXT_R);
      px = RING_TEXT_R * Math.cos(g);
      py = RING_TEXT_R * Math.sin(g);
      rot = g + Math.PI / 2;
      dirX = Math.cos(g); dirY = Math.sin(g);
    }
    mesh.position.set(px, py, STRIP_Z);
    mesh.rotation.z = rot;

    const home = mesh.position.clone();
    const start = home.clone().add(new THREE.Vector3(dirX * 2.8, dirY * 2.8, 1.5));
    const expl = home.clone().add(new THREE.Vector3(dirX * 1.35, dirY * 1.35, 0.55));
    const center01 = Math.abs((i + 0.5) / n - 0.5) * 2;

    stripGroup.add(mesh);
    strips.push({ mesh, home, start, expl, center01 });
  }
}

function buildRingText() {
  sliceOntoArc(BN_NAME, '700 150px "Noto Serif Bengali", serif', 300, 225, 1.68, true, 40);
  sliceOntoArc(EN_NAME, '700 128px Cinzel, serif', 240, 178, 1.30, false, 40);

  const sepGeo = new THREE.OctahedronGeometry(0.24);
  const sepMat = goldMaterial({ roughness: 0.25 });
  sepL = new THREE.Mesh(sepGeo, sepMat);
  sepL.scale.set(1, 1, 0.45);
  sepL.position.set(-RING_TEXT_R, 0, STRIP_Z);
  sepR = new THREE.Mesh(sepGeo, sepMat);
  sepR.scale.set(1, 1, 0.45);
  sepR.position.set(RING_TEXT_R, 0, STRIP_Z);
  stripGroup.add(sepL, sepR);

  logo.add(stripGroup);
  registerExplodable(stripGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.9));
}

function buildGyroscope() {
  gyroA = new THREE.Group();
  gyroA.rotation.x = 1.18;
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(12.4, 0.075, 12, 180), goldMaterial({ roughness: 0.18 }));
  const beadA = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.3, roughness: 0.3 }));
  beadA.position.set(12.4, 0, 0);
  gyroA.add(ringA, beadA);

  gyroB = new THREE.Group();
  gyroB.rotation.x = -1.32;
  gyroB.rotation.y = 0.45;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(13.7, 0.06, 12, 180),
    new THREE.MeshStandardMaterial({
      color: 0x1e6fa8, emissive: 0x37c6d9, emissiveIntensity: 1.25,
      metalness: 0.7, roughness: 0.25,
    }));
  const beadB = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0x9fe6f2, emissive: 0x37c6d9, emissiveIntensity: 1.4, roughness: 0.3 }));
  beadB.position.set(-13.7, 0, 0);
  gyroB.add(ringB, beadB);

  gyroGroup.add(gyroA, gyroB);
  logo.add(gyroGroup);
  registerExplodable(gyroGroup, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1.4));
}

function buildParticles() {
  const dot = makeDotTexture();

  function makeDust(count, color, size, rMin, rSpan) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rMin + rSpan * Math.pow(Math.random(), 0.62);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r * 0.82;
      pos[i * 3 + 2] = (Math.random() - 0.38) * 15;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: dot, color, size, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    return new THREE.Points(g, m);
  }
  dustA = makeDust(650, 0xffcf7e, 0.2, 8.5, 15);
  dustB = makeDust(420, 0x7ec8e3, 0.16, 10.5, 17);
  dustMatA = dustA.material; dustMatB = dustB.material;
  scene.add(dustA, dustB);

  // distant stars
  const N = 750;
  const pos = new Float32Array(N * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    v.randomDirection().multiplyScalar(75 + Math.random() * 70);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({
    map: dot, color: 0x9db8d6, size: 0.85, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  scene.add(stars);
}

function buildShine() {
  shineTex = makeShineBandTexture();
  shineMat = new THREE.MeshBasicMaterial({
    color: 0xffe9c0, alphaMap: shineTex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  shineMesh = new THREE.Mesh(new THREE.CircleGeometry(9.9, 96), shineMat);
  shineMesh.position.z = 2.6;
  shineMesh.renderOrder = 8;
  logo.add(shineMesh);
}

function buildLabels() {
  const defs = [
    { t: 'The Rising Sun', b: 'জ্ঞানের আলো', parent: sunGroup, p: new THREE.Vector3(0, 6.4, 2.6) },
    { t: 'The Bay of Bengal', b: 'বঙ্গোপসাগর', parent: wavesGroup, p: new THREE.Vector3(0, -0.4, 4.9) },
    { t: 'The Hills of Hathazari', b: 'পাহাড়ি চট্টগ্রাম', parent: hillsGroup, p: new THREE.Vector3(0, -2.9, 3.1) },
    { t: 'The Name Ring', b: 'চট্টগ্রাম বিশ্ববিদ্যালয়', parent: stripGroup, p: new THREE.Vector3(6.4, 6.6, 1.1) },
  ];
  for (const d of defs) {
    const sp = makeLabelSprite(d.t, d.b);
    sp.position.copy(d.p);
    d.parent.add(sp);
    labels.push(sp);
  }
}

function registerExplodable(obj, home, expl) {
  explodables.push({ obj, home: home.clone(), expl: expl.clone() });
}

/* ------------------------------------------------------------
   5. Hover parts
------------------------------------------------------------ */
function invisibleHit(geo, parent, pos) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
  m.position.copy(pos);
  m.renderOrder = -1;
  parent.add(m);
  hitList.push(m);
  return m;
}

function registerPart(hit, meshes, name, bn, desc, flatEmissive) {
  for (const m of meshes) {
    const ud = m.userData;
    ud.baseEI = m.material.emissiveIntensity ?? 0;
    ud.pulse = 0;
    ud.flat = ud.baseEI === 0;   // no self-glow → hover adds a flat lift
    if (ud.flat) {
      if (!m.material.emissive) m.material.emissive = new THREE.Color(flatEmissive ?? 0x2e5d8a);
      else if (flatEmissive) m.material.emissive.set(flatEmissive);
    }
  }
  const p = { hit, meshes, name, bn, desc, hl: 0, hlTarget: 0 };
  hit.userData.part = p;
  parts.push(p);
}

function buildHitAreas() {
  const sunHit = invisibleHit(new THREE.SphereGeometry(3.6, 12, 8), sunGroup, new THREE.Vector3(0, SUN_Y, 1.6));
  const waveHit = invisibleHit(new THREE.BoxGeometry(13.4, 3.6, 1.3), wavesGroup, new THREE.Vector3(0, -1.5, 1.0));
  const hillHit = invisibleHit(new THREE.BoxGeometry(12.6, 5.3, 1.8), hillsGroup, new THREE.Vector3(0, -4.6, 1.0));
  const ringHit = invisibleHit(new THREE.RingGeometry(7.25, 9.85, 64), stripGroup, new THREE.Vector3(0, 0, STRIP_Z));
  const cg = new THREE.CylinderGeometry(10.2, 10.2, 1.4, 48);
  cg.rotateX(Math.PI / 2);
  const coinHit = invisibleHit(cg, coinGroup, new THREE.Vector3(0, 0, 0));

  registerPart(sunHit, [sunCore, ...rays], 'The Rising Sun', 'জ্ঞানের উদয়',
    'Enlightenment dawning — the light of knowledge rising over Chattogram.');
  registerPart(waveHit, waves.map(w => w.mesh), 'The Bay of Bengal', 'বঙ্গোপসাগর',
    'The sea beside the port city — a spirit of exploration and trade.');
  registerPart(hillHit, [...hillsFront, ...hillsBack], 'The Hills of Hathazari', 'পাহাড়ি চট্টগ্রাম',
    'Peaks for the green hills that cradle the campus, 22 km north of the city.');
  registerPart(ringHit, strips.map(s => s.mesh), 'The Name Ring', 'চট্টগ্রাম বিশ্ববিদ্যালয়',
    'University of Chittagong · Established 1966.');
  registerPart(coinHit, [coinMesh, rimMesh, accentMesh, skyMesh], 'The Seal', 'প্রতীক',
    'An artistic 3D tribute in gold and Chattogram blue.', 0x223c5e);
}

/* ------------------------------------------------------------
   6. Intro sequence
------------------------------------------------------------ */
function setControlsEnabled(on) {
  controls.enabled = on;
  if (on) controls.update();
}

function clearHover() {
  if (hovered) { hovered.hlTarget = 0; hovered = null; }
  dom.tip.classList.remove('on');
  dom.canvas.classList.remove('hovering');
}

function playIntro() {
  cancelTweens();
  if (exploded) collapseExplode();
  clearHover();
  hideUI();
  dom.skipHint.classList.remove('hidden');
  dom.skipHint.classList.add('visible');
  introActive = true;
  setControlsEnabled(false);
  controls.autoRotate = false;
  nextShine = Infinity;

  // --- reset every part to its pre-intro state ---
  spin.x = -0.5; spin.y = -Math.PI * 2.35;
  logo.rotation.set(spin.x, spin.y, 0);
  coinGroup.scale.setScalar(0.72);
  rimMesh.scale.setScalar(0.001);
  accentMesh.scale.setScalar(0.001);
  skyMat.transparent = true; skyMat.opacity = 0;
  skyMesh.scale.setScalar(0.4);
  hillsFront.concat(hillsBack).forEach(h => h.scale.set(1, 0.001, 1));
  yearPlate.scale.setScalar(0.6);
  yearPlate.material.opacity = 0;
  waves.forEach(w => { w.mesh.position.y = w.homeY - 3; w.mesh.material.opacity = 0; });
  sunCore.scale.setScalar(0.001);
  sunGlowMat.opacity = 0; glowBase = 0; sunLightBase = 0;
  rays.forEach(r => { r.scale.set(0.001, 0.001, 0.001); r.material.opacity = 0; });
  strips.forEach(s => { s.mesh.position.copy(s.start); s.mesh.material.opacity = 0; });
  sepL.scale.set(0.001, 0.001, 0.001); sepR.scale.set(0.001, 0.001, 0.001);
  gyroGroup.scale.setScalar(0.001);
  dustMatA.opacity = 0; dustMatB.opacity = 0;
  shineMat.opacity = 0;
  camera.position.copy(camStart);
  camera.lookAt(controls.target);

  const T = nowSec + 0.2;
  const cEnd = getCamEnd();

  // camera dolly
  tw(T, 3.1, Ease.outExpo, k => {
    camera.position.lerpVectors(camStart, cEnd, k);
    camera.lookAt(controls.target);
  });
  // medallion spins in
  tw(T + 0.15, 1.7, Ease.outExpo, k => coinGroup.scale.setScalar(0.72 + 0.28 * k));
  tw(T + 0.15, 2.35, Ease.outExpo, k => { spin.y = -Math.PI * 2.35 * (1 - k); });
  tw(T + 0.15, 2.35, Ease.outExpo, k => { spin.x = -0.5 * (1 - k); });
  // gold rim
  tw(T + 1.05, 0.95, Ease.outBack, k => {
    rimMesh.scale.setScalar(Math.max(0.001, k));
    accentMesh.scale.setScalar(Math.max(0.001, k));
  });
  // sky
  tw(T + 1.35, 0.95, Ease.outCubic, k => {
    skyMat.opacity = k;
    skyMesh.scale.setScalar(0.4 + 0.6 * k);
  });
  // hills rise
  hillsBack.forEach((h, i) => tw(T + 1.75 + i * 0.12, 0.75, Ease.outBack, k => h.scale.y = Math.max(0.001, k)));
  hillsFront.forEach((h, i) => tw(T + 2.05 + i * 0.12, 0.8, Ease.outBack, k => h.scale.y = Math.max(0.001, k)));
  // founding year
  tw(T + 2.65, 0.8, Ease.outBack, k => {
    yearPlate.scale.setScalar(0.6 + 0.4 * k);
    yearPlate.material.opacity = k;
  });
  // the sea rolls in
  waves.forEach((w, i) => tw(T + 2.4 + i * 0.16, 0.9, Ease.outCubic, k => {
    w.mesh.position.y = w.homeY - 3 * (1 - k);
    w.mesh.material.opacity = k;
  }));
  // the sun rises
  tw(T + 3.1, 1.0, Ease.outBack, k => {
    const s = Math.max(0.001, k);
    sunCore.scale.set(s, s, 0.62 * s);
    sunLightBase = 3.3 * k;
  });
  tw(T + 3.1, 1.3, Ease.outCubic, k => { glowBase = 0.9 * k; });
  // rays fan out
  rays.forEach((r, i) => tw(T + 3.35 + i * 0.05, 0.7, Ease.outBack, k => {
    const s = Math.max(0.001, k);
    r.scale.set(0.15 * s, 1.05 * s, 0.11 * s);
    r.material.opacity = k;
  }));
  // ring text condenses from outside
  strips.forEach(s => tw(T + 4.0 + s.center01 * 0.75, 0.9, Ease.outCubic, k => {
    s.mesh.position.lerpVectors(s.start, s.home, k);
    s.mesh.material.opacity = k;
  }));
  // separators
  [sepL, sepR].forEach((s, i) => tw(T + 4.75 + i * 0.12, 0.7, Ease.outBack, k => {
    const v = Math.max(0.001, k);
    s.scale.set(v, v, 0.45 * v);
  }));
  // gyroscope rings unfold
  tw(T + 4.95, 1.0, Ease.outBack, k => gyroGroup.scale.setScalar(Math.max(0.001, k)));
  // golden dust
  tw(T + 5.15, 1.4, Ease.outCubic, k => {
    dustMatA.opacity = 0.9 * k;
    dustMatB.opacity = 0.75 * k;
  });
  // endcap
  tw(T + 6.15, 0.01, Ease.linear, () => {}, onIntroDone);
}

function onIntroDone() {
  if (!introActive) return;
  introActive = false;

  // finalize every state (idempotent — also covers skipped tweens)
  coinGroup.scale.setScalar(1);
  spin.x = 0; spin.y = 0;
  rimMesh.scale.setScalar(1); accentMesh.scale.setScalar(1);
  skyMat.opacity = 1; skyMat.transparent = false; skyMesh.scale.setScalar(1);
  hillsFront.concat(hillsBack).forEach(h => h.scale.set(1, 1, 1));
  yearPlate.scale.setScalar(1); yearPlate.material.opacity = 1;
  waves.forEach(w => { w.mesh.position.y = w.homeY; w.mesh.material.opacity = 1; });
  sunCore.scale.set(1, 1, 0.62); sunLightBase = 3.3; glowBase = 0.9;
  rays.forEach(r => { r.scale.set(0.15, 1.05, 0.11); r.material.opacity = 1; });
  strips.forEach(s => { s.mesh.position.copy(s.home); s.mesh.material.opacity = 1; });
  sepL.scale.set(1, 1, 0.45); sepR.scale.set(1, 1, 0.45);
  gyroGroup.scale.setScalar(1);
  dustMatA.opacity = 0.9; dustMatB.opacity = 0.75;
  camera.position.copy(getCamEnd());
  camera.lookAt(controls.target);

  setControlsEnabled(true);
  controls.autoRotate = !reducedMotion;
  syncRotateButton();
  showUI();
  dom.skipHint.classList.remove('visible');
  dom.skipHint.classList.add('hidden');
  nextShine = nowSec + 2.5;
}

function skipIntro() {
  if (!introActive) return;
  cancelTweens();
  onIntroDone();
}

/* ------------------------------------------------------------
   7. Exploded view
------------------------------------------------------------ */
function setExploded(on) {
  if (introActive || nowSec < explodeLock) return;
  explodeLock = nowSec + 1.25;
  exploded = on;
  dom.btnExplode.classList.toggle('active', on);

  for (const e of explodables) {
    const from = e.obj.position.clone();
    const to = on ? e.expl : e.home;
    tw(nowSec, 1.15, Ease.inOutCubic, k => e.obj.position.lerpVectors(from, to, k));
  }
  for (const s of strips) {
    const from = s.mesh.position.clone();
    const to = on ? s.expl : s.home;
    tw(nowSec, 1.15, Ease.inOutCubic, k => s.mesh.position.lerpVectors(from, to, k));
  }
  const gs = gyroGroup.scale.x;
  tw(nowSec, 1.15, Ease.inOutCubic, k => gyroGroup.scale.setScalar(THREE.MathUtils.lerp(gs, on ? 1.16 : 1, k)));

  for (const l of labels) {
    if (on) l.visible = true;
    tw(nowSec + (on ? 0.45 : 0), 0.6, Ease.outCubic, k => {
      l.material.opacity = on ? k : 1 - k;
    }, () => { if (!on) l.visible = false; });
  }
}

function collapseExplode() {
  for (const e of explodables) e.obj.position.copy(e.home);
  for (const s of strips) s.mesh.position.copy(s.home);
  gyroGroup.scale.setScalar(1);
  for (const l of labels) { l.visible = false; l.material.opacity = 0; }
  exploded = false;
  dom.btnExplode.classList.remove('active');
}

/* ------------------------------------------------------------
   8. Pointer: hover tooltip + skip
------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let hovered = null;

function onPointerMove(e) {
  if (!built || introActive) return;
  ndc.x = (e.clientX / innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(hitList, false);
  const p = hits.length ? hits[0].object.userData.part : null;

  if (p !== hovered) {
    if (hovered) hovered.hlTarget = 0;
    hovered = p;
    if (p) {
      p.hlTarget = 1;
      dom.tip.querySelector('.t').textContent = p.name;
      dom.tip.querySelector('.b').textContent = p.bn;
      dom.tip.querySelector('.d').textContent = p.desc;
      dom.tip.classList.add('on');
      dom.canvas.classList.add('hovering');
    } else {
      dom.tip.classList.remove('on');
      dom.canvas.classList.remove('hovering');
    }
  }
  if (hovered) {
    const x = Math.min(innerWidth - 290, e.clientX + 18);
    const y = Math.max(12, e.clientY - 20);
    dom.tip.style.left = x + 'px';
    dom.tip.style.top = (y - 110) + 'px';
  }
}

/* ------------------------------------------------------------
   9. Idle animation + render loop
------------------------------------------------------------ */
function updateWaves(t) {
  for (const w of waves) {
    const pos = w.mesh.geometry.attributes.position;
    const half = w.w / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const env = 1 - smoothstep(0.76, 1, Math.abs(x) / half);
      const h = (w.amp * Math.sin(3.1 * x + t * w.speed + w.phase)
        + w.amp * 0.55 * Math.sin(1.7 * y - t * 0.8 + w.phase * 2)) * env;
      pos.setZ(i, h);
    }
    pos.needsUpdate = true;
    w.mesh.geometry.computeVertexNormals();
  }
}

function applyHighlights(dt) {
  for (const p of parts) {
    p.hl += (p.hlTarget - p.hl) * Math.min(1, dt * 10);
    if (p.hl < 0.001 && p.hlTarget === 0) continue;
    for (const m of p.meshes) {
      const ud = m.userData;
      if (ud.flat) {
        m.material.emissiveIntensity = p.hl * 0.5;
      } else {
        m.material.emissiveIntensity = (ud.baseEI + (ud.pulse || 0)) * (1 + p.hl * 1.15);
      }
    }
  }
}

function runShine() {
  shineTex.offset.x = -1;
  tw(nowSec, 0.18, Ease.outCubic, k => { shineMat.opacity = 0.4 * k; });
  tw(nowSec + 0.18, 1.25, Ease.inOutCubic, k => { shineTex.offset.x = -1 + 2 * k; });
  tw(nowSec + 1.43, 0.35, Ease.outCubic, k => { shineMat.opacity = 0.4 * (1 - k); });
}

function tick(timeMs) {
  const t = timeMs / 1000;
  const dt = Math.min(0.05, (t - lastSec) || 0.016);
  nowSec = t; lastSec = t;

  updateTweens(t);

  if (built) {
    // gentle float of the whole emblem
    logo.position.y = Math.sin(t * 0.7) * 0.32;
    logo.rotation.y = spin.y;
    logo.rotation.x = spin.x + Math.sin(t * 0.31) * 0.028;
    logo.rotation.z = Math.sin(t * 0.42) * 0.02;

    updateWaves(t);

    // sun breathing
    sunGlowMat.opacity = glowBase * (0.8 + 0.2 * Math.sin(t * 1.7));
    sunGlow.scale.setScalar(6.4 + 0.45 * Math.sin(t * 1.7));
    sunLight.intensity = sunLightBase * (0.85 + 0.15 * Math.sin(t * 1.3 + 1));
    sunCore.userData.pulse = 0.18 * Math.sin(t * 1.9);
    for (let i = 0; i < rays.length; i++) {
      rays[i].userData.pulse = 0.3 + 0.3 * Math.sin(t * 2.1 + rays[i].userData.phase);
    }

    // gyroscope
    gyroA.rotation.z += dt * 0.4;
    gyroB.rotation.z -= dt * 0.3;
    gyroGroup.rotation.y += dt * 0.05;

    // ambient swirls
    dustA.rotation.y += dt * 0.05;
    dustB.rotation.y -= dt * 0.037;
    stars.rotation.y += dt * 0.006;

    applyHighlights(dt);

    if (!introActive && t > nextShine) {
      runShine();
      nextShine = t + 7.5 + Math.random() * 3.5;
    }
  }

  if (!introActive && controls.enabled) controls.update();
  composer.render();
}

/* ------------------------------------------------------------
   10. UI wiring
------------------------------------------------------------ */
function showUI() { document.body.classList.add('ui-show'); }
function hideUI() { document.body.classList.remove('ui-show'); }
function syncRotateButton() {
  dom.btnRotate.classList.toggle('active', controls.autoRotate);
}

function wireUI() {
  dom.btnReplay.addEventListener('click', () => playIntro());
  dom.btnRotate.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    syncRotateButton();
  });
  dom.btnExplode.addEventListener('click', () => setExploded(!exploded));

  dom.canvas.addEventListener('pointermove', onPointerMove);
  dom.canvas.addEventListener('pointerdown', () => { if (introActive) skipIntro(); });
  dom.canvas.addEventListener('pointerleave', clearHover);

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && introActive) skipIntro();
  });
}

/* ------------------------------------------------------------
   11. Boot
------------------------------------------------------------ */
async function ensureFonts() {
  try {
    const jobs = [
      document.fonts.load('700 150px "Noto Serif Bengali"', BN_NAME),
      document.fonts.load('700 128px Cinzel', EN_NAME + ' ' + YEAR),
    ];
    await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 3500))]);
  } catch (e) { /* fall back to system serif */ }
}

function setLoad(pct, msg) {
  dom.loadFill.style.width = pct + '%';
  if (msg) dom.loadStatus.textContent = msg;
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function boot() {
  try {
    initStage();
    renderer.setAnimationLoop(tick);

    setLoad(30, 'Loading typefaces…');
    await ensureFonts();

    setLoad(58, 'Minting the medallion…');
    await wait(160);
    buildCoin();
    buildSun();
    buildWaves();
    buildHills();
    buildRingText();
    buildGyroscope();
    buildParticles();
    buildShine();
    buildLabels();
    buildHitAreas();
    scene.add(logo);
    built = true;

    setLoad(86, 'Raising the sun…');
    await wait(220);
    setLoad(100, 'Welcome');
    await wait(420);

    dom.loader.classList.add('done');
    await wait(500);

    if (reducedMotion) {
      // jump straight to the finished emblem, calm motion
      introActive = true;
      onIntroDone();
      controls.autoRotate = false;
      syncRotateButton();
    } else {
      playIntro();
    }
  } catch (err) {
    console.error(err);
    dom.loadStatus.textContent = 'Something went wrong initializing WebGL — ' + err.message;
  }
}

wireUI();
boot();
