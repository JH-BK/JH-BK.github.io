// Screenshots and input checks for the catalog page in headless Chrome.
// Usage: node tools/shoot.mjs [outdir]   (default: shots/)
// Phone 390x844 (touch) and desktop 1440x900 (mouse, keyboard): rest, mid-flip, after flip,
// plus checks that a tap opens a game and that the end of a drag does not.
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
const state = () => c.eval('window.__book.state()');
const href = () => c.eval('location.href');
const ready = async () => { await c.goto(url); await c.eval('document.fonts.ready'); await c.sleep(700); };

async function touchDrag(x0, y, x1, ms = 320, hold = false) {
  const n = 14;
  await c.touch('touchStart', x0, y);
  for (let i = 1; i <= n; i++) { await c.sleep(ms / n); await c.touch('touchMove', x0 + (x1 - x0) * i / n, y); }
  if (!hold) await c.touch('touchEnd', x1, y);
}
async function mouseDrag(x0, y, x1, ms = 320, hold = false) {
  const n = 14;
  await c.mouse('mouseMoved', x0, y, 0);
  await c.mouse('mousePressed', x0, y);
  for (let i = 1; i <= n; i++) { await c.sleep(ms / n); await c.mouse('mouseMoved', x0 + (x1 - x0) * i / n, y); }
  if (!hold) await c.mouse('mouseReleased', x1, y, 0);
}
const bookBox = () => c.eval('(() => { const r = document.getElementById("book").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()');

try {
  // ---------------- phone ----------------
  await c.viewport(390, 844, { mobile: true, scale: 2 });
  await ready();
  let s = await state();
  check('phone uses single-page mode', s.mode === 'single', JSON.stringify(s));
  await save('phone-rest');
  let b = await bookBox();
  const midY = b.y + b.h * 0.5;
  await touchDrag(b.x + b.w * 0.85, midY, b.x + b.w * 0.55, 360, true);
  await c.sleep(150);
  await save('phone-midflip');
  await c.touch('touchMove', b.x + b.w * 0.42, midY);
  await c.touch('touchEnd', b.x + b.w * 0.42, midY);
  await c.sleep(900);
  s = await state();
  check('phone swipe left turns one page', s.cur === 1, `cur=${s.cur}`);
  check('phone drag end does not navigate', (await href()) === url);
  await save('phone-after');
  await touchDrag(b.x + b.w * 0.2, midY, b.x + b.w * 0.8, 300);
  await c.sleep(900);
  check('phone swipe right turns back', (await state()).cur === 0);
  for (const t of [0.3, 0.62]) { await c.eval(`window.__book.setT(0, ${t})`); await c.sleep(400); await save(`phone-t${t * 100}`); }
  await ready();
  b = await bookBox();
  // tap opens the game
  await c.touch('touchStart', b.x + b.w / 2, midY); await c.sleep(60); await c.touch('touchEnd', b.x + b.w / 2, midY);
  await c.sleep(600);
  check('phone tap opens Proto Dice', (await href()).endsWith('/proto-dice/'), await href());

  // reduced motion: swipe still changes page, no in-between frames
  await c.reducedMotion(true);
  await ready();
  b = await bookBox();
  await touchDrag(b.x + b.w * 0.85, midY, b.x + b.w * 0.45, 300, true);
  await c.sleep(100);
  await save('phone-reduced-drag');
  await c.touch('touchEnd', b.x + b.w * 0.45, midY);
  await c.sleep(400);
  check('reduced motion swipe turns page', (await state()).cur === 1);
  await c.reducedMotion(false);

  // ---------------- desktop ----------------
  await c.viewport(1440, 900);
  await ready();
  s = await state();
  check('desktop uses spread mode', s.mode === 'spread', JSON.stringify(s));
  await save('desktop-rest');
  b = await bookBox();
  const dy = b.y + b.h * 0.55;
  await mouseDrag(b.x + b.w * 0.92, dy, b.x + b.w * 0.6, 360, true);
  await c.sleep(150);
  await save('desktop-midflip');
  for (let i = 1; i <= 4; i++) { await c.sleep(25); await c.mouse('mouseMoved', b.x + b.w * (0.6 - 0.04 * i), dy); }
  await c.mouse('mouseReleased', b.x + b.w * 0.44, dy, 0);
  await c.sleep(900);
  s = await state();
  check('desktop mouse drag turns one sheet', s.cur === 1, `cur=${s.cur}`);
  check('desktop drag end does not navigate', (await href()) === url);
  await save('desktop-after');
  await c.key('ArrowRight', 'ArrowRight', 39);
  await c.sleep(150);
  await save('desktop-key-midflip');
  await c.sleep(900);
  check('ArrowRight turns a sheet', (await state()).cur === 2);
  await save('desktop-end');
  await c.key('Home', 'Home', 36);
  await c.sleep(1200);
  for (const t of [0.25, 0.72]) { await c.eval(`window.__book.setT(0, ${t})`); await c.sleep(400); await save(`desktop-t${t * 100}`); }
  await ready();
  await c.key('End', 'End', 35);
  await c.sleep(1400);
  await c.key('ArrowLeft', 'ArrowLeft', 37);
  await c.sleep(900);
  check('ArrowLeft turns back', (await state()).cur === 1);
  // click left page of spread 1 = Broadside
  await c.mouse('mouseMoved', b.x + b.w * 0.25, dy, 0);
  await c.mouse('mousePressed', b.x + b.w * 0.25, dy);
  await c.mouse('mouseReleased', b.x + b.w * 0.25, dy, 0);
  await c.sleep(600);
  check('desktop click opens Broadside', (await href()).endsWith('/broadside-play/'), await href());

  // ---------------- other sizes ----------------
  for (const [w, h, name] of [[360, 640, 'phone-small'], [844, 390, 'phone-landscape'], [1024, 1366, 'tablet-portrait']]) {
    await c.viewport(w, h, { mobile: w < 1000, scale: 1 });
    await ready();
    await save(name);
  }
} finally {
  await c.close();
  server.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `FAILURES ${failed}` : 'all checks pass');
process.exit(failed ? 1 : 0);
