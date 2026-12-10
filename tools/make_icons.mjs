// The catalog's app icons (home screen, browser tab): icons/icon-192.png, icon-512.png and
// apple-touch-icon.png (180), drawn as HTML and rendered by headless Chrome.
// Usage: node tools/make_icons.mjs
import { launch } from './chrome.mjs';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'icons');
// the finished games' accents, as four bars under the letters
const ACCENTS = ['#ff5ccf', '#e3b341', '#4fb7e6', '#d8402f'];
const html = (n) => `<!doctype html><html><head><meta charset="utf-8"><style>
* { margin: 0; box-sizing: border-box; }
html, body { width: ${n}px; height: ${n}px; overflow: hidden;
  background: radial-gradient(80% 80% at 50% 40%, #2a2735 0%, #121118 70%, #0a090d 100%); }
.mark { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${n * 0.06}px; }
.jh { font: 700 ${n * 0.42}px/0.9 "Avenir Next Condensed", "Avenir Next", sans-serif; color: #ebe8f2; letter-spacing: .02em; }
.bars { display: flex; gap: ${n * 0.035}px; }
.bars i { width: ${n * 0.1}px; height: ${n * 0.035}px; border-radius: ${n * 0.02}px; }
</style></head><body><div class="mark"><div class="jh">JH</div>
<div class="bars">${ACCENTS.map((c) => `<i style="background:${c}"></i>`).join('')}</div></div></body></html>`;

mkdirSync(OUT, { recursive: true });
const tmp = join(ROOT, 'tools/.tmp-icons');
mkdirSync(tmp, { recursive: true });
const c = await launch();
try {
  for (const [n, name] of [[512, 'icon-512.png'], [192, 'icon-192.png'], [180, 'apple-touch-icon.png']]) {
    await c.viewport(n, n);
    const page = join(tmp, `${n}.html`);
    writeFileSync(page, html(n));
    await c.goto(`file://${page}`);
    await c.eval('document.fonts.ready');
    writeFileSync(join(OUT, name), await c.shot('png'));
    console.log(name);
  }
} finally {
  await c.close();
  rmSync(tmp, { recursive: true, force: true });
}
