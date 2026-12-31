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
execFileSync(require('ffmpeg-static'), ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', "aevalsrc='0.8*sin(440*2*PI*t)*abs(sin(3*t))':s=48000", '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', sample]);
const song = path.join(tmp, 'song.wav');
execFileSync(require('ffmpeg-static'), ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', "aevalsrc='0.8*sin(300*2*PI*t)*abs(sin(5*t))':s=44100", '-t', '6', song]);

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
/** Whether the clip's strip shows a waveform: columns of clearly different height in the waveform colour. */
const wave = (w, sel) =>
  w.locator(sel).first().evaluate((el) => {
    const c = el.querySelector('canvas.strip');
    if (!c?.width || !c.height) return false;
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const top = el.closest('.audio') ? 0 : Math.floor(c.height * 0.66);
    const heights = [];
    for (let x = 0; x < c.width; x += 2) {
      let n = 0;
      for (let y = top; y < c.height; y++) {
        const [r, g, b, a] = data.subarray((y * c.width + x) * 4);
        if (a > 150 && g > r + 20 && g > b + 8 && g > 190 && r > 110 && b > 150) n++;
      }
      heights.push(n);
    }
    return Math.max(...heights) - Math.min(...heights) > 5;
  });
const savedPeaks = (w) =>
  w.evaluate(
    () =>
      new Promise((res) => {
        const o = indexedDB.open('fs-editor');
        o.onsuccess = () => {
          const q = o.result.transaction('meta').objectStore('meta').getAllKeys();
          q.onsuccess = () => (o.result.close(), res(q.result.filter((k) => String(k).startsWith('peaks:')).length));
        };
      }),
  );
const clips = (w) => w.locator('.clip').count();

try {
  const main = await app.firstWindow();
  await main.waitForSelector('.app');
  await main.evaluate(() => localStorage.setItem('fs-tour-done', '1'));
  await main.reload();
  await main.waitForSelector('.whatsnew');
  const { version } = require('../package.json');
  assert.equal(await main.locator('.wn-table thead th').last().innerText(), version);
  ok("What's New compares this version with the one before");
  await main.screenshot({ path: path.join(shots, 'whatsnew.png') });
  // Shrink the page itself: a real window can't get this small everywhere.
  const fits = await main.evaluate(() => {
    const card = document.querySelector('.whatsnew');
    card.style.maxHeight = '260px';
    const list = card.querySelector('.wn-scroll');
    list.scrollTop = 1e6;
    const c = card.getBoundingClientRect();
    const b = card.querySelector('.tour-foot button').getBoundingClientRect();
    const last = list.querySelector('tr:last-child').getBoundingClientRect();
    return { scrolls: list.scrollTop > 0, button: b.bottom <= c.bottom, last: last.bottom <= list.getBoundingClientRect().bottom + 1 };
  });
  assert.deepEqual(fits, { scrolls: true, button: true, last: true });
  ok("What's New scrolls when it doesn't fit");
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

  await eventually(() => wave(main, '.clip'), true, 'waveform in the main window');
  await eventually(() => savedPeaks(main), 1, 'sound analysis is saved');

  await main.click('.clip', { button: 'right' });
  const [pop] = await Promise.all([app.waitForEvent('window'), main.click('text=Open in new window')]);
  await pop.waitForSelector('.clip', { timeout: 20000 });
  assert.notEqual(await idOf(main), await idOf(pop));
  ok('clip opened in a separate window');
  assert.equal(await pop.locator('.clip.offline').count(), 0);
  ok('media loads in the pop-out');
  await eventually(() => wave(pop, '.clip'), true, 'waveform in the pop-out');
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

  await app.evaluate(({ dialog }, file) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })), song);
  await pop.click('.bin-tools .btn.primary');
  await pop.locator('.bin-item').nth(1).dblclick();
  await eventually(() => clips(pop), 3, 'audio file added in the pop-out');
  await eventually(() => wave(pop, '.clip[title^="song.wav"]'), true, 'audio waveform in the pop-out');
  await pop.screenshot({ path: path.join(shots, 'popout-audio.png') });

  // Leave a gap across picture and sound, then close it with E.
  const spans = () => pop.locator('.clip').evaluateAll((els) => els.map((el) => [parseFloat(el.style.left), parseFloat(el.style.width)].map(Math.round).join('+')).sort().join(' '));
  const biggestGap = () =>
    pop.locator('.clip').evaluateAll((els) => {
      let end = 0;
      let gap = 0;
      for (const [l, w] of els.map((el) => [parseFloat(el.style.left), parseFloat(el.style.width)]).sort((a, b) => a[0] - b[0])) {
        gap = Math.max(gap, l - end);
        end = Math.max(end, l + w);
      }
      return Math.round(gap);
    });
  await pop.keyboard.press('Escape');
  await pop.keyboard.press('Home');
  for (let i = 0; i < 2; i++) await pop.keyboard.press('Shift+ArrowRight');
  await pop.keyboard.press('s');
  for (let i = 0; i < 2; i++) await pop.keyboard.press('Shift+ArrowRight');
  await pop.keyboard.press('s');
  const all = await clips(pop);
  // Remove what lies between the two cuts, on every track.
  const cuts = await pop.locator('.clip').evaluateAll((els) => [...new Set(els.map((el) => parseFloat(el.style.left)))].sort((a, b) => a - b));
  const middle = await pop.locator('.clip').evaluateAll((els, x) => els.filter((el) => Math.abs(parseFloat(el.style.left) - x) < 1).map((el) => el.dataset.clip), cuts[1]);
  for (const [i, id] of middle.entries()) await pop.click(`[data-clip="${id}"]`, i ? { modifiers: ['Shift'] } : {});
  await pop.keyboard.press('Delete');
  await eventually(() => clips(pop), all - middle.length, 'cut out the middle');
  assert.ok((await biggestGap()) > 5);
  const open = await spans();
  await pop.screenshot({ path: path.join(shots, 'gap-open.png') });
  await pop.keyboard.press('e');
  await eventually(biggestGap, 0, 'E closes the gap on all tracks');
  await pop.screenshot({ path: path.join(shots, 'gap-closed.png') });
  await pop.keyboard.press('Control+z');
  await eventually(spans, open, 'one undo brings the gap back');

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
