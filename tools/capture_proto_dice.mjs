// Proto Dice has no store/ folder, so its poster art is captured from the live web build.
// The title screen carries the neon logo, which would double the poster's own title, so this plays
// into the first battle and grabs a burst of frames while a thrown die is in flight.
// Usage: node tools/capture_proto_dice.mjs
//   writes tools/.capture/play-00.jpg ... play-11.jpg (1030x2288 each, not committed);
//   copy the best one to tools/src/proto-dice-play.jpg, which make_posters.mjs reads.
// Perks and the map are random per run, so frames differ between runs.
import { launch } from './chrome.mjs';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const outDir = fileURLToPath(new URL('./.capture/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const c = await launch();
const tap = async (x, y) => { await c.touch('touchStart', x, y); await c.sleep(70); await c.touch('touchEnd', x, y); };
try {
  await c.viewport(412, 915, { mobile: true, scale: 2.5 }); // CSS px below are in this 412x915 view
  await c.goto('https://jh-bk.github.io/proto-dice/');
  await c.sleep(22000);         // engine download + first frames under software GL
  await tap(206, 817);          // title: tap to start
  await c.sleep(6000);
  await tap(206, 334);          // starting perk: middle card
  await c.sleep(6000);
  await tap(206, 574);          // map: select the middle battle node...
  await c.sleep(1200);
  await tap(206, 574);          // ...and confirm it
  await c.sleep(6000);
  // pull the die down and slightly left, then let go: it flies up and to the right
  const [x0, y0, x1, y1] = [206, 770, 190, 880];
  await c.touch('touchStart', x0, y0);
  for (let i = 1; i <= 12; i++) { await c.sleep(35); await c.touch('touchMove', x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); }
  await c.sleep(400);
  await c.touch('touchEnd', x1, y1);
  for (let k = 0; k < 12; k++) {
    await c.sleep(120);
    const png = join(outDir, 'frame.png');
    writeFileSync(png, await c.shot());
    const jpg = join(outDir, `play-${String(k).padStart(2, '0')}.jpg`);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', png, '--out', jpg], { stdio: 'ignore' });
    rmSync(png);
  }
  console.log('wrote', outDir);
} finally {
  await c.close();
}
