// The technology ball. One particle orb sits behind the whole page and takes
// a different technical form in each section (circuit core, geodesic lattice,
// data rings, neural net, strata, wave sphere, helix, dotted globe, signal).
// In the Events section the globe is a real dotted world map with Bristol and
// Muscat pinned and joined by an arc that data packets travel along; the same
// pins and route sit on the circuit ball in the hero, from the first screen.
// Moving between sections, the particles spin out into a vortex and rebuild
// into the next form from the top down, while the orb glides across the screen
// and the page colours shift with it.
import * as THREE from 'three';
import { LAND } from './land.js';
import { PLACES } from './data.js';

const canvas = document.getElementById('orb-canvas');
const backdrop = document.getElementById('backdrop');
const main = document.getElementById('main');
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutBack = (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

// ---------------------------------------------------------------------------
// one state per section, in page order
// bg: page gradient (top, middle, bottom). c1/c2: orb colours. place: x, y, radius
// as fractions of the viewport (radius relative to its height). pins: the
// Bristol and Muscat pins and route show in this state; the number is how far
// they are lightened toward white so they read against the ball's colour.
const STATES = [
  { id: 'top',         shape: 'core',    bg: ['#f8f7f3', '#eceff3', '#dde3ec'], c1: '#ef5a4c', c2: '#f8a982', spark: '#fff6ea', glow: '#ff9878', body: 1.0,  trace: 0.95, pins: 0.78 },
  { id: 'projects',    shape: 'lattice', bg: ['#f7f6f3', '#eeedf0', '#e2e3eb'], c1: '#e64c4f', c2: '#f59bb0', spark: '#fff2f2', glow: '#ff8f8f', body: 0.56, trace: 0.7,  place: [0.84, 0.36, 0.27] },
  { id: 'experience',  shape: 'rings',   bg: ['#f7f6f4', '#efedef', '#e5e2e9'], c1: '#dc4f7e', c2: '#f6a37f', spark: '#fff4f6', glow: '#f79ab4', body: 0.5,  trace: 0.7,  place: [0.88, 0.58, 0.3] },
  { id: 'skills',      shape: 'neural',  bg: ['#f4f4f8', '#e9e9f2', '#dfe0ee'], c1: '#5a3fdc', c2: '#8fa6f0', spark: '#f4f1ff', glow: '#8c7cf2', body: 0.4,  trace: 0.8,  place: [0.83, 0.66, 0.27] },
  { id: 'education',   shape: 'strata',  bg: ['#f3f5f8', '#e7ecf2', '#dce3ed'], c1: '#4364df', c2: '#a7c4f4', spark: '#f2f7ff', glow: '#8fb0f4', body: 0.66, trace: 0.7,  place: [0.86, 0.4, 0.28] },
  { id: 'development', shape: 'wave',    bg: ['#f6f6f4', '#edeef0', '#e2e5ec'], c1: '#ec6552', c2: '#c4a0f2', spark: '#fff5f0', glow: '#f3a0a0', body: 0.8,  trace: 0.6,  place: [0.9, 0.6, 0.32] },
  { id: 'leadership',  shape: 'helix',   bg: ['#f5f4f8', '#ebe9f1', '#e1dfec'], c1: '#6a4be0', c2: '#f07a8a', spark: '#fbf3ff', glow: '#b08cf0', body: 0.52, trace: 0.8,  place: [0.85, 0.38, 0.28] },
  { id: 'offscreen',   shape: 'globe',   bg: ['#f3f5f8', '#e8ecf2', '#dee4ee'], c1: '#3d63da', c2: '#8db8f2', spark: '#f4f9ff', glow: '#8fb6f6', body: 0.96, trace: 0.35, pins: 0, place: [0.78, 0.35, 0.26] },
  { id: 'contact',     shape: 'signal',  bg: ['#f8f7f3', '#eceef3', '#dfe3ec'], c1: '#e5483a', c2: '#7b5ce6', spark: '#fff3ea', glow: '#ff8c76', body: 0.74, trace: 0.9,  place: [0.84, 0.48, 0.28] },
];

// ---------------------------------------------------------------------------
// shapes: every shape is N points, roughly inside a unit ball (the orb body is r=1)
let seed = 20261118;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash2 = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;
const randDir = (o = new THREE.Vector3()) => {
  const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return o.set(s * Math.cos(a), u, s * Math.sin(a));
};
const fromPolar = (th, ph, r, o = new THREE.Vector3()) =>
  o.set(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph));

// latitude/longitude (degrees) to a point on a sphere; longitude 0 faces the camera
const D2R = Math.PI / 180;
const toVec = (lat, lon, r = 1, o = new THREE.Vector3()) =>
  o.set(Math.cos(lat * D2R) * Math.sin(lon * D2R) * r, Math.sin(lat * D2R) * r, Math.cos(lat * D2R) * Math.cos(lon * D2R) * r);

function buildShapes(N) {
  const out = {};
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const make = (fn) => { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) { fn(v, i); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } return a; };

  // loose dust, used for the intro
  out.dust = make((p) => randDir(p).multiplyScalar(2.6 + rand() * 2.4));

  // circuit core: traces along latitude/longitude runs, solder nodes, and flares
  const flares = Array.from({ length: 16 }, () => randDir());
  out.core = make((p) => {
    const r = rand();
    if (r < 0.56) {
      for (let k = 0; k < 30; k++) {
        if (rand() < 0.5) {
          const j = Math.floor(rand() * 16), seg = Math.floor(rand() * 24);
          if (hash2(j, seg) < 0.4) continue;
          fromPolar(((j + 0.5) / 16) * Math.PI, ((seg + rand()) / 24) * Math.PI * 2, 1.016, p); return;
        }
        const j = Math.floor(rand() * 32), seg = Math.floor(rand() * 12);
        if (hash2(j + 100, seg) < 0.45) continue;
        fromPolar(((seg + rand()) / 12) * Math.PI, (j / 32) * Math.PI * 2, 1.016, p); return;
      }
      randDir(p).multiplyScalar(1.016);
    } else if (r < 0.68) {
      const j = Math.floor(rand() * 16), k = Math.floor(rand() * 32);
      fromPolar(((j + 0.5) / 16) * Math.PI, (k / 32) * Math.PI * 2, 1.02, p).add(w.set(gauss(), gauss(), gauss()).multiplyScalar(0.012));
    } else {
      const f = flares[Math.floor(rand() * flares.length)];
      p.copy(f).add(randDir(w).multiplyScalar(0.38)).normalize().multiplyScalar(1.05 + Math.pow(rand(), 2.3) * 0.9);
    }
  });

  // geodesic lattice: points along the edges of a subdivided icosahedron
  {
    const ico = new THREE.IcosahedronGeometry(1, 2).getAttribute('position');
    const tri = ico.count / 3;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    out.lattice = make((p) => {
      const t = Math.floor(rand() * tri) * 3, e = Math.floor(rand() * 3);
      a.fromBufferAttribute(ico, t + e); b.fromBufferAttribute(ico, t + ((e + 1) % 3));
      if (rand() < 0.14) { p.copy(a).normalize().multiplyScalar(1.28).add(w.set(gauss(), gauss(), gauss()).multiplyScalar(0.018)); return; }
      p.copy(a).lerp(b, rand()).normalize().multiplyScalar(1.28);
    });
  }

  // gyroscope: three tilted data rings, an inner sphere and bright "electrons"
  {
    const rings = [
      { r: 1.42, e: new THREE.Euler(1.25, 0, 0.3) },
      { r: 1.26, e: new THREE.Euler(0.25, 0, 1.15) },
      { r: 1.12, e: new THREE.Euler(-0.65, 0.95, 0) },
    ];
    const electrons = Array.from({ length: 9 }, (_, k) => ({ ring: rings[k % 3], a: rand() * Math.PI * 2 }));
    out.rings = make((p) => {
      const r = rand();
      if (r < 0.62) {
        const ring = rings[Math.floor(rand() * 3)], a = rand() * Math.PI * 2, rr = ring.r + gauss() * 0.014;
        p.set(Math.cos(a) * rr, gauss() * 0.01, Math.sin(a) * rr).applyEuler(ring.e);
      } else if (r < 0.86) {
        randDir(p).multiplyScalar(0.64);
      } else {
        const el = electrons[Math.floor(rand() * electrons.length)];
        p.set(Math.cos(el.a) * el.ring.r, 0, Math.sin(el.a) * el.ring.r).applyEuler(el.ring.e)
          .add(w.set(gauss(), gauss(), gauss()).multiplyScalar(0.035));
      }
    });
  }

  // neural net: nodes on two shells joined by arcs to their nearest neighbours
  {
    const nodes = [];
    for (let k = 0; k < 66; k++) nodes.push(randDir().multiplyScalar(1.28));
    for (let k = 0; k < 14; k++) nodes.push(randDir().multiplyScalar(0.62));
    const edges = [];
    nodes.forEach((n, i) => {
      nodes.map((m, j) => [j, n.distanceToSquared(m)]).filter(([j]) => j !== i)
        .sort((x, y) => x[1] - y[1]).slice(0, 3).forEach(([j]) => edges.push([i, j]));
    });
    out.neural = make((p) => {
      if (rand() < 0.3) { p.copy(nodes[Math.floor(rand() * nodes.length)]).add(w.set(gauss(), gauss(), gauss()).multiplyScalar(0.03)); return; }
      const [i, j] = edges[Math.floor(rand() * edges.length)], t = rand();
      const len = lerp(nodes[i].length(), nodes[j].length(), t) * (1 + 0.06 * Math.sin(Math.PI * t));
      p.copy(nodes[i]).lerp(nodes[j], t).normalize().multiplyScalar(len);
    });
  }

  // strata: a sphere sliced into dashed horizontal layers
  out.strata = make((p) => {
    for (let k = 0; k < 30; k++) {
      const layer = Math.floor(rand() * 22), y = -0.95 + (1.9 * layer) / 21;
      const a = rand() * Math.PI * 2, f = (a / (Math.PI * 2)) * (10 + (layer % 4) * 3) + layer * 0.37;
      if (f - Math.floor(f) > 0.72) continue;
      const rr = Math.sqrt(1 - y * y) * 1.18;
      p.set(Math.cos(a) * rr, y * 1.18, Math.sin(a) * rr).add(w.set(0, gauss() * 0.006, 0)); return;
    }
    randDir(p).multiplyScalar(1.18);
  });

  // wave sphere: flowing bands across the surface
  out.wave = make((p) => {
    for (let k = 0; k < 30; k++) {
      randDir(p);
      const lat = Math.asin(p.y), lon = Math.atan2(p.z, p.x);
      if (Math.sin(lat * 11 + Math.sin(lon * 3) * 1.7) < 0.3) continue;
      p.multiplyScalar(1.14 * (1 + 0.045 * Math.sin(lon * 4 + lat * 3))); return;
    }
    p.multiplyScalar(1.14);
  });

  // helix: three strands spiralling pole to pole, with rungs and faint dust
  {
    const strand = (t, s, o) => fromPolar(0.06 + t * (Math.PI - 0.12), t * Math.PI * 7 + (s * Math.PI * 2) / 3, 1.22, o);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    out.helix = make((p) => {
      const r = rand();
      if (r < 0.62) strand(rand(), Math.floor(rand() * 3), p).add(w.set(gauss(), gauss(), gauss()).multiplyScalar(0.016));
      else if (r < 0.84) {
        const t = Math.floor(rand() * 44) / 43, s = Math.floor(rand() * 3);
        strand(t, s, a); strand(t, (s + 1) % 3, b); p.copy(a).lerp(b, rand());
      } else randDir(p).multiplyScalar(1.22 + gauss() * 0.05);
    });
  }

  // dotted globe: the real coastlines as an even dot grid (see land.js);
  // when there are more particles than dots, the spares sit a hair beside a dot
  {
    const dots = [];
    for (const [lat, lons] of LAND) for (const lon of lons) dots.push(lat, lon);
    const nd = dots.length / 2;
    let last = -1;
    out.globe = make((p, i) => {
      const k = Math.floor((i * nd) / N), j = k === last ? 0.32 : 0;
      last = k;
      toVec(dots[k * 2] + gauss() * j, dots[k * 2 + 1] + gauss() * j, 1.014, p);
    });
  }

  // signal: a beacon with broadcast rings around its equator
  out.signal = make((p) => {
    if (rand() < 0.36) { randDir(p).multiplyScalar(1.012); return; }
    const k = Math.floor(rand() * 5), a = rand() * Math.PI * 2, rr = 1.18 + k * 0.14 + gauss() * 0.012;
    p.set(Math.cos(a) * rr, gauss() * 0.012 + (k % 2 ? 0.02 : -0.02), Math.sin(a) * rr);
  });

  return out;
}

// ---------------------------------------------------------------------------
const col = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace); // keep raw sRGB numbers
const mixHex = (a, b, t) => col(a).lerp(col(b), t);
const css = (c) => `rgb(${Math.round(c.r * 255)} ${Math.round(c.g * 255)} ${Math.round(c.b * 255)})`;

function softwareGL(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return /swiftshader|llvmpipe|software|basic render/i.test(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
  } catch { return false; }
}

// The text halo colour goes straight onto the few elements that use it.
// Setting it on <html> made the browser restyle the whole page on every
// frame of a section hand-over.
let haloEls = null, lastHalo = '';
const setHalo = (v) => {
  if (v === lastHalo) return;
  lastHalo = v;
  if (!haloEls) haloEls = [...document.querySelectorAll('.sec-path, .sec-head h2, .sec-lede, .sub-h, .hero-copy')];
  for (const el of haloEls) el.style.setProperty('--halo', v);
};

// page colours follow the scroll even without WebGL
let paintBackdrop = () => {};

// ---------------------------------------------------------------------------
// Bristol ⇄ Muscat, on the Events globe: a pin on each city, the great-circle
// route between them with data packets travelling both ways, and ./bristol and
// ./muscat labels that turn the globe to the city and open a card about it.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clockIn = (tz) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date()); } catch { return ''; } };

function makeGeo(spin) {
  const group = new THREE.Group();
  group.visible = false;
  spin.add(group);
  const fades = []; // [material, full opacity]
  const fade = (m, o) => { m.transparent = true; m.depthWrite = false; m.opacity = 0; fades.push([m, o]); return m; };
  const tints = []; // [material, own colour]: lightened on the coral hero ball

  // pins: a stem, a head, and a ring pulsing on the ground
  const pins = PLACES.map((c, k) => {
    const color = col(c.color), base = toVec(c.lat, c.lon, 1.016), top = toVec(c.lat, c.lon, 1.2);
    const stem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([base, top]), fade(new THREE.LineBasicMaterial({ color }), 0.9));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 14), fade(new THREE.MeshBasicMaterial({ color }), 1));
    head.position.copy(top);
    const ringMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false, opacity: 0 });
    for (const m of [stem.material, head.material, ringMat]) tints.push([m, color.clone()]);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.04, 48), ringMat);
    ring.position.copy(base); ring.lookAt(base.clone().multiplyScalar(2));
    group.add(stem, head, ring);
    return { c, head, ring, ringMat, top, hover: 0, phase: k * 0.5, el: null, w: 0, shown: -1, vis: true };
  });

  // the route: a great-circle arc lifted off the surface
  const [P1, P2] = PLACES;
  const A = toVec(P1.lat, P1.lon), B = toVec(P2.lat, P2.lon), omega = A.angleTo(B), so = Math.sin(omega);
  const arcAt = (t, o = new THREE.Vector3()) =>
    o.copy(A).multiplyScalar(Math.sin((1 - t) * omega) / so).addScaledVector(B, Math.sin(t * omega) / so)
      .multiplyScalar(1.016 + 0.36 * Math.sin(Math.PI * t));
  const cA = col(P1.color), cB = col(P2.color), white = new THREE.Color(1, 1, 1);
  const dotMat = new THREE.ShaderMaterial({
    uniforms: { uPix: { value: 800 }, uScale: { value: 1 }, uAlpha: { value: 0 }, uTint: { value: 0 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 color; uniform float uPix; uniform float uScale;
      varying vec3 vC; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aSize * uScale * uPix / -mv.z);
        vC = color; vA = aAlpha; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uAlpha; uniform float uTint; varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); if (a < 0.01) discard; gl_FragColor = vec4(mix(vC, vec3(1.0, 0.98, 0.95), uTint), a * vA * uAlpha); }`,
    transparent: true, depthWrite: false,
  });
  const mkPts = (n) => {
    const g = new THREE.BufferGeometry();
    const arr = { position: new Float32Array(n * 3), color: new Float32Array(n * 3), aSize: new Float32Array(n), aAlpha: new Float32Array(n) };
    for (const [k, v] of Object.entries(arr)) g.setAttribute(k, new THREE.BufferAttribute(v, v.length === n ? 1 : 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    return [g, arr];
  };
  const ARC = 140;
  const [arcGeo, arc] = mkPts(ARC);
  for (let i = 0; i < ARC; i++) {
    const t = i / (ARC - 1);
    arcAt(t).toArray(arc.position, i * 3);
    cA.clone().lerp(cB, t).toArray(arc.color, i * 3);
    arc.aSize[i] = 0.026; arc.aAlpha[i] = 0.85;
  }
  // packets: two heading to Muscat, one coming back, each with a fading trail
  const PK = [{ t: 0, dir: 1, v: 0.21 }, { t: 0.5, dir: 1, v: 0.21 }, { t: 0.25, dir: -1, v: 0.16 }], TRAIL = 9;
  const [pkGeo, pk] = mkPts(PK.length * TRAIL);
  for (const n of ['position', 'color', 'aSize', 'aAlpha']) pkGeo.attributes[n].setUsage(THREE.DynamicDrawUsage);
  group.add(new THREE.Points(arcGeo, dotMat), new THREE.Points(pkGeo, dotMat));
  const tv = new THREE.Vector3(), tc = new THREE.Color();
  const movePackets = (dt) => {
    PK.forEach((k, j) => {
      k.t = (k.t + dt * k.v) % 1;
      for (let m = 0; m < TRAIL; m++) {
        const i = j * TRAIL + m, tt = clamp01(k.t - m * 0.012), t = k.dir > 0 ? tt : 1 - tt;
        arcAt(t, tv).toArray(pk.position, i * 3);
        tc.copy(cA).lerp(cB, t).lerp(white, m === 0 ? 0.55 : 0).toArray(pk.color, i * 3);
        pk.aSize[i] = m === 0 ? 0.085 : 0.055 * (1 - m / TRAIL);
        pk.aAlpha[i] = (m === 0 ? 1 : 0.7 * (1 - m / TRAIL)) * Math.min(1, Math.sin(Math.PI * tt) * 4);
      }
    });
    for (const n of ['position', 'color', 'aSize', 'aAlpha']) pkGeo.attributes[n].needsUpdate = true;
  };

  // where the globe looks: swaying over the route, or straight at a chosen city
  const mid = arcAt(0.5).normalize();
  const MID = [Math.asin(mid.y), Math.atan2(mid.x, mid.z)];
  let focus = null, locked = false, aimX = MID[0] * 0.85, aimY = -MID[1];
  const aim = (dt, t) => {
    const c = focus && PLACES.find((p) => p.id === focus);
    const tx = c ? c.lat * D2R * 0.9 : MID[0] * 0.85;
    const ty = c ? -c.lon * D2R : -MID[1] + (reduce ? 0 : Math.sin(t * 0.22) * 0.18);
    const k = reduce ? 1 : Math.min(1, dt * (c ? 2.6 : 1.4));
    aimX += (tx - aimX) * k; aimY += (ty - aimY) * k;
    return [aimX, aimY];
  };

  // ---------- labels and the city card ----------
  const km = Math.round(omega * 6371);
  const rtt = Math.round(((2 * km) / 200000) * 1000); // light covers ~200,000 km/s in fibre
  const ui = document.createElement('div');
  ui.className = 'geo-ui';
  ui.hidden = true;
  const card = document.createElement('div');
  card.className = 'geo-card';
  card.id = 'geo-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'City');
  pins.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'geo-pin mono';
    b.style.setProperty('--cc', p.c.color);
    b.setAttribute('aria-controls', 'geo-card');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = `<i></i>${esc(p.c.label)}`;
    b.dataset.city = p.c.id;
    p.el = b;
    ui.append(b);
  });
  ui.append(card);
  document.body.append(ui);

  let closeTimer = 0, clockTimer = 0, cardW = 0, cardH = 0;
  const fill = (c) => {
    const other = PLACES.find((p) => p !== c);
    card.style.setProperty('--cc', c.color);
    card.setAttribute('aria-label', c.name);
    card.innerHTML =
      `<button class="geo-x" type="button" aria-label="Close">×</button>` +
      `<p class="geo-k mono">${esc(c.coords)} · <span class="geo-clock">${clockIn(c.tz)}</span> local</p>` +
      `<h3>${esc(c.name)}</h3>` +
      `<ul>${c.items.map(([w, r, o]) => `<li><span class="mono">${esc(w)}</span><div><b>${esc(r)}</b> · ${esc(o)}</div></li>`).join('')}</ul>` +
      `<p class="geo-ping mono"><span>$</span> ping ${esc(other.host)} <em>${km.toLocaleString('en-GB')} km · ≈ ${rtt} ms</em></p>`;
  };
  const open = (id, lock) => {
    clearTimeout(closeTimer);
    const c = PLACES.find((p) => p.id === id);
    if (focus !== id) { fill(c); card.classList.remove('on'); void card.offsetWidth; }
    focus = id;
    locked = locked || lock;
    card.classList.add('on');
    cardW = card.offsetWidth; cardH = card.offsetHeight;
    pins.forEach((p) => { p.el.classList.toggle('on', p.c.id === id); p.el.setAttribute('aria-expanded', String(p.c.id === id)); });
    clearInterval(clockTimer);
    clockTimer = setInterval(() => { const el = card.querySelector('.geo-clock'); if (el) el.textContent = clockIn(c.tz); }, 20000);
  };
  const close = () => {
    clearTimeout(closeTimer); clearInterval(clockTimer);
    focus = null; locked = false;
    card.classList.remove('on');
    pins.forEach((p) => { p.el.classList.remove('on'); p.el.setAttribute('aria-expanded', 'false'); });
  };
  const later = () => { clearTimeout(closeTimer); if (!locked) closeTimer = setTimeout(close, 650); };
  ui.addEventListener('pointerover', (e) => {
    const b = e.target.closest('.geo-pin');
    if (b && e.pointerType === 'mouse') open(b.dataset.city, false);
    else if (e.target.closest('.geo-card')) clearTimeout(closeTimer);
  });
  ui.addEventListener('pointerout', (e) => { if (!ui.contains(e.relatedTarget)) later(); });
  ui.addEventListener('focusin', (e) => { const b = e.target.closest('.geo-pin'); if (b) open(b.dataset.city, false); });
  ui.addEventListener('focusout', (e) => { if (!ui.contains(e.relatedTarget)) later(); });
  ui.addEventListener('click', (e) => {
    if (e.target.closest('.geo-x')) { const b = pins.find((p) => p.c.id === focus); close(); b?.el.focus({ preventScroll: true }); return; }
    const b = e.target.closest('.geo-pin');
    if (!b) return;
    if (locked && focus === b.dataset.city) close(); else { locked = false; open(b.dataset.city, true); }
  });
  document.addEventListener('pointerdown', (e) => { if (locked && !ui.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !focus) return;
    const b = pins.find((p) => p.c.id === focus);
    close();
    if (ui.contains(document.activeElement)) b?.el.focus({ preventScroll: true });
  });

  // ---------- per frame ----------
  const v = new THREE.Vector3(), centre = new THREE.Vector3();
  let wasOn = false, uiOn = false;
  const showUi = (v) => { if (v !== uiOn) { uiOn = v; ui.hidden = !v; } };
  let lastTint = -1;
  const update = (dt, t, gw, tint, camera, vw, vh, sx, sy, sr, scale) => {
    const on = gw > 0.003;
    group.visible = on;
    if (!on) {
      if (wasOn) { wasOn = false; showUi(false); if (focus) close(); }
      return;
    }
    wasOn = true;
    for (const [m, o] of fades) m.opacity = o * gw;
    if (tint !== lastTint) {
      lastTint = tint;
      dotMat.uniforms.uTint.value = tint;
      for (const [m, c] of tints) m.color.copy(c).lerp(white, tint);
    }
    dotMat.uniforms.uAlpha.value = gw;
    dotMat.uniforms.uScale.value = scale * (vw < 760 ? 1.15 : 1) * (1 + tint * 0.4); // bolder on the smaller hero ball
    if (!reduce) movePackets(dt);
    for (const p of pins) {
      p.hover += ((focus === p.c.id ? 1 : 0) - p.hover) * Math.min(1, dt * 8);
      p.head.scale.setScalar(1 + p.hover * 0.7);
      const ph = reduce ? 0.35 : (t * 0.7 + p.phase) % 1;
      p.ring.scale.setScalar(1 + ph * 3.2);
      p.ringMat.opacity = (1 - ph) * 0.8 * gw;
    }

    // labels follow the pin heads; they show once the globe has formed
    const lw = smooth(clamp01((gw - 0.6) / 0.35));
    showUi(lw > 0);
    if (lw <= 0) { if (focus) close(); return; }
    group.updateWorldMatrix(true, false);
    centre.setFromMatrixPosition(group.matrixWorld);
    let below = 0; // lowest label edge, so the hero card can open under the labels
    for (const p of pins) {
      v.copy(p.top).applyMatrix4(group.matrixWorld);
      const facing = v.clone().sub(centre).normalize().z;
      v.project(camera);
      if (!p.w) p.w = p.el.offsetWidth;
      const half = p.w / 2 + 8; // keep the label on screen
      const x = Math.min(vw - half, Math.max(half, (v.x * 0.5 + 0.5) * vw)), y = (-v.y * 0.5 + 0.5) * vh;
      const o = lw * clamp01((facing + 0.1) * 4);
      const ly = Math.max(96, y - 12); // clear of the nav
      p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translate(-50%, -100%)`;
      if (o > 0.05) below = Math.max(below, ly);
      const q = Math.round(o * 50), vis = q > 2;
      if (q !== p.shown) { p.shown = q; p.el.style.opacity = (q / 50).toFixed(2); }
      if (vis !== p.vis) { p.vis = vis; p.el.style.visibility = vis ? '' : 'hidden'; }
    }
    // the card sits by the ball on wide screens (a bottom sheet on phones): to its
    // left in Events; in the hero, under the labels so the intro stays readable
    if (focus && vw >= 760) {
      const hero = tint > 0.4;
      const left = hero ? Math.max(16, Math.min(vw - cardW - 16, sx - cardW * 0.5)) : Math.max(16, sx - sr * 0.5 - cardW);
      const top = Math.min(vh - cardH - 16, Math.max(80, hero ? below + 14 : sy - cardH * 0.5));
      card.style.transform = `translate3d(${left.toFixed(0)}px, ${top.toFixed(0)}px, 0)`;
    } else if (focus) card.style.transform = '';
  };

  return { aim, update, setPix: (v) => { dotMat.uniforms.uPix.value = v; }, isOpen: () => !!focus };
}

function init() {
  const sections = STATES.map((s) => document.getElementById(s.id));
  if (!canvas || !main || sections.some((s) => !s)) return;

  // ---------- colours on the page ----------
  let lastBg = '';
  paintBackdrop = (a, b, t) => {
    const g = [0, 1, 2].map((k) => mixHex(STATES[a].bg[k], STATES[b].bg[k], t));
    const key = g.map(css).join();
    if (key === lastBg) return;
    lastBg = key;
    backdrop.style.setProperty('--g1', css(g[0]));
    backdrop.style.setProperty('--g2', css(g[1]));
    backdrop.style.setProperty('--g3', css(g[2]));
    setHalo(css(g[1].clone().lerp(new THREE.Color(1, 1, 1), 0.25)));
  };

  // ---------- scroll position -> state ----------
  let tops = [], vw = innerWidth, vh = innerHeight;
  const measure = () => {
    vw = innerWidth; vh = innerHeight;
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
  };
  // scroll position, taken from the scroll event: reading scrollY inside the
  // animation frame can force a layout after other scripts changed styles
  let scrollPos = scrollY;
  addEventListener('scroll', () => { scrollPos = scrollY; }, { passive: true });
  // 0 = hero, 1 = projects ... ; the fraction is how far through a hand-over we are
  const stateAt = () => {
    const c = scrollPos + vh * 0.5;
    let s = 0;
    for (let i = 1; i < tops.length; i++) s += clamp01((c - (tops[i] - vh * 0.45)) / (vh * 0.75));
    return s;
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch { return false; }
  if (!new URLSearchParams(location.search).has('force3d') && softwareGL(renderer)) { renderer.dispose(); return false; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  let dpr = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const FOV = 35;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const anchor = new THREE.Group(); // position + size on screen
  const spin = new THREE.Group();   // rotation
  scene.add(anchor); anchor.add(spin);

  // soft glow behind the orb
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: col('#ff9878') }, uOpacity: { value: 0.55 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4) * uOpacity; gl_FragColor = vec4(uColor, a); }`,
    transparent: true, depthWrite: false, depthTest: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), glowMat);
  glow.position.z = -1.4; glow.renderOrder = -1;
  anchor.add(glow);

  // the body: a glossy sphere etched with circuit traces and travelling pulses
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: {
      uC1: { value: col('#ef5a4c') }, uC2: { value: col('#f8a982') }, uLine: { value: col('#fff6ea') },
      uTime: { value: 0 }, uTrace: { value: 0.9 }, uOpacity: { value: 1 },
    },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV;
      void main(){ vP = position; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uLine; uniform float uTime; uniform float uTrace; uniform float uOpacity;
      varying vec3 vN; varying vec3 vP; varying vec3 vV;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN);
        float facing = max(dot(n, normalize(vV)), 0.0);
        float fres = pow(1.0 - facing, 2.3);
        float light = dot(n, normalize(vec3(-0.45, 0.6, 0.66))) * 0.5 + 0.5;
        vec3 c = mix(uC1, uC2, smoothstep(0.15, 1.0, light) * 0.85);
        // circuit traces in latitude/longitude cells
        vec3 p = normalize(vP);
        float u = atan(p.z, p.x) / 6.28318 + 0.5, v = acos(clamp(p.y, -1.0, 1.0)) / 3.14159;
        vec2 g = vec2(u * 72.0, v * 36.0), cell = floor(g), f = fract(g);
        float runH = step(0.52, h(vec2(floor(cell.x / 5.0), cell.y)));
        float runV = step(0.7, h(vec2(cell.x + 17.0, floor(cell.y / 3.0))));
        float lh = runH * (1.0 - smoothstep(0.07, 0.16, abs(f.y - 0.5)));
        float lv = runV * (1.0 - smoothstep(0.07, 0.16, abs(f.x - 0.5)));
        float pad = step(0.9, h(cell + 3.1)) * (1.0 - smoothstep(0.16, 0.24, length(f - 0.5)));
        float poles = smoothstep(0.04, 0.16, v) * smoothstep(0.96, 0.84, v);
        float line = max(max(lh, lv), pad) * poles;
        float pulse = runH * lh * smoothstep(0.9, 1.0, fract(g.x / 5.0 - uTime * 0.35 + h(vec2(cell.y, 2.0)))) * poles;
        c = mix(c, uLine, line * uTrace * 0.5 * (0.45 + facing * 0.55));
        c += pulse * uTrace * 0.55;
        c = mix(c, vec3(1.0, 0.97, 0.97), fres * 0.7);
        gl_FragColor = vec4(c, uOpacity);
      }`,
    transparent: true,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), bodyMat);
  spin.add(body);

  // the particles
  const N = vw < 760 ? 4200 : 8000;
  const shapes = buildShapes(N);
  const geo = new THREE.BufferGeometry();
  // the hand-over between two shapes runs on the GPU: position holds shape A,
  // aB holds shape B, and the vertex shader blends them with the vortex swirl
  const posArr = new Float32Array(shapes.dust), bArr = new Float32Array(shapes.dust);
  const rnd = new Float32Array(N), spark = new Float32Array(N);
  for (let i = 0; i < N; i++) { rnd[i] = rand(); spark[i] = rand() < 0.16 ? 1 : 0; }
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aB', new THREE.BufferAttribute(bArr, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  geo.setAttribute('aSpark', new THREE.BufferAttribute(spark, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const ptsMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: 0.03 }, uPix: { value: 800 }, uAlpha: { value: 1 },
      uC1: { value: col('#ef5a4c') }, uC2: { value: col('#f8a982') }, uSpark: { value: col('#fff6ea') },
      uP: { value: 0 }, uSwirl: { value: 1 },
    },
    vertexShader: `attribute float aRnd; attribute float aSpark; attribute vec3 aB;
      uniform float uTime; uniform float uSize; uniform float uPix; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uSpark;
      uniform float uP; uniform float uSwirl;
      varying vec3 vCol; varying float vA;
      void main(){
        // rebuild sweeps from the top down; mid-way the points swirl out into a vortex
        float d = clamp(0.5 - position.y * 0.32 + (aRnd - 0.5) * 0.3, 0.0, 1.0);
        float q = clamp(uP * 1.6 - d * 0.6, 0.0, 1.0);
        float e = q * q * (3.0 - 2.0 * q), sw = sin(3.14159265 * q);
        vec3 p = position + (aB - position) * e;
        if (sw > 0.0001) {
          float grow = 1.0 + sw * (0.22 + aRnd * 0.45);
          float ang = sw * (1.4 + aRnd * 1.8) * uSwirl, ca = cos(ang), sa = sin(ang);
          p = vec3((p.x * ca - p.z * sa) * grow, p.y * (1.0 + sw * 0.25) + sw * (aRnd - 0.5) * 0.6, (p.x * sa + p.z * ca) * grow);
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.62 + 0.38 * sin(uTime * (1.4 + aRnd * 3.2) + aRnd * 47.0);
        float s = uSize * (aSpark > 0.5 ? 1.55 : 1.0) * (0.55 + aRnd * 0.9) * (aSpark > 0.5 ? tw : 0.85 + tw * 0.15);
        gl_PointSize = max(1.0, s * uPix / -mv.z);
        vCol = aSpark > 0.5 ? uSpark : mix(uC1, uC2, aRnd);
        vA = aSpark > 0.5 ? 0.95 : 0.88;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uAlpha; varying vec3 vCol; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d); if (a < 0.01) discard; gl_FragColor = vec4(vCol, a * vA * uAlpha); }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geo, ptsMat);
  spin.add(points);

  const geoFx = makeGeo(spin);

  // ---------- layout ----------
  const heroEl = sections[0];
  let visH = 1, pxPerUnit = 1;
  const resize = () => {
    measure();
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    visH = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.position.z;
    pxPerUnit = vh / visH;
    ptsMat.uniforms.uPix.value = (vh * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    geoFx.setPix(ptsMat.uniforms.uPix.value);
    dirty = true;
  };
  // where the orb sits for a state, in viewport pixels
  const placeOf = (i) => {
    if (i === 0) {
      const o = window.__heroOrbit, hr = heroEl.getBoundingClientRect();
      if (o) return [hr.left + o.x, hr.top + o.y, o.r * 0.42];
      return [vw * 0.7, hr.top + vh * 0.5, vh * 0.2];
    }
    const [x, y, r] = STATES[i].place;
    if (vw < 760) return [vw * 0.84, vh * 0.2, vw * 0.3];
    return [vw * x, vh * y, vh * r];
  };

  // ---------- composing the particles ----------
  // only the two shapes are uploaded when they change; the blend itself is in the shader
  let dirty = true, curA = shapes.dust, curB = shapes.dust;
  const compose = (A, B, p, swirlDir) => {
    if (A !== curA) { curA = A; posArr.set(A); geo.attributes.position.needsUpdate = true; }
    if (B !== curB) { curB = B; bArr.set(B); geo.attributes.aB.needsUpdate = true; }
    ptsMat.uniforms.uP.value = p;
    ptsMat.uniforms.uSwirl.value = swirlDir;
  };

  // ---------- pointer + scroll feel ----------
  let px = 0, py = 0, tx = 0, ty = 0;
  addEventListener('pointermove', (e) => { tx = (e.clientX / vw) * 2 - 1; ty = (e.clientY / vh) * 2 - 1; }, { passive: true });

  let sDisp = stateAt(), lastScroll = scrollY, vel = 0, intro = reduce ? 1 : 0, t = 0, yaw = 0, wrapY = null;
  const clock = new THREE.Clock();
  let running = false;

  const frame = () => {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;

    // smoothed scroll state
    const s = stateAt();
    sDisp = reduce ? s : sDisp + (s - sDisp) * Math.min(1, dt * 4.2);
    if (Math.abs(s - sDisp) < 0.0005) sDisp = s;
    const a = Math.min(STATES.length - 1, Math.floor(sDisp + 1e-6));
    const b = Math.min(STATES.length - 1, a + 1);
    const p = b === a ? 0 : sDisp - a;
    const pe = smooth(p);
    const A = STATES[a], B = STATES[b];
    // how much of the Bristol and Muscat pins and route is showing (hero and Events)
    const pinsA = A.pins !== undefined, pinsB = b !== a && B.pins !== undefined;
    const gw = ((pinsA ? 1 - pe : 0) + (pinsB ? pe : 0)) * smooth(clamp01(intro * 1.6)); // pins arrive with the ball
    const tint = pinsA && pinsB ? lerp(A.pins, B.pins, pe) : pinsA ? A.pins : pinsB ? B.pins : 0;

    // scroll speed spins the orb a little faster
    const sv = (scrollPos - lastScroll) / Math.max(dt, 1e-3); lastScroll = scrollPos;
    vel += (Math.min(3000, Math.abs(sv)) - vel) * Math.min(1, dt * 3);
    if (!reduce) yaw += dt * (0.13 + vel / 2400) * (1 - gw); // the globe holds still on its cities

    // particles
    if (intro < 1) {
      intro = Math.min(1, intro + dt / 1.9);
      compose(shapes.dust, shapes[STATES[a].shape], smooth(intro), 1);
    } else if (p === 0) compose(shapes[STATES[a].shape], curB, 0, 1);
    else compose(shapes[STATES[a].shape], shapes[STATES[b].shape], p, a % 2 ? -1 : 1);
    dirty = false;

    // colours
    ptsMat.uniforms.uC1.value.copy(mixHex(A.c1, B.c1, pe));
    ptsMat.uniforms.uC2.value.copy(mixHex(A.c2, B.c2, pe));
    ptsMat.uniforms.uSpark.value.copy(mixHex(A.spark, B.spark, pe));
    bodyMat.uniforms.uC1.value.copy(ptsMat.uniforms.uC1.value);
    bodyMat.uniforms.uC2.value.copy(ptsMat.uniforms.uC2.value);
    bodyMat.uniforms.uLine.value.copy(ptsMat.uniforms.uSpark.value);
    bodyMat.uniforms.uTrace.value = lerp(A.trace, B.trace, pe);
    glowMat.uniforms.uColor.value.copy(mixHex(A.glow, B.glow, pe));
    paintBackdrop(a, b, pe);

    // body shrinks into the vortex during a hand-over, then grows into the next form
    const dip = Math.sin(Math.PI * p);
    const bodyScale = lerp(A.body, B.body, pe) * (1 - dip * 0.45) * (reduce ? 1 : easeOutBack(clamp01(intro * 1.2)));
    body.scale.setScalar(Math.max(0.001, bodyScale));
    bodyMat.uniforms.uTime.value = t;
    ptsMat.uniforms.uTime.value = reduce ? 0 : t;

    // placement: glide between the two spots on a gentle arc
    const pa = placeOf(a), pb = placeOf(b);
    const sx = lerp(pa[0], pb[0], pe), sy = lerp(pa[1], pb[1], pe) - dip * vh * 0.06, sr = lerp(pa[2], pb[2], pe);
    anchor.position.set((sx - vw / 2) / pxPerUnit, -(sy - vh / 2) / pxPerUnit, 0);
    const scale = sr / pxPerUnit;
    anchor.scale.setScalar(scale);
    ptsMat.uniforms.uSize.value = 0.03 * scale * (vw < 760 ? 1.15 : 1);
    glowMat.uniforms.uOpacity.value = 0.5 + dip * 0.15;

    // rotation: steady spin, scroll kick, pointer tilt, half a turn per hand-over
    px += (tx - px) * Math.min(1, dt * 2.5); py += (ty - py) * Math.min(1, dt * 2.5);
    const rx = 0.32 + py * 0.22, ry = yaw + px * 0.35 + (reduce ? 0 : pe * Math.PI * (a % 2 ? -1 : 1)), rz = -0.1 + px * 0.05;
    if (gw > 0) {
      // the globe turns to face the route (or the chosen city); the target is
      // taken a whole number of turns near the normal spin so it never whips round
      const [gx, gy] = geoFx.aim(dt, t);
      if (gw > 0.995 || wrapY === null) wrapY = Math.round((ry - gy) / (Math.PI * 2)) * Math.PI * 2;
      spin.rotation.set(lerp(rx, gx + py * 0.08, gw), lerp(ry, gy + wrapY + px * 0.12, gw), lerp(rz, 0, gw));
    } else {
      wrapY = null;
      spin.rotation.set(rx, ry, rz);
    }
    geoFx.update(dt, t, gw, tint, camera, vw, vh, sx, sy, sr, scale);

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };
  const wake = () => { if (running || document.hidden) return; running = true; clock.getDelta(); requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else wake(); });
  addEventListener('resize', resize);
  if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); dirty = true; }).observe(main);
  addEventListener('load', () => { measure(); dirty = true; });

  resize();
  // compile the shaders in the background, wait until the hero orbit has said
  // where its centre is (so the ball does not jump), then fade the ball in
  const go = () => {
    let n = 0;
    const ready = () => {
      if (!window.__heroOrbit && n++ < 90) return requestAnimationFrame(ready);
      root.classList.add('orb-on');
      wake();
    };
    ready();
  };
  Promise.resolve(renderer.compileAsync ? renderer.compileAsync(scene, camera) : 0).then(go, go);
  return true;
}

// without WebGL the page colours still follow the scroll
function fallbackColours() {
  const sections = STATES.map((s) => document.getElementById(s.id));
  if (sections.some((s) => !s) || !backdrop) return;
  let raf = 0;
  const run = () => {
    raf = 0;
    const vh = innerHeight, c = scrollY + vh * 0.5;
    let s = 0;
    for (let i = 1; i < sections.length; i++) s += clamp01((c - (sections[i].getBoundingClientRect().top + scrollY - vh * 0.45)) / (vh * 0.75));
    const a = Math.min(STATES.length - 1, Math.floor(s)), b = Math.min(STATES.length - 1, a + 1);
    const t = b === a ? 0 : smooth(s - a);
    const g = [0, 1, 2].map((k) => mixHex(STATES[a].bg[k], STATES[b].bg[k], t));
    backdrop.style.setProperty('--g1', css(g[0])); backdrop.style.setProperty('--g2', css(g[1])); backdrop.style.setProperty('--g3', css(g[2]));
    setHalo(css(g[1].clone().lerp(new THREE.Color(1, 1, 1), 0.25)));
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  run();
}

// start after the page and the hero orbit have had a chance to paint
const boot = () => {
  let ok = false;
  try { ok = init(); } catch (err) { console.error(err); }
  if (!ok) fallbackColours();
};
requestAnimationFrame(() => setTimeout(boot, 0));
