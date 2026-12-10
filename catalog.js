// Poster catalog. Wide screens show every poster at once (plain links, CSS only).
// Narrow screens show one poster at a time; this script slides between them with swipe,
// mouse drag, arrow keys and the dot buttons. A tap opens the game; the end of a drag does not.
(() => {
  'use strict';

  const track = document.getElementById('track');
  const pager = document.getElementById('pager');
  const hint = document.getElementById('hint');
  const cards = [...track.children].filter((el) => el.classList.contains('card'));   // (not the 'in progress' label)
  const SLOP = 8; // px a press may wander and still count as a tap

  let index = 0;
  let press = null;
  let suppressClick = false;

  const layout = () => getComputedStyle(track).getPropertyValue('--layout').trim();
  const sliding = () => layout() === 'slide';

  function place(dragPx = 0) {
    track.style.transform = sliding() ? `translateX(calc(${-index * 100}% + ${dragPx}px))` : '';
  }

  function go(i) {
    index = Math.max(0, Math.min(cards.length - 1, i));
    place();
    update();
    // the address names the poster in view (one at a time), so it can be shared: /#zanshin
    if (sliding() && started) history.replaceState(null, '', '#' + cards[index].id);
  }
  let started = false;

  function update() {
    const slide = sliding();
    cards.forEach((c, i) => {
      // off-screen slides stay out of the tab order and away from screen readers
      c.inert = slide && i !== index;
    });
    [...pager.children].forEach((b, i) => b.setAttribute('aria-current', String(i === index)));
    const wip = cards[index] && cards[index].classList.contains('wip');
    hint.textContent = slide ? (wip ? '아직 만드는 중인 게임 · 눌러서 해 보기' : '넘기고, 눌러서 시작') : '눌러서 시작';
  }

  cards.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${i + 1}. ${c.querySelector('img').alt}`);
    if (c.classList.contains('wip')) b.classList.add('wip');
    if (c.classList.contains('wip') && !(cards[i - 1] && cards[i - 1].classList.contains('wip'))) b.classList.add('first-wip');
    b.addEventListener('click', () => go(i));
    pager.append(b);
  });

  // ---------- drag / swipe (slide layout only) ----------
  track.addEventListener('pointerdown', (e) => {
    if (!sliding() || e.button !== 0 || press) return;
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, v: 0, lastX: e.clientX, lastT: performance.now(), dragging: false };
  });

  track.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x0, dy = e.clientY - press.y0;
    const now = performance.now();
    press.v = 0.7 * press.v + 0.3 * ((e.clientX - press.lastX) / Math.max(1, now - press.lastT));
    press.lastX = e.clientX; press.lastT = now;
    if (!press.dragging) {
      if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(dy)) return;
      press.dragging = true;
      track.classList.add('dragging');
      try { track.setPointerCapture(e.pointerId); } catch {}
    }
    // past either end the poster only gives a little
    const atEnd = (dx > 0 && index === 0) || (dx < 0 && index === cards.length - 1);
    press.dx = atEnd ? dx * 0.3 : dx;
    place(press.dx);
  });

  function end(e, cancelled) {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (!p.dragging) return;
    track.classList.remove('dragging');
    suppressClick = true; // a mouse drag still ends in a click on the link under it
    setTimeout(() => { suppressClick = false; }, 0);
    const w = track.parentElement.clientWidth;
    let next = index;
    if (!cancelled) {
      if (p.dx < -w * 0.2 || p.v < -0.4) next = index + 1;
      else if (p.dx > w * 0.2 || p.v > 0.4) next = index - 1;
    }
    go(next);
  }
  track.addEventListener('pointerup', (e) => end(e, false));
  track.addEventListener('pointercancel', (e) => end(e, true));
  track.addEventListener('click', (e) => { if (suppressClick) { e.preventDefault(); suppressClick = false; } }, true);

  // ---------- keyboard ----------
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (sliding()) { go(index + step); return; }
    // all posters visible: arrows move focus between them
    const links = cards.map((c) => c.querySelector('a'));
    const at = links.indexOf(document.activeElement);
    links[Math.max(0, Math.min(links.length - 1, at < 0 ? 0 : at + step))].focus();
  });

  // keep the same poster in view when the layout changes
  addEventListener('resize', () => { place(); update(); });
  // a link to one game (https://jh-bk.github.io/#zanshin) opens with its poster in view: slid to it
  // on a phone, given focus and a mark where every poster shows at once
  const fromHash = () => {
    const at = cards.findIndex((c) => '#' + c.id === location.hash);
    if (at < 0) return 0;
    if (!sliding()) { cards[at].classList.add('picked'); cards[at].querySelector('a').focus({ preventScroll: true }); }
    return at;
  };
  go(fromHash());
  started = true;
  addEventListener('hashchange', () => go(fromHash()));
  // a poster opened counts as an event, by game (GoatCounter, when it has loaded)
  cards.forEach((c) => c.querySelector('a').addEventListener('click', () => {
    if (!suppressClick && window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'open/' + c.id, title: c.querySelector('img').alt, event: true });
  }));

  window.__catalog = { state: () => ({ layout: layout(), index }) }; // read by tools/shoot.mjs
})();
