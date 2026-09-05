# University of Chittagong — 3D Motion Emblem

An interactive **3D motion-graphics rendition of the University of Chittagong
(চট্টগ্রাম বিশ্ববিদ্যালয়) emblem** — the rising sun over the Bay of Bengal,
the hills of Hathazari, and the university name ringing a golden medallion.

> ⚠️ Unofficial fan-made artwork. This is an artistic tribute, not an official
> asset of the University of Chittagong.

![emblem preview](https://img.shields.io/badge/Three.js-r160-blue) ![type](https://img.shields.io/badge/type-static%20site-informational)

## ✨ What's inside

**The 3D emblem**, built procedurally with Three.js:

| Element | Symbolism |
|---|---|
| 🌅 Rising sun + rays | Enlightenment dawning — the light of knowledge |
| 🌊 Animated sea waves | The Bay of Bengal beside the port city |
| ⛰️ Five hill peaks | The green hills of Hathazari cradling the campus |
| 🟡 Gold name ring | চট্টগ্রাম বিশ্ববিদ্যালয় · UNIVERSITY OF CHITTAGONG · Est. 1966 |

**Motion graphics:**

- Cinematic ~6 s intro — the medallion spins in, hills pop up, the sea rolls
  in, the sun rises with a fanning ray burst, and the ring text condenses
  letter-by-letter from outside (Bengali shaping is preserved by slicing the
  *rendered* text bitmap into arc-placed strips)
- Idle state — floating medallion, undulating waves, breathing sun glow,
  counter-rotating gyroscope rings, swirling golden dust, periodic light
  sweeps across the face
- **Exploded view** — the emblem separates into its symbolism with labels
- Hover any part for its meaning (bilingual tooltips)
- Orbit / zoom with damping, auto-rotate toggle, replayable intro,
  `prefers-reduced-motion` support

## 🚀 Run it

Any static file server works:

```bash
python3 -m http.server 8080
# or
npx serve .
```

Then open <http://localhost:8080>. No build step — everything is vanilla JS,
and Three.js r160 is vendored in `vendor/` so there are no CDN dependencies.

## 🧪 Smoke test

A headless integration test drives the real `js/main.js` (jsdom + stubbed
WebGL) through boot, intro, exploded view, replay and hover raycasting:

```bash
npm install jsdom
node tests/smoke.mjs
```

## 📁 Structure

```
index.html            entry page, UI overlay, import map
css/style.css         UI styling (glassmorphism, gold theme)
js/main.js            everything: scene, tween engine, intro, interactions
vendor/three/         Three.js r160 + used addons (vendored)
tests/smoke.mjs       headless smoke test
```

## 🛠 Tech notes

- Three.js r160 (ES modules, import map), `EffectComposer` +
  `UnrealBloomPass` + `OutputPass`, ACES tone mapping
- PBR materials with a `RoomEnvironment` reflection probe for the gold
- Ring text: full-string canvas render → bitmap slices → per-strip 3D
  planes along the arc (keeps Bengali conjuncts intact, enables per-letter
  animation)
- Waves: CPU-displaced parametric grids with recomputed normals
- A ~60-line hand-rolled tween engine powers the intro/explode timelines

---

Made with ❤️ for CU. *Imagine · Lead · Change.*
