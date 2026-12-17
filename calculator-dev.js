const config = document.querySelector('script[data-build-files]');
const assets = config.dataset.buildFiles.trim().split(/\s+/).sort();
const historyKey = `calculator:builds:${new URL('.', location.href).pathname}`;
const panel = document.createElement('dialog');
panel.id = 'calculator-dev-panel';
panel.className = 'calculator-dev-panel';
panel.setAttribute('aria-labelledby', 'calculator-dev-title');
panel.innerHTML = `
  <header>
    <h2 id="calculator-dev-title">Build details</h2>
    <form method="dialog"><button type="submit">Close</button></form>
  </header>
  <dl><dt>Build ID</dt><dd id="calculator-build-id" aria-live="polite">Checking…</dd></dl>
  <section id="calculator-build-history" hidden>
    <h3>Recently inspected builds</h3>
    <ul></ul>
  </section>`;
document.body.append(panel);

async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getBuildId() {
  // Hash the responses this browser receives, including files served by an offline cache.
  const fingerprints = await Promise.all(assets.map(async (asset) => {
    const response = await fetch(asset);
    if (!response.ok) throw new Error('Build file is unavailable.');
    return [asset, await sha256(await response.arrayBuffer())];
  }));
  const manifest = new TextEncoder().encode(JSON.stringify(fingerprints));
  return (await sha256(manifest)).slice(0, 12);
}

function recordBuild(id) {
  let history = [];
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) {
      history = saved.filter((entry) => /^[a-f0-9]{12}$/.test(entry?.id) && Number.isFinite(Date.parse(entry?.seen)));
    }
  } catch { /* The current build can still be displayed. */ }
  history = [{ id, seen: new Date().toISOString() }, ...history.filter((entry) => entry.id !== id)].slice(0, 5);
  try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch { /* History lasts only for this view. */ }
  return history;
}

async function showBuild() {
  const readout = panel.querySelector('#calculator-build-id');
  try {
    const id = await getBuildId();
    readout.textContent = id;
    const history = recordBuild(id);
    const section = panel.querySelector('#calculator-build-history');
    section.hidden = false;
    section.querySelector('ul').replaceChildren(...history.map((entry) => {
      const item = document.createElement('li');
      const build = document.createElement('code');
      build.textContent = entry.id;
      const date = document.createElement('time');
      date.dateTime = entry.seen;
      date.textContent = new Date(entry.seen).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      item.append(build, date);
      return item;
    }));
  } catch {
    readout.textContent = 'Unavailable in this preview';
  }
}

let buildRequest;
for (const button of document.querySelectorAll('[data-dev-panel]')) {
  button.addEventListener('click', () => {
    panel.showModal();
    buildRequest ??= showBuild();
  });
}
