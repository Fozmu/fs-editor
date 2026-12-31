// Drives the real desktop app. Usage: node e2e/desktop.mjs [path to packaged app]
// Without a path it runs the unpackaged app from dist/ (run `npx vite build` first).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright-core');
} catch {
  pw = require('playwright');
}
const root = path.resolve(import.meta.dirname, '..');
const shots = path.join(import.meta.dirname, 'shots');
mkdirSync(shots, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), 'fs-e2e-'));
const sample = path.join(tmp, 'sample clip.mp4');
execFileSync(require('ffmpeg-static'), ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', sample]);

const packaged = process.argv[2];
const app = await pw._electron.launch({
  executablePath: packaged ? path.resolve(packaged) : require('electron'),
  args: [`--user-data-dir=${path.join(tmp, 'profile')}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(packaged ? [] : [root])],
});
const errors = [];
app.on('window', (w) => w.on('pageerror', (e) => errors.push(e.message)));
const ok = (m) => console.log('ok   ' + m);
/** Polls until fn() equals want, since windows sync asynchronously. */
const eventually = async (fn, want, what) => {
  let got;
  for (let i = 0; i < 50; i++) {
    got = await fn();
    if (got === want) return ok(what);
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(got, want, what);
};
const clips = (w) => w.locator('.clip').count();

try {
  const main = await app.firstWindow();
  await main.waitForSelector('.app');
  await main.evaluate(() => localStorage.setItem('fs-tour-done', '1'));
  await main.reload();
  await main.waitForSelector('.whatsnew');
  await main.keyboard.press('Escape');
  console.log('platform', process.platform, await main.evaluate(() => navigator.userAgent));

  // Record which window owns each file dialog instead of showing it.
  await app.evaluate(({ dialog }, file) => {
    globalThis.owners = [];
    dialog.showOpenDialog = async (w) => (globalThis.owners.push(w.id), { canceled: false, filePaths: [file] });
    dialog.showSaveDialog = async (w) => (globalThis.owners.push(w.id), { canceled: true });
  }, sample);
  const idOf = async (w) => (await app.browserWindow(w)).evaluate((b) => b.id);

  await main.click('.bin-tools .btn.primary');
  await main.waitForSelector('.bin-item', { timeout: 30000 });
  await main.dblclick('.bin-item');
  await main.waitForSelector('.clip');
  await main.click('.clip');

  const box = (s) => main.locator(s).boundingBox();
  const [lib, insp, viewer] = [await box('.left'), await box('.right'), await box('.viewer')];
  assert.ok(insp.y > lib.y + lib.height && Math.abs(insp.x - lib.x) < 2 && viewer.x > lib.x + lib.width && viewer.height > lib.height + insp.height);
  ok('library over clip settings on the left, viewer on the right');
  const vis = await main.evaluate(() => document.querySelector('.export-btn').getBoundingClientRect().right <= innerWidth);
  assert.ok(vis);
  ok('Export button is on screen');
  await main.waitForTimeout(800);
  await main.screenshot({ path: path.join(shots, 'main.png') });

  await main.click('.clip', { button: 'right' });
  const [pop] = await Promise.all([app.waitForEvent('window'), main.click('text=Open in new window')]);
  await pop.waitForSelector('.clip', { timeout: 20000 });
  assert.notEqual(await idOf(main), await idOf(pop));
  ok('clip opened in a separate window');
  assert.equal(await pop.locator('.clip.offline').count(), 0);
  ok('media loads in the pop-out');
  await main.click('.vtab >> nth=0');

  await pop.click('.clip');
  await pop.keyboard.press('Control+d');
  await eventually(() => clips(pop), 2, 'edit in the pop-out');
  await eventually(() => clips(main), 1, 'main video untouched');
  await main.click('.vtab >> nth=1');
  await eventually(() => clips(main), 2, 'pop-out edit arrived in the main window');
  await main.keyboard.press('Control+a');
  await main.keyboard.press('Delete');
  await eventually(() => clips(pop), 0, 'main window edit arrived in the pop-out');
  await main.keyboard.press('Control+z');
  await eventually(() => clips(main), 2, 'undo in the main window');
  await eventually(() => clips(pop), 2, 'undo arrived in the pop-out');
  await main.click('.vtab >> nth=0');
  await pop.screenshot({ path: path.join(shots, 'popout.png') });

  // Menu bar: on Windows each window has its own.
  const menu = (w, label) =>
    app.browserWindow(w).then((h) => h.evaluate((b, l) => {
      const { Menu } = process.mainModule.require('electron');
      const find = (m) => m.items.flatMap((i) => [i, ...(i.submenu ? find(i.submenu) : [])]);
      const item = find(Menu.getApplicationMenu()).find((i) => i.label.startsWith(l));
      item.click(undefined, b, b.webContents);
    }, label));
  await menu(pop, 'Export');
  await pop.waitForSelector('.modal');
  assert.equal(await main.locator('.modal').count(), 0);
  ok('pop-out menu acts on the pop-out');
  await pop.keyboard.press('Escape');

  await app.evaluate(() => void (globalThis.owners.length = 0));
  await pop.keyboard.press('Control+s');
  await eventually(() => app.evaluate(() => globalThis.owners[0]), await idOf(pop), 'file dialogs belong to the window that asked');

  // Popping out the same video again focuses the open window instead of adding one.
  await main.click('.vtab >> nth=1');
  await main.click('[title="Open this video in its own window"]');
  await main.waitForTimeout(700);
  assert.equal(app.windows().length, 2);
  ok('a video opens in one window only');

  await main.click('.vtab >> nth=0');
  const gone = app.waitForEvent('close').then(() => true);
  await (await app.browserWindow(main)).evaluate((b) => b.close());
  assert.ok(await Promise.race([gone, new Promise((r) => setTimeout(() => r(false), 10000))]));
  ok('closing the main window closes the app');
  assert.deepEqual(errors, []);
  ok('no page errors');
} catch (e) {
  console.error(e, errors);
  for (const [i, w] of app.windows().entries()) await w.screenshot({ path: path.join(shots, `fail-${i}.png`) }).catch(() => {});
  process.exit(1);
}
process.exit(0);
