// Proto Dice has no store/ folder, so its poster art is a title-screen capture of the live web build.
// Usage: node tools/capture_proto_dice.mjs   (writes tools/src/proto-dice-title.jpg, 1030x2288)
import { launch } from './chrome.mjs';
import { writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('./src/proto-dice-title.jpg', import.meta.url));
const tmp = out.replace(/\.jpg$/, '.tmp.png');
const c = await launch();
try {
  await c.viewport(412, 915, { mobile: true, scale: 2.5 });
  await c.goto('https://jh-bk.github.io/proto-dice/');
  await c.sleep(25000); // engine download + first frames under software GL
  writeFileSync(tmp, await c.shot());
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', tmp, '--out', out], { stdio: 'ignore' });
  rmSync(tmp);
  console.log('wrote', out);
} finally {
  await c.close();
}
