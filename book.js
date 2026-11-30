// Catalog book: posters as pages that turn around the spine.
// Each turning sheet is a chain of thin vertical strips, each one rotated a little more than the
// one before it (rotateY around its left edge, nested), so the sheet bends like paper instead of
// swinging as a stiff card. Faces are shaded from their angle, and the sheet throws a shadow on the
// page beneath. Phone portrait shows one page; wide screens show an open two-page spread.
(() => {
  'use strict';

  const GAMES = [
    { name: 'Proto Dice', tag: '주사위 로그라이크', href: '/proto-dice/', img: 'posters/proto-dice.webp', accent: '#ff5ccf' },
    { name: 'Broadside', tag: '범선 전술 로그라이트', href: '/broadside-play/', img: 'posters/broadside.webp', accent: '#f2c14e' },
    { name: 'Ieumsae', native: '이음새', tag: '헥스 퍼즐', href: '/ieumsae-play/', img: 'posters/ieumsae.webp', accent: '#7fd8ff' },
    { name: 'Zanshin', native: '殘心', tag: '검술 대결', href: '/zanshin-play/', img: 'posters/zanshin.webp', accent: '#e0503d' },
  ];
  const STRIPS = 16;      // strips per sheet
  const CURL = 46;        // extra degrees at the free edge in the middle of a turn
  const TAP_SLOP = 8;     // px a press may wander and still count as a tap

  const book = document.getElementById('book');
  const pager = document.getElementById('pager');
  const play = document.getElementById('play');
  const hint = document.getElementById('hint');
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceMQ.matches;

  let mode = '';          // 'single' | 'spread'
  let W = 0, H = 0;       // page size in CSS px
  let spine = 0;          // x of the spine inside the book
  let defs = [];          // sheet contents: [front, back] (game index or 'paper')
  let sheets = [];
  let cur = 0;            // sheets turned to the left (target state)
  let focusIdx = 0;       // poster to keep in view across relayouts
  let castOwner = null;
  let edgeL = null, edgeR = null, cast = null, toc = null;
  let justDragged = false;

  // ---------- layout ----------
  function measure() {
    const vw = innerWidth;
    const stageH = document.getElementById('stage').clientHeight;
    const avail = stageH - (stageH < 400 ? 24 : 40);
    const spread = vw >= 640 && vw > avail * 1.25;
    let w = spread ? Math.min(avail / 1.5, (vw - 120) / 2, 640) : Math.min(vw - 64, avail / 1.5, 640);
    w = Math.max(STRIPS * 6, Math.floor(w / STRIPS) * STRIPS); // whole-pixel strips: no seams
    return { mode: spread ? 'spread' : 'single', w, h: Math.round(w * 1.5) };
  }

  function primaryIdx() { return mode === 'spread' ? (cur === 0 ? 0 : Math.min(3, 2 * cur - 1)) : cur; }

  function build() {
    const m = measure();
    if (m.mode === mode && m.w === W && sheets.length) return;
    if (sheets.length) focusIdx = primaryIdx();
    sheets.forEach((s) => { if (s.anim) cancelAnimationFrame(s.anim.raf); });
    castOwner = null;
    mode = m.mode; W = m.w; H = m.h;
    spine = mode === 'spread' ? W : 0;
    cur = mode === 'spread' ? Math.floor((focusIdx + 1) / 2) : focusIdx;

    book.textContent = '';
    book.className = 'book ' + mode;
    const bw = mode === 'spread' ? 2 * W : W;
    book.style.setProperty('--w', bw + 'px');
    book.style.setProperty('--h', H + 'px');
    book.style.setProperty('--pw', W + 'px');
    book.style.setProperty('--sw', W / STRIPS + 'px');
    book.style.perspective = Math.round(W * (mode === 'spread' ? 7 : 5.5)) + 'px';
    book.style.perspectiveOrigin = `${mode === 'spread' ? spine : W / 2}px 50%`;

    book.append(el('div', 'cover'));
    edgeR = el('div', 'edge r'); book.append(edgeR);
    if (mode === 'spread') { edgeL = el('div', 'edge l'); book.append(edgeL); } else edgeL = null;

    if (mode === 'spread') {
      toc = tocPage(0);
      book.append(toc, backPage(W));
      defs = [[0, 1], [2, 3]];
    } else {
      toc = null;
      book.append(posterPage(GAMES[3], 0));
      defs = [[0, 'paper'], [1, 'paper'], [2, 'paper']];
    }
    cast = el('div', 'cast'); book.append(cast);
    sheets = defs.map((d, i) => makeSheet(d, i));
    sheets.forEach((s, i) => { s.t = i < cur ? 1 : 0; render(s); });
    const sp = el('div', 'spine');
    sp.style.left = (mode === 'spread' ? W - 34 : 0) + 'px';
    sp.style.width = (mode === 'spread' ? 68 : Math.round(W * 0.07)) + 'px';
    book.append(sp);
    updateChrome();
  }

  function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }

  function posterPage(g, left) {
    const p = el('div', 'page');
    p.style.left = left + 'px';
    p.style.backgroundImage = `url("${g.img}")`;
    return p;
  }

  function tocPage(left) {
    const p = el('div', 'page printed toc');
    p.style.left = left + 'px';
    p.innerHTML = '<div class="kicker">JH-BK</div><h1>웹에서 바로<br>하는 게임</h1><ol></ol><div class="more">넘겨서 고르기 →</div>';
    const ol = p.querySelector('ol');
    GAMES.forEach((g, i) => {
      const li = el('li');
      const b = el('button');
      b.type = 'button';
      b.style.setProperty('--accent', g.accent);
      b.innerHTML = `<span class="n">0${i + 1}</span><span class="t">${g.name}${g.native ? `<small>${g.native}</small>` : ''}</span><span class="g">${g.tag}</span>`;
      b.addEventListener('click', () => { if (!justDragged) goToPoster(i); });
      li.append(b); ol.append(li);
    });
    return p;
  }

  function backPage(left) {
    const p = el('div', 'page printed back');
    p.style.left = left + 'px';
    p.innerHTML = '<div class="mark">JH-BK</div><div class="url">jh-bk.github.io</div>';
    return p;
  }

  function faceBg(face, content, slice, seeThrough) {
    if (content === 'paper') {
      // back of a printed sheet: plain paper with the print faintly showing through, mirrored
      face.classList.add('paper');
      const g = el('b', 'ghost');
      g.style.backgroundImage = `url("${GAMES[seeThrough].img}")`;
      g.style.backgroundPosition = `${-(STRIPS - 1 - slice) * (W / STRIPS)}px 0`;
      face.append(g);
      return;
    }
    face.style.backgroundImage = `url("${GAMES[content].img}")`;
    face.style.backgroundPosition = `${-slice * (W / STRIPS)}px 0`;
  }

  function makeSheet([front, back], i) {
    const root = el('div', 'sheet');
    root.style.left = spine + 'px';
    const strips = [], fronts = [], backs = [];
    let parent = root;
    for (let k = 0; k < STRIPS; k++) {
      const s = el('div', 'strip');
      const f = el('div', 'face f'), b = el('div', 'face b');
      faceBg(f, front, k);
      faceBg(b, back, STRIPS - 1 - k, front); // seen from behind, strip k is the k-th from the spine
      const fs = [el('i'), el('i')], bs = [el('i'), el('i')];
      f.append(...fs); b.append(...bs);
      s.append(f, b);
      parent.append(s);
      parent = s;
      strips.push(s); fronts.push({ face: f, dark: fs[0], sheen: fs[1] }); backs.push({ face: b, dark: bs[0], sheen: bs[1] });
    }
    book.append(root);
    return { i, root, strips, fronts, backs, t: 0, dir: -1, anim: null, active: false, front, back };
  }

  // ---------- drawing ----------
  const RAD = Math.PI / 180;
  function render(s) {
    const t = s.t;
    const theta = -180 * t;
    const bend = CURL * Math.sin(Math.PI * t);
    let prev = 0;
    for (let k = 0; k < STRIPS; k++) {
      const f = Math.pow(k / (STRIPS - 1), 1.7);
      // the free edge leads the turn, in whichever direction the sheet is moving
      const a = Math.max(-180, Math.min(0, theta + s.dir * bend * f));
      s.strips[k].style.transform = `rotateY(${(a - prev).toFixed(3)}deg)`;
      prev = a;
      const c = Math.cos(a * RAD);
      // light comes from the viewer: a face darkens as it turns away
      s.fronts[k].dark.style.opacity = (a > -90 ? (1 - c) * 0.42 : 0).toFixed(3);
      s.backs[k].dark.style.opacity = (a < -90 ? (1 + c) * 0.42 : 0).toFixed(3);
      // a soft highlight rides along the bend of the paper
      const sh = Math.max(0, Math.sin(-a * 2 * RAD)) * Math.sin(Math.PI * t) * f * 0.16;
      s.fronts[k].sheen.style.opacity = (a > -90 ? sh : 0).toFixed(3);
      s.backs[k].sheen.style.opacity = (a < -90 ? sh : 0).toFixed(3);
    }
    // single-page mode: a turned page leaves the screen to the left, so fade its last stretch
    if (mode === 'single') {
      const o = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
      for (let k = 0; k < STRIPS; k++) { s.fronts[k].face.style.opacity = o; s.backs[k].face.style.opacity = o; }
      s.root.style.visibility = t >= 1 ? 'hidden' : '';
    }
    const n = sheets.length || defs.length;
    s.root.style.zIndex = (s.active ? 60 : 20) + (t < 0.5 ? n - s.i : s.i);
    if (s.active) { castOwner = s; drawCast(s); }
    else if (castOwner === s) { cast.style.opacity = 0; castOwner = null; }
  }

  function drawCast(s) {
    const t = s.t, th = Math.PI * t, lift = Math.sin(th);
    const reach = W * Math.abs(Math.cos(th)) + W * 0.28 * lift;
    const onRight = t < 0.5;
    if (!onRight && mode === 'single') { cast.style.opacity = 0; return; }
    const a = (0.55 * lift).toFixed(3);
    cast.style.zIndex = s.root.style.zIndex - 1;
    cast.style.opacity = 1;
    cast.style.width = reach + 'px';
    cast.style.left = (onRight ? spine : spine - reach) + 'px';
    cast.style.background = `linear-gradient(${onRight ? 90 : 270}deg, rgba(0,0,0,${a}) 0%, rgba(0,0,0,${(a * 0.55).toFixed(3)}) 65%, rgba(0,0,0,0) 100%)`;
  }

  // ---------- motion ----------
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);

  function animate(s, to, { dur, ease = easeInOut, delay = 0 } = {}) {
    if (s.anim) cancelAnimationFrame(s.anim.raf);
    s.dir = to > s.t ? -1 : 1;
    if (reduced()) {
      s.t = to; s.active = false; s.anim = null; render(s);
      book.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
      return;
    }
    const from = s.t;
    const d = dur ?? 260 + 520 * Math.abs(to - from);
    const start = performance.now() + delay;
    s.active = true;
    const step = (now) => {
      const x = Math.min(1, Math.max(0, (now - start) / d));
      s.t = from + (to - from) * ease(x);
      render(s);
      if (x < 1) s.anim.raf = requestAnimationFrame(step);
      else { s.anim = null; s.active = false; render(s); }
    };
    s.anim = { raf: requestAnimationFrame(step) };
  }

  function next() { if (cur < sheets.length) { animate(sheets[cur], 1); cur++; updateChrome(); } }
  function prev() { if (cur > 0) { cur--; animate(sheets[cur], 0); updateChrome(); } }

  function goToSheet(target) {
    target = Math.max(0, Math.min(sheets.length, target));
    let lag = 0;
    if (target > cur) for (let i = cur; i < target; i++, lag += 120) animate(sheets[i], 1, { delay: lag });
    else for (let i = cur - 1; i >= target; i--, lag += 120) animate(sheets[i], 0, { delay: lag });
    cur = target;
    updateChrome();
  }
  function goToPoster(idx) { goToSheet(mode === 'spread' ? Math.floor((idx + 1) / 2) : idx); }

  // what the reader sees now: [left, right], each a game index or null
  function visible() {
    if (mode === 'spread') {
      const left = cur === 0 ? null : defs[cur - 1][1];
      const right = cur < defs.length ? defs[cur][0] : null;
      return [left, right];
    }
    return [null, cur < defs.length ? defs[cur][0] : 3];
  }

  function updateChrome() {
    const vis = visible().filter((v) => v !== null);
    focusIdx = primaryIdx();
    [...pager.children].forEach((b, i) => b.setAttribute('aria-current', vis.includes(i) ? 'true' : 'false'));
    play.textContent = '';
    for (const i of vis) {
      const g = GAMES[i];
      const a = el('a');
      a.href = g.href;
      a.textContent = g.name;
      a.style.setProperty('--accent', g.accent);
      a.setAttribute('aria-label', `${g.name} 시작`);
      play.append(a);
    }
    // the contents page is only usable while it is not covered by a turned sheet
    if (toc) { const open = cur === 0; toc.inert = !open; toc.style.pointerEvents = open ? '' : 'none'; }
    // stacked edges: one hairline per sheet still on that side, plus the base page
    const leftCount = mode === 'spread' ? cur + 1 : 0;
    const rightCount = (sheets.length || defs.length) - cur + 1;
    edgeR.style.width = Math.min(6, rightCount * 1.5) + 'px';
    if (edgeL) edgeL.style.width = Math.min(6, leftCount * 1.5) + 'px';
  }

  function openAt(clientX) {
    const r = book.getBoundingClientRect();
    const [left, right] = visible();
    const g = mode === 'spread' ? (clientX - r.left < W ? left : right) : right;
    if (g === null || g === undefined) return;
    open(GAMES[g]);
  }
  function open(g) {
    book.classList.add('opening');
    setTimeout(() => { location.href = g.href; }, reduced() ? 0 : 160);
  }
  addEventListener('pageshow', () => book.classList.remove('opening'));

  // ---------- input ----------
  let p = null; // current press
  book.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || p) return;
    p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), lastX: e.clientX, lastT: performance.now(), v: 0, sheet: null, onButton: !!e.target.closest('button, a') };
  });

  book.addEventListener('pointermove', (e) => {
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    const now = performance.now();
    const dt = Math.max(1, now - p.lastT);
    p.v = 0.7 * p.v + 0.3 * ((e.clientX - p.lastX) / dt);
    p.lastX = e.clientX; p.lastT = now;
    if (!p.sheet && !p.dead) {
      if (Math.abs(dx) < TAP_SLOP || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > TAP_SLOP * 2) p.dead = true; // a vertical gesture: leave it alone
        return;
      }
      const fwd = dx < 0;
      if (fwd ? cur >= sheets.length : cur <= 0) { p.dead = true; return; }
      const s = fwd ? sheets[cur] : sheets[cur - 1];
      if (s.anim) { cancelAnimationFrame(s.anim.raf); s.anim = null; }
      p.sheet = s; p.fwd = fwd; p.tStart = s.t; p.xStart = e.clientX;
      s.active = true; s.dir = fwd ? -1 : 1;
      book.classList.add('dragging');
      try { book.setPointerCapture(e.pointerId); } catch {}
    }
    if (p.sheet && !reduced()) {
      // a full turn is about one page width of travel (a bit more on a spread)
      const span = W * (mode === 'spread' ? 1.25 : 0.95);
      p.sheet.t = Math.max(0, Math.min(1, p.tStart - (e.clientX - p.xStart) / span));
      render(p.sheet);
    }
  });

  function endPress(e, cancelled) {
    if (!p || e.pointerId !== p.id) return;
    const press = p; p = null;
    book.classList.remove('dragging');
    if (press.sheet) {
      const s = press.sheet;
      justDragged = true; setTimeout(() => { justDragged = false; }, 0);
      const moved = (e.clientX - press.xStart) / W; // + right, - left
      let commit;
      if (cancelled) commit = false;
      else if (reduced()) commit = Math.abs(moved) > 0.12 || Math.abs(press.v) > 0.3;
      else if (press.fwd) commit = (s.t > 0.3 || press.v < -0.35) && press.v < 0.35;
      else commit = (s.t < 0.7 || press.v > 0.35) && press.v > -0.35;
      if (press.fwd) {
        if (commit) { cur++; animate(s, 1, { ease: easeOut, dur: 180 + 460 * (1 - s.t) }); }
        else animate(s, 0, { ease: easeOut, dur: 160 + 360 * s.t });
      } else {
        if (commit) { cur--; animate(s, 0, { ease: easeOut, dur: 180 + 460 * s.t }); }
        else animate(s, 1, { ease: easeOut, dur: 160 + 360 * (1 - s.t) });
      }
      updateChrome();
      return;
    }
    if (cancelled || press.dead || press.onButton) return;
    const dist = Math.hypot(e.clientX - press.x0, e.clientY - press.y0);
    const busy = sheets.some((s) => s.anim);
    if (dist < TAP_SLOP && performance.now() - press.t0 < 700 && !busy) openAt(e.clientX);
  }
  book.addEventListener('pointerup', (e) => endPress(e, false));
  book.addEventListener('pointercancel', (e) => endPress(e, true));
  book.addEventListener('dragstart', (e) => e.preventDefault());

  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown') { next(); e.preventDefault(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { prev(); e.preventDefault(); }
    else if (k === 'Home') { goToSheet(0); e.preventDefault(); }
    else if (k === 'End') { goToSheet(sheets.length); e.preventDefault(); }
    else if ((k === 'Enter' || k === ' ') && (document.activeElement === book || document.activeElement === document.body)) {
      const [l, r] = visible();
      const g = r ?? l;
      if (g !== null && g !== undefined) { open(GAMES[g]); e.preventDefault(); }
    }
  });

  // ---------- boot ----------
  GAMES.forEach((g, i) => {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${i + 1}. ${g.name}`);
    b.addEventListener('click', () => goToPoster(i));
    pager.append(b);
  });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) hint.textContent = '드래그나 ← → 로 넘기고, 눌러서 시작';

  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(build, 120); });
  Promise.all(GAMES.map((g) => { const im = new Image(); im.src = g.img; return im.decode().catch(() => {}); }))
    .finally(build);
  build();

  // hooks for the screenshot script (tools/shoot.mjs)
  window.__book = {
    setT(i, t) { const s = sheets[i]; s.active = true; s.dir = -1; s.t = t; render(s); },
    state: () => ({ mode, W, H, cur, n: sheets.length }),
  };
})();
