// Builds the catalog posters (2:3 portrait) from each game's store art.
// Each poster is laid out in HTML/CSS, rendered by headless Chrome, then encoded to WebP with cwebp.
// Usage: node tools/make_posters.mjs [--keep-png]
// Source art lives in the sibling game repositories (SRC_ROOT, default ~/Source); Proto Dice has no
// store/ folder, so it uses a battle frame, tools/src/proto-dice-play.jpg (see capture_proto_dice.mjs);
// Ieumsae uses a city frame rendered by the game itself, tools/src/ieumsae-city.jpg (see ieumsae_city.gd).
// Hinterland, the water and village simulation (mulgil), uses a frame of its web page, tools/src/mulgil-flow.jpg: in the mulgil repo,
// GPU=1 FILES=1 MOBILE=0 VW=540 VH=960 DSF=2 node tools/webshot.mjs "file://$PWD/index.html?seed=3&years=60&zoom=1.5&clean&look=natural&shot" <outdir>
// (desktop grid 256; wait about 100 s for the 60 years to run before the shot; the clouds drift, so a few
// shots some 25 s apart give a choice of where they stand)
// Hollow Return, the sonar dive (local folder ~/Source/projects/simhae), uses a frame of its web page,
// tools/src/hollow-return-dive.jpg: a maze dive at 142 m with a creature placed below the craft, two pings
// 1.7 s apart and the shot 0.25 s after the second, through that folder's tools/webshot.mjs at GPU=1 VW=540
// VH=960 DSF=2 (the window.__dive hooks stage it)
import { launch } from './chrome.mjs';
import { writeFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = process.env.SRC_ROOT || join(homedir(), 'Source');
const OUT = join(ROOT, 'posters');
const W = 800, H = 1200; // output pixels (2:3)
const keepPng = process.argv.includes('--keep-png');

// crop: a 2:3 window in source pixels (x, y, width); height is width * 1.5.
// wip: a game still being made; its poster says WIP where the others have their number, and the
// catalog shows it in the row of works in progress (the numbers count the finished ones only).
// pixel: pixel art, scaled without smoothing.
const POSTERS = [
  {
    slug: 'proto-dice', no: '01', title: 'PROTO DICE',
    accent: '#ff5ccf', tint: '#120a24',
    src: join(ROOT, 'tools/src/proto-dice-play.jpg'), size: [1030, 2288],
    crop: { x: 15, y: 290, w: 1000 },
  },
  {
    slug: 'broadside', no: '02', title: 'BROADSIDE',
    accent: '#f2c14e', tint: '#06222c',
    src: join(SRC, 'projects/broadside/store/mock-a3-signal.png'), size: [1080, 1920],
    crop: { x: 60, y: 160, w: 960 },
  },
  {
    slug: 'ieumsae', no: '03', title: 'IEUMSAE', native: '이음새',
    accent: '#7fd8ff', tint: '#05060f',
    src: join(ROOT, 'tools/src/ieumsae-city.jpg'), size: [1080, 1920],
    crop: { x: 40, y: 420, w: 1000 },
  },
  {
    slug: 'zanshin', no: '04', title: 'ZANSHIN', native: '殘心',
    accent: '#d8402f', tint: '#08080a',
    src: join(SRC, 'zanshin/store/screenshots/s3_raise.png'), size: [1080, 1920],
    crop: { x: 40, y: 250, w: 1000 },
  },
  {
    // (no native name: 힌터랜드 only spells the title out)
    slug: 'mulgil', wip: true, title: 'HINTERLAND',
    accent: '#a8e08c', tint: '#16291c',
    src: join(ROOT, 'tools/src/mulgil-flow.jpg'), size: [1080, 1920],
    crop: { x: 40, y: 300, w: 1000 },
  },
  {
    // a frame of a sea battle from its web build (~/Source/cheolgak)
    slug: 'ram-rivet', wip: true, title: 'RAM &amp; RIVET', pixel: true,
    accent: '#e8a64a', tint: '#1c130e',
    src: join(ROOT, 'tools/src/ram-rivet-battle.jpg'), size: [620, 930],
    crop: { x: 0, y: 0, w: 620 },
  },
  {
    // a sonar ping in a cave maze, from its web page (~/Source/projects/simhae); no native name, by choice
    slug: 'hollow-return', wip: true, title: 'HOLLOW RETURN',
    accent: '#ffb000', tint: '#140c04',
    src: join(ROOT, 'tools/src/hollow-return-dive.jpg'), size: [1080, 1920],
    crop: { x: 40, y: 260, w: 1000 },
  },
];
const TOTAL = String(POSTERS.filter((p) => !p.wip).length).padStart(2, '0');

// the title shrinks as it grows, so PLAY keeps its place beside it (an entity counts as one letter)
function fontPx(title) {
  const n = title.replace(/&[a-z]+;/g, '&').length;
  return n > 11 ? 74 : n > 7 ? 84 : 96;
}

function html(p) {
  const s = W / p.crop.w; // source px -> poster px
  const img = `width:${p.size[0] * s}px;height:${p.size[1] * s}px;left:${-p.crop.x * s}px;top:${-p.crop.y * s}px`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${p.tint}; }
  .art { position: absolute; ${img};${p.pixel ? ' image-rendering: pixelated;' : ''} }
  .grade { position: absolute; inset: 0;
    background:
      linear-gradient(to bottom, ${p.tint}cc 0%, ${p.tint}00 14%),
      linear-gradient(to top, ${p.tint} 0%, ${p.tint}e6 13%, ${p.tint}8c 23%, ${p.tint}00 38%); }
  .frame { position: absolute; inset: 26px; border: 1.5px solid rgba(255,255,255,.34); }
  .top { position: absolute; top: 50px; left: 56px; right: 56px; display: flex; justify-content: space-between;
    font: 600 21px/1 "Avenir Next", "Helvetica Neue", sans-serif; letter-spacing: .32em; color: rgba(255,255,255,.78); }
  .top b { color: ${p.accent}; font-weight: 700; }
  .bottom { position: absolute; left: 56px; right: 56px; bottom: 62px; color: #fff; }
  h1 { font: 700 ${fontPx(p.title)}px/0.95 "Avenir Next Condensed", "Avenir Next", sans-serif;
    letter-spacing: .05em; text-shadow: 0 4px 24px rgba(0,0,0,.55); white-space: nowrap; }
  h1 small { font: 500 40px/1 "Apple SD Gothic Neo", "Hiragino Mincho ProN", serif; letter-spacing: .1em;
    color: rgba(255,255,255,.72); margin-left: 18px; vertical-align: 10px; }
  /* a long title puts its native name on a line of its own, so PLAY keeps its room */
  h1.long small { display: block; margin: 14px 0 0 4px; }
  .rule { width: 84px; height: 4px; background: ${p.accent}; margin-bottom: 24px; border-radius: 2px; }
  .row { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; }
  .play { flex: none; margin-bottom: 6px; font: 700 20px/1 "Avenir Next", sans-serif; letter-spacing: .26em; color: ${p.accent};
    border: 1.5px solid ${p.accent}; padding: 12px 14px 11px 18px; border-radius: 3px; }
  </style></head><body>
  <img class="art" src="file://${p.src}">
  <div class="grade"></div>
  <div class="frame"></div>
  <div class="top"><span>${p.wip ? '<b>WIP</b>' : `<b>${p.no}</b> / ${TOTAL}`}</span><span>WEB</span></div>
  <div class="bottom">
    <div class="rule"></div>
    <div class="row"><h1${p.title.length > 8 && p.native ? ' class="long"' : ''}>${p.title}${p.native ? `<small>${p.native}</small>` : ''}</h1><div class="play">PLAY</div></div>
  </div>
  </body></html>`;
}

mkdirSync(OUT, { recursive: true });
const tmpDir = join(ROOT, 'tools/.tmp');
mkdirSync(tmpDir, { recursive: true });
const c = await launch();
try {
  await c.viewport(W, H);
  for (const p of POSTERS) {
    const page = join(tmpDir, `${p.slug}.html`);
    writeFileSync(page, html(p));
    await c.goto(`file://${page}`);
    await c.eval('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode())))');
    const png = join(keepPng ? OUT : tmpDir, `${p.slug}.png`);
    writeFileSync(png, await c.shot('png'));
    const webp = join(OUT, `${p.slug}.webp`);
    execFileSync('cwebp', ['-quiet', '-q', '80', '-m', '6', '-sharp_yuv', png, '-o', webp]);
    console.log(`${p.slug}.webp  ${(statSync(webp).size / 1024).toFixed(0)} KB`);
  }
} finally {
  await c.close();
  rmSync(tmpDir, { recursive: true, force: true });
}
