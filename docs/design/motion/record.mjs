// Renders premium.html to frames with headless Chrome. Usage:
//   [PAGE=screens-2.html] node record.mjs <frames-dir> [seconds...]   (no seconds: the whole 8 s loop at 30 fps,
//   starting 1.2 s in so the first frame is a full screen)
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [out, ...times] = process.argv.slice(2);
const profile = path.join(tmpdir(), `medapp-record-${process.pid}`);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, '--window-size=1600,1200', 'about:blank',
]);
const port = await new Promise((resolve, reject) => {
  let log = '';
  chrome.stderr.on('data', (d) => {
    log += d;
    const found = log.match(/127\.0\.0\.1:(\d+)\//);
    if (found) resolve(found[1]);
  });
  setTimeout(() => reject(new Error('Chrome did not start')), 20000);
});

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  waiting.get(m.id)?.(m.result);
});
const send = (method, params = {}) =>
  new Promise((r) => {
    waiting.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
const run = (expression) => send('Runtime.evaluate', { expression, awaitPromise: true });

await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: new URL(process.env.PAGE ?? 'premium.html', import.meta.url).href });
await new Promise((r) => setTimeout(r, 2500));
await run('document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))))');

mkdirSync(out, { recursive: true });
const moments = times.length ? times.map(Number) : Array.from({ length: 240 }, (_, i) => (1.2 + i / 30) % 8);
for (const [i, t] of moments.entries()) {
  await run(`seek(${t}); new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(out, `f${String(i).padStart(4, '0')}.png`), Buffer.from(data, 'base64'));
}
ws.close();
chrome.kill();
await new Promise((r) => setTimeout(r, 500));
rmSync(profile, { recursive: true, force: true });
console.log(`${moments.length} frames`);
