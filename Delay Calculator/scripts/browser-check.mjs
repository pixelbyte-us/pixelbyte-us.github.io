import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = new URL('../', import.meta.url);
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
  const type = mime[file.split('.').at(-1)];
  if (!/^[a-z0-9-]+\.(html|js|css|png)$/i.test(file) || !type) {
    response.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL(file, root));
    response.writeHead(200, { 'Content-Type': type }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = await mkdtemp(join(tmpdir(), 'recording-delay-browser-'));
const chrome = spawn(process.env.CHROME_BIN ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'), [
  '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let launchError;
chrome.on('error', (error) => { launchError = error; });

try {
  let port;
  for (let attempt = 0; attempt < 50 && !port; attempt++) {
    if (launchError) throw launchError;
    try { port = (await readFile(`${profile}/DevToolsActivePort`, 'utf8')).split('\n')[0]; }
    catch { await delay(150); }
  }
  assert.ok(port, 'Chrome debugging port should start');
  const [page] = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json());
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  const requests = new Map();
  const exceptions = [];
  let sequence = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails);
    const pending = requests.get(message.id);
    if (!pending) return;
    requests.delete(message.id);
    if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
    else pending.resolve(message.result);
  });
  function call(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      requests.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  async function until(expression) {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (await evaluate(expression)) return;
      await delay(50);
    }
    throw new Error(`Browser condition timed out: ${expression}`);
  }

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (${Boolean(process.env.DELAY_TEST_LOCK_FALLBACK)}) {
      Object.defineProperty(navigator, 'locks', { value: undefined });
    }
    const get = (id) => document.getElementById(id);
    const click = (selector) => document.querySelector(selector).click();
    const set = (id, value, type = 'input') => {
      get(id).value = value;
      get(id).dispatchEvent(new Event(type, { bubbles: true }));
    };
    const record = () => {
      const id = localStorage.getItem('delay-calculator:active-session');
      return JSON.parse(localStorage.getItem('delay-calculator:session:' + id));
    };
    const activeKey = () => 'delay-calculator:session:' + record().id;
    HTMLAnchorElement.prototype.click = function() {};
    const objectURL = URL.createObjectURL;
    URL.createObjectURL = function(file) {
      window.lastFile = file;
      return objectURL.call(this, file);
    };
    window.confirm = () => true;
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(success) { success({ coords: { latitude: 35, longitude: -111 } }); }
    } });
    const originalFetch = fetch;
    window.fetch = async (request, options) => {
      if (request.hostname !== 'api.open-meteo.com') return originalFetch(request, options);
      await new Promise((resolve) => { window.releaseWeather = resolve; });
      return new Response(JSON.stringify({ current: { temperature_2m: 30, time: Date.now() / 1000 } }));
    };
  `});
  await call('Page.navigate', { url });
  await until("get('basic-method')?.options.length > 0");
  await evaluate(`
    click('[data-mode=advanced]');
    set('session-name', 'Winter Concert');
    click('[data-add=array]');
    set('point-type', 'Cello');
    set('point-fields-distance', '1');
    click('[data-units=us]');
  `);
  assert.equal(await evaluate("get('download-pdf').disabled"), true);
  await until("record()?.points[1]?.measurements[record().referenceId]?.distance === 1");
  await evaluate('releaseWeather()');
  await until("record()?.air?.celsius === 30 && !get('download-pdf').disabled");
  await evaluate("click('#download-pdf')");
  const pdf = await evaluate("lastFile.text()");
  assert.match(pdf, /\/Helvetica/);
  const pdfLabels = [...pdf.matchAll(/<([a-f0-9]+)> Tj/g)]
    .map((match) => Buffer.from(match[1], 'hex').toString('latin1')).join('\n');
  assert.match(pdfLabels, /3\.28084 ft/);
  assert.match(pdfLabels, /86 °F/);
  if (process.env.DELAY_TEST_PDF) await writeFile(process.env.DELAY_TEST_PDF, pdf);

  await evaluate(`
    const remote = record();
    remote.notes = 'Other tab';
    remote.updatedAt += 1000;
    localStorage.setItem(activeKey(), JSON.stringify(remote));
    click('#point-list [aria-pressed=true]');
  `);
  assert.equal(await evaluate("get('session-select').options.length"), 1);
  await evaluate(`
    click('[data-units=metric]');
    set('point-method', 'source', 'change');
    set('point-fields-referencePath', '8');
    set('point-fields-pointPath', '3');
  `);
  assert.match(await evaluate("get('result-note').textContent"), /Delay the point mic/);
  await until("get('session-select').options.length === 2");
  await evaluate("click('#export-session')");
  const backup = await evaluate('lastFile.text()');
  assert.equal(JSON.parse(backup).format, 'recording-delay-session');
  const snapshot = JSON.parse(backup).session;
  assert.equal(snapshot.points[1].measurements[snapshot.referenceId].referencePath, 8);
  await evaluate(`(() => {
    const transfer = new DataTransfer();
    transfer.items.add(lastFile);
    const input = get('session-backup-file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  await until(`record()?.id !== ${JSON.stringify(snapshot.id)} && get('session-select').options.length === 3`);
  assert.equal(await evaluate("record().air.celsius"), 30);

  await evaluate(`
    const corrupt = record();
    corrupt.id = 'corrupt';
    delete corrupt.points[0].measurements;
    localStorage.setItem('delay-calculator:session:corrupt', JSON.stringify(corrupt));
    const full = record();
    full.id = 'limit-check';
    full.air = { celsius: 20, source: 'default' };
    full.points = [full.points[0], ...Array.from({ length: 100 }, (_, i) => ({
      id: 'point-' + i, category: 'array', type: 'Cello', name: '', notes: '',
      measurements: { [full.referenceId]: { method: 'direct', distance: 1 } },
    }))];
    full.selectedId = 'point-0';
    localStorage.setItem('delay-calculator:session:limit-check', JSON.stringify(full));
    localStorage.setItem('delay-calculator:active-session', full.id);
  `);
  await call('Page.reload');
  await until("get('measurement-count')?.textContent.startsWith('100 of 100')");
  assert.equal(await evaluate("get('storage-notice').hidden"), false);
  assert.equal(await evaluate("document.querySelector('[data-add=array]').disabled"), true);
  await evaluate("click('#clear-measurement')");
  await until("get('measurement-count').textContent.startsWith('99 of 100')");
  assert.equal(await evaluate("document.querySelector('[data-add=array]').disabled"), false);
  assert.equal(await evaluate('localStorage.getItem("delay-calculator:session:corrupt") !== null'), true);

  // The second navigation is controlled by the service worker.
  await until('!!navigator.serviceWorker.controller');
  await call('Network.enable');
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call('Page.reload');
  await until("get('measurement-count')?.textContent.startsWith('99 of 100')");
  assert.deepEqual(exceptions, []);
  console.log('Browser checks passed: saved temperature, searchable PDF, alignment, backup, corrupt record, cap and offline restore.');
  socket.close();
} finally {
  chrome.kill();
  server.close();
  if (chrome.exitCode === null && chrome.signalCode === null && chrome.pid) {
    await new Promise((resolve) => chrome.once('exit', resolve));
  }
  await rm(profile, { recursive: true, force: true });
}
