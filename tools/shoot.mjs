// Screenshots and input checks for the catalog page in headless Chrome.
// Usage: node tools/shoot.mjs [outdir]   (default: shots/)
// Phone 390x844 (touch slider: rest, mid-swipe, after), desktop 1440x900 (every poster: the finished
// games in a row, the works in progress below),
// 360x640, 844x390 and 1024x1366, plus checks that every layout fits without scrolling, that a tap
// or click opens the game and that the end of a drag does not.
import { launch } from './chrome.mjs';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const out = process.argv[2] || join(ROOT, 'shots');
mkdirSync(out, { recursive: true });
// serve the folder like GitHub Pages would; game paths answer 404 but keep their URL
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = createServer((req, res) => {
  let f = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('<title>404</title>'); return; }
  res.writeHead(200, { 'content-type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const c = await launch();
// wait for two frames and capture twice: under software GL the first capture after a quiet spell can be an old frame
const save = async (name) => { await c.eval('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'); await c.shot(); await c.sleep(60); writeFileSync(join(out, name + '.png'), await c.shot()); console.log('shot', name); };
const state = () => c.eval('window.__catalog.state()');
const href = () => c.eval('location.href');
const ready = async () => { await c.goto(url); await c.eval('document.fonts.ready'); await c.sleep(500); };

async function touchDrag(x0, y, x1, ms = 320, hold = false) {
  const n = 14;
  await c.touch('touchStart', x0, y);
  for (let i = 1; i <= n; i++) { await c.sleep(ms / n); await c.touch('touchMove', x0 + (x1 - x0) * i / n, y); }
  if (!hold) await c.touch('touchEnd', x1, y);
}
async function mouseDrag(x0, y, x1, ms = 320) {
  const n = 14;
  await c.mouse('mouseMoved', x0, y, 0);
  await c.mouse('mousePressed', x0, y);
  for (let i = 1; i <= n; i++) { await c.sleep(ms / n); await c.mouse('mouseMoved', x0 + (x1 - x0) * i / n, y); }
  await c.mouse('mouseReleased', x1, y, 0);
}
const cardBox = (i) => c.eval(`(() => { const r = document.querySelectorAll('.card a')[${i}].getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);

// every poster that should be visible lies inside the viewport, and nothing scrolls
async function fits(name, expectVisible) {
  const r = await c.eval(`(() => {
    const vw = innerWidth, vh = innerHeight;
    const boxes = [...document.querySelectorAll('.card a')].map((a) => a.getBoundingClientRect());
    const inside = boxes.filter((b) => b.left >= -1 && b.top >= -1 && b.right <= vw + 1 && b.bottom <= vh + 1 && b.width > 0);
    const se = document.scrollingElement;
    return { inside: inside.length, w: Math.round(boxes[0].width), h: Math.round(boxes[0].height),
      scroll: se.scrollHeight > vh + 1 || se.scrollWidth > vw + 1 };
  })()`);
  check(`${name}: ${expectVisible} poster(s) fully on screen, no scroll`, r.inside === expectVisible && !r.scroll, JSON.stringify(r));
}

try {
  // ---------------- phone: slider ----------------
  await c.viewport(390, 844, { mobile: true, scale: 2 });
  await ready();
  let s = await state();
  check('phone uses the slider', s.layout === 'slide', JSON.stringify(s));
  await fits('phone', 1);
  await save('phone-rest');
  let b = await cardBox(0);
  const midY = b.y + b.h * 0.5;
  await touchDrag(b.x + b.w * 0.8, midY, b.x + b.w * 0.35, 300, true);
  await c.sleep(100);
  await save('phone-midswipe');
  await c.touch('touchEnd', b.x + b.w * 0.35, midY);
  await c.sleep(450);
  check('phone swipe left shows the next poster', (await state()).index === 1);
  check('phone drag end does not navigate', (await href()).split('#')[0] === url);   // (the address names the poster in view: #broadside)
  await save('phone-after');
  await touchDrag(b.x + b.w * 0.2, midY, b.x + b.w * 0.8, 300);
  await c.sleep(450);
  check('phone swipe right goes back', (await state()).index === 0);
  await touchDrag(b.x + b.w * 0.6, midY, b.x + b.w * 0.9, 300); // already at the first poster
  await c.sleep(450);
  check('phone swipe past the first poster stays put', (await state()).index === 0);
  await c.key('ArrowRight', 'ArrowRight', 39);
  await c.sleep(400);
  check('ArrowRight moves on', (await state()).index === 1);
  await c.eval('document.querySelectorAll(".pager button")[3].click()');
  await c.sleep(400);
  check('dot button jumps to Zanshin', (await state()).index === 3);
  await fits('phone at Zanshin', 1);
  await c.key('ArrowLeft', 'ArrowLeft', 37);
  await c.sleep(400);
  check('ArrowLeft goes back', (await state()).index === 2);
  b = await cardBox(2);
  await c.touch('touchStart', b.x + b.w / 2, midY); await c.sleep(60); await c.touch('touchEnd', b.x + b.w / 2, midY);
  await c.sleep(600);
  check('phone tap opens Ieumsae', (await href()).endsWith('/ieumsae-play/'), await href());

  // mouse drag on a narrow window must not end in a click on the poster
  await c.viewport(390, 844);
  await ready();
  b = await cardBox(0);
  await mouseDrag(b.x + b.w * 0.8, midY, b.x + b.w * 0.3, 300);
  await c.sleep(450);
  check('mouse drag slides without opening the game', (await state()).index === 1 && (await href()).split('#')[0] === url, await href());

  // reduced motion: no slide animation, swipe still works
  await c.viewport(390, 844, { mobile: true, scale: 2 });
  await c.reducedMotion(true);
  await ready();
  check('reduced motion turns the slide transition off', (await c.eval('getComputedStyle(document.getElementById("track")).transitionDuration')) === '0s');
  b = await cardBox(0);
  await touchDrag(b.x + b.w * 0.8, midY, b.x + b.w * 0.3, 300);
  await c.sleep(100);
  check('reduced motion swipe switches at once', (await state()).index === 1);
  await c.reducedMotion(false);

  // ---------------- desktop: one row ----------------
  await c.viewport(1440, 900);
  await ready();
  s = await state();
  check('desktop shows a row', s.layout === 'row', JSON.stringify(s));
  const ALL = (readFileSync(join(ROOT, 'index.html'), 'utf8').match(/class="card/g) || []).length;   // every poster on the page
  await fits('desktop', ALL);
  await save('desktop');
  b = await cardBox(1);
  await c.mouse('mouseMoved', b.x + b.w / 2, b.y + b.h / 2, 0);
  await c.sleep(350);
  await save('desktop-hover');
  await c.mouse('mousePressed', b.x + b.w / 2, b.y + b.h / 2);
  await c.mouse('mouseReleased', b.x + b.w / 2, b.y + b.h / 2, 0);
  await c.sleep(600);
  check('desktop click opens Broadside', (await href()).endsWith('/broadside-play/'), await href());

  // ---------------- other sizes ----------------
  for (const [w, h, name, layout, visible] of [[360, 640, 'phone-small', 'slide', 1], [844, 390, 'phone-landscape', 'row', ALL], [1024, 1366, 'tablet-portrait', 'grid', ALL]]) {
    await c.viewport(w, h, { mobile: w < 1000, scale: 1 });
    await ready();
    check(`${name} uses ${layout}`, (await state()).layout === layout);
    await fits(name, visible);
    await save(name);
  }
} finally {
  await c.close();
  server.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `FAILURES ${failed}` : 'all checks pass');
process.exit(failed ? 1 : 0);
