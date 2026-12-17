import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Serve the app and run each check in a fresh Chrome profile.
export async function withCalculatorBrowser(root, check) {
  const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
  const sharedFiles = new Map([
    ['calculator-dev.js', '../calculator-dev.js'],
    ['calculator-dev.css', '../calculator-dev.css'],
    ['Cable%20Hang%20Calculator/db-labs-logo.png', '../Cable%20Hang%20Calculator/db-labs-logo.png'],
  ]);
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    const type = mime[file.split('.').at(-1)];
    if ((!sharedFiles.has(file) && !/^[a-z0-9-]+\.(html|js|css|png)$/i.test(file)) || !type) {
      response.writeHead(404).end();
      return;
    }
    try {
      const data = await readFile(new URL(sharedFiles.get(file) ?? file, root));
      response.writeHead(200, { 'Content-Type': type }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}/`;
  const profile = await mkdtemp(join(tmpdir(), 'calculator-browser-'));
  const chrome = spawn(process.env.CHROME_BIN ?? (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'), [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  let launchError;
  let socket;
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
    socket = new WebSocket(page.webSocketDebuggerUrl);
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
    await check({ call, evaluate, until, url });
    assert.deepEqual(exceptions, [], 'No uncaught browser errors');
  } finally {
    socket?.close();
    const exited = chrome.pid && chrome.exitCode === null && chrome.signalCode === null
      ? new Promise((resolve) => chrome.once('exit', resolve)) : null;
    chrome.kill();
    server.close();
    await exited;
    await rm(profile, { recursive: true, force: true });
  }
}
