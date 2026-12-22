// Roadmap route in the page background.
// A winding road runs from the hero down through every section. Each section
// title is a numbered stop on the road, and the coloured line is drawn up to
// the current scroll position, so the route grows as you scroll down.

const NS = 'http://www.w3.org/2000/svg';
const main = document.getElementById('main');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const pad = (n) => String(n).padStart(2, '0');

const mk = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};

if (main) {
  const svg = mk('svg', { class: 'route', 'aria-hidden': 'true', focusable: 'false' });
  const defs = mk('defs', {}, svg);
  const grad = mk('linearGradient', { id: 'route-grad', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  // the road starts hidden under the hero and comes out from its bottom edge
  const clip = mk('rect', { x: 0, y: 0, width: 1, height: 1 }, mk('clipPath', { id: 'route-clip', clipPathUnits: 'userSpaceOnUse' }, defs));
  const layer = mk('g', { 'clip-path': 'url(#route-clip)' }, svg);
  const road = mk('path', { class: 'route-road' }, layer);
  const lane = mk('path', { class: 'route-lane' }, layer);

  // The coloured line is drawn once, complete, in its own svg, and revealed down
  // to the pen with two opposite translations: the window moves, the drawing
  // stays put. The route only ever goes downwards, so "drawn up to length L" is
  // the same as "everything above the pen". Animating the dash of a path as tall
  // as the page made the browser repaint the whole page on every scrolled frame.
  const reveal = document.createElement('div');
  reveal.className = 'route-reveal';
  reveal.setAttribute('aria-hidden', 'true');
  const revealIn = document.createElement('div');
  reveal.append(revealIn);
  const inkSvg = mk('svg', { class: 'route route-inked', focusable: 'false' });
  revealIn.append(inkSvg);
  const inkLayer = mk('g', { 'clip-path': 'url(#route-clip)' }, inkSvg);
  const glow = mk('path', { class: 'route-glow' }, inkLayer);
  const ink = mk('path', { class: 'route-ink' }, inkLayer);
  // the numbered stops sit above the line
  const stopsSvg = mk('svg', { class: 'route route-top', 'aria-hidden': 'true', focusable: 'false' });
  const stopsG = mk('g', { class: 'route-stops', 'clip-path': 'url(#route-clip)' }, stopsSvg);
  // the pen: plain html, so moving it and its pulse never repaint anything
  const head = document.createElement('div');
  head.className = 'route-head hide';
  head.setAttribute('aria-hidden', 'true');
  head.innerHTML = '<i class="route-halo"></i><i class="route-core"></i>';
  main.prepend(svg, reveal, stopsSvg, head);

  // position of an element inside <main>, ignoring css transforms
  const pos = (node) => {
    let x = 0, y = 0;
    for (let n = node; n && n !== main; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y };
  };

  let maxScroll = 0, sy = scrollY, routeH = 0, lastCut = null, lastHead = '', lastColor = '', lastHide = null;
  let total = 0, mainY = 0, ys = [], xs = [], stops = [], step = 6, compact = false;

  // y -> length along the route (the route only ever moves downwards)
  const lengthAtY = (y) => {
    if (!ys.length || y <= ys[0]) return 0;
    if (y >= ys[ys.length - 1]) return total;
    let lo = 0, hi = ys.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ys[mid] <= y) lo = mid; else hi = mid; }
    const t = (y - ys[lo]) / Math.max(1e-6, ys[hi] - ys[lo]);
    return Math.min(total, (lo + t) * step);
  };
  const pointAt = (len) => {
    const f = Math.min(xs.length - 1, len / step), i = Math.floor(f), j = Math.min(xs.length - 1, i + 1), t = f - i;
    return [xs[i] + (xs[j] - xs[i]) * t, ys[i] + (ys[j] - ys[i]) * t];
  };

  const build = () => {
    const W = main.clientWidth, H = main.offsetHeight;
    mainY = main.getBoundingClientRect().top + scrollY;
    for (const g of [svg, inkSvg, stopsSvg]) { g.setAttribute('width', W); g.setAttribute('height', H); g.setAttribute('viewBox', `0 0 ${W} ${H}`); }
    reveal.style.width = W + 'px'; reveal.style.height = H + 'px';
    routeH = H;
    grad.setAttribute('y2', H);

    const secs = [...main.querySelectorAll(':scope > .sec')];
    if (!secs.length) return;
    const wrap0 = secs[0].querySelector('.wrap');
    const cs = getComputedStyle(wrap0);
    const left = pos(wrap0).x + parseFloat(cs.paddingLeft);
    const right = pos(wrap0).x + wrap0.clientWidth - parseFloat(cs.paddingRight);
    compact = left < 72;
    const lx = compact ? Math.max(7, left / 2) : left - 46; // lane beside the titles
    const rx = compact ? Math.min(W - 7, right + (W - right) / 2) : right + 46; // lane on the far side

    stops = secs.map((sec) => {
      const icon = sec.querySelector('.sec-head .g-icon') || sec.querySelector('.sec-head h2');
      const headEl = sec.querySelector('.sec-head');
      const ip = pos(icon), sp = pos(sec);
      return {
        x: lx,
        y: ip.y + icon.offsetHeight / 2,
        // the road runs straight down beside the heading before it swings across
        below: headEl ? pos(headEl).y + headEl.offsetHeight + 30 : ip.y + 200,
        bottom: sp.y + sec.offsetHeight,
        color: getComputedStyle(sec).getPropertyValue('--c').trim() || '#6b5ce7',
        id: sec.id,
      };
    });

    // waypoints: start under the hero, then stop -> swing to the far lane -> next stop ...
    const hero = main.querySelector('.hero');
    const heroBottom = hero ? pos(hero).y + hero.offsetHeight : stops[0].y - 200;
    clip.setAttribute('y', heroBottom); clip.setAttribute('width', W); clip.setAttribute('height', Math.max(0, H - heroBottom));
    const pts = [[rx, heroBottom - 320]];
    stops.forEach((s, i) => {
      pts.push([s.x, s.y], [s.x, s.below]);
      const next = stops[i + 1];
      if (next) pts.push([rx, (s.below + next.y) / 2]);
    });
    const last = stops[stops.length - 1];
    const end = [rx, Math.max(last.below + 220, last.bottom - 70)];
    pts.push(end);

    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      // long, gentle handles so every bend is a wide, smooth turn
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], k = (by - ay) * (ax === bx ? 0.5 : 0.74);
      const s = [ax, ay, ax, ay + k, bx, by - k, bx, by].map((v) => +v.toFixed(1));
      segs.push(s);
      d += `C${s[2]} ${s[3]} ${s[4]} ${s[5]} ${s[6]} ${s[7]}`;
    }
    for (const p of [road, lane, glow, ink]) p.setAttribute('d', d);

    // Sample the road in JS. Asking the browser for thousands of points along a
    // long path (getPointAtLength) takes seconds and freezes the page on load.
    const px = [+pts[0][0].toFixed(1)], py = [+pts[0][1].toFixed(1)], pl = [0];
    for (const s of segs) {
      const m = Math.max(8, Math.ceil((Math.abs(s[6] - s[0]) + Math.abs(s[7] - s[1])) / 2));
      for (let j = 1; j <= m; j++) {
        const t = j / m, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
        const x = a * s[0] + b * s[2] + c * s[4] + e * s[6], y = a * s[1] + b * s[3] + c * s[5] + e * s[7];
        pl.push(pl[pl.length - 1] + Math.hypot(x - px[px.length - 1], y - py[py.length - 1]));
        px.push(x); py.push(y);
      }
    }
    total = ink.getTotalLength(); // one call, so the dash lengths match the drawn path exactly
    const scale = pl[pl.length - 1] / Math.max(1e-6, total);
    const n = Math.ceil(total / 6);
    step = total / n;
    xs = []; ys = [];
    for (let i = 0, j = 0; i <= n; i++) {
      const L = i * step * scale;
      while (j < pl.length - 2 && pl[j + 1] < L) j++;
      const f = Math.min(1, Math.max(0, (L - pl[j]) / Math.max(1e-6, pl[j + 1] - pl[j])));
      xs.push(px[j] + (px[j + 1] - px[j]) * f); ys.push(py[j] + (py[j + 1] - py[j]) * f);
    }

    // colour changes along the road, one colour per section
    grad.replaceChildren();
    const addStop = (y, c) => mk('stop', { offset: clamp01(y / H).toFixed(4), 'stop-color': c }, grad);
    addStop(pts[0][1], stops[0].color);
    stops.forEach((s) => addStop(s.y, s.color));

    // numbered stops beside each section title, plus the destination
    stopsG.replaceChildren();
    stops.forEach((s, i) => {
      s.len = lengthAtY(s.y);
      const g = mk('g', { class: 'route-stop', transform: `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`, style: `--sc:${s.color}` }, stopsG);
      mk('circle', { class: 'route-stop-ring', r: compact ? 9 : 22 }, g);
      mk('circle', { class: 'route-stop-dot', r: compact ? 5.5 : 15 }, g);
      if (!compact) mk('text', { class: 'route-stop-no', 'text-anchor': 'middle', dy: '0.35em' }, g).textContent = pad(i + 1);
      s.node = g;
    });
    const fin = mk('g', { class: 'route-stop route-end', transform: `translate(${end[0].toFixed(1)} ${end[1].toFixed(1)})`, style: `--sc:${last.color}` }, stopsG);
    mk('circle', { class: 'route-stop-ring', r: compact ? 9 : 16 }, fin);
    mk('circle', { class: 'route-stop-dot', r: compact ? 5 : 9 }, fin);
    mk('circle', { class: 'route-end-core', r: compact ? 2 : 3.5 }, fin);
    stops.push({ len: total, node: fin, color: last.color, end: true });

    svg.classList.toggle('compact', compact);
    inkSvg.classList.toggle('compact', compact);
    lastCut = null;
    maxScroll = document.documentElement.scrollHeight - innerHeight;
  };

  let raf = 0, dirty = true;
  const update = () => {
    raf = 0;
    if (dirty) { dirty = false; build(); }
    if (!total) return;
    const vh = innerHeight;
    // the pen sits a little below the middle of the screen, and catches up to the
    // very end of the road during the last screen of scrolling
    const tip = sy + vh * 0.62 + vh * 0.38 * clamp01((sy - (maxScroll - vh)) / vh);
    const len = reduce ? total : lengthAtY(tip - mainY);
    const [hx, hy] = pointAt(len);
    // reveal everything above the pen (all of it at the end, none before the start)
    const cut = Math.round(len >= total - 0.5 ? routeH + 40 : len <= 0 ? -40 : hy);
    if (cut !== lastCut) {
      lastCut = cut;
      reveal.style.transform = `translate3d(0, ${cut - routeH}px, 0)`;
      revealIn.style.transform = `translate3d(0, ${routeH - cut}px, 0)`;
    }

    let color = stops[0].color;
    for (const s of stops) {
      const on = len >= s.len - 1;
      s.node.classList.toggle('on', on);
      if (on && !s.end) color = s.color;
    }
    const at = `translate3d(${hx.toFixed(1)}px, ${hy.toFixed(1)}px, 0)`;
    if (at !== lastHead) { lastHead = at; head.style.transform = at; }
    if (color !== lastColor) { lastColor = color; head.style.setProperty('--hc', color); }
    const hide = reduce || len < 2 || len >= total - 1;
    if (hide !== lastHide) { lastHide = hide; head.classList.toggle('hide', hide); }
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(update); };
  const rebuild = () => { dirty = true; queue(); };

  addEventListener('scroll', () => { sy = scrollY; queue(); }, { passive: true });
  addEventListener('resize', rebuild);
  addEventListener('load', rebuild);
  if (document.fonts) document.fonts.ready.then(rebuild);
  // images and fonts arriving change the page height many times while it loads:
  // rebuild only when the size really changed
  let lastW = 0, lastH = 0;
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    const w = main.clientWidth, h = main.offsetHeight;
    if (w === lastW && Math.abs(h - lastH) < 1) return;
    lastW = w; lastH = h; rebuild();
  }).observe(main);
  update();
}
