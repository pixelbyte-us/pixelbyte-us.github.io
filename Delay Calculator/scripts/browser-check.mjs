import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withCalculatorBrowser } from '../../test-support/calculator-browser.mjs';

await withCalculatorBrowser(new URL('../', import.meta.url), async ({ call, evaluate, until, url }) => {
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
  `});
  await call('Page.navigate', { url });
  await until("get('basic-method')?.options.length > 0");
  assert.equal(await evaluate("fetch(document.querySelector('header .manual-button').href).then((response) => response.ok)"), true);
  assert.equal(await evaluate("get('calculator-dev-panel').open"), false);
  await evaluate("[...document.querySelectorAll('[data-dev-panel]')].find((button) => button.getClientRects().length).click()");
  await until("/^[a-f0-9]{12}$/.test(get('calculator-build-id').textContent)");
  const buildId = await evaluate("get('calculator-build-id').textContent");
  assert.equal(await evaluate("get('calculator-build-history').querySelector('code').textContent"), buildId);
  await evaluate("get('calculator-dev-panel').querySelector('button').click()");
  assert.equal(await evaluate("get('calculator-dev-panel').open"), false);

  await evaluate("click('[data-mode=advanced]')");
  assert.deepEqual(await evaluate(`[
    document.querySelector('.point-details-logo').getBoundingClientRect().width,
    getComputedStyle(document.querySelector('.calculation-logo')).display,
    getComputedStyle(document.querySelector('.app-footer')).display
  ]`), [82, 'none', 'none']);
  assert.deepEqual(await evaluate(`[
    get('session-name').placeholder, get('new-session').textContent,
    get('session-settings').hidden,
    get('session-name').getBoundingClientRect().width > 0,
    get('new-session').getBoundingClientRect().width > 0,
    get('main-technique').value, get('reference-field').hidden, get('point-list').children.length,
    !!document.querySelector('[data-add=main]')
  ]`), ['Untitled Session', 'New Session', true, true, true, '', true, 1, false]);
  await until("record()?.name === '' && record()?.committed === false");
  const untitledId = await evaluate('record().id');
  await evaluate("get('session-name').focus()");
  await call('Input.insertText', { text: 'Winter Concert' });
  await until(`record()?.name === 'Winter Concert' && record()?.id === ${JSON.stringify(untitledId)}`);
  await evaluate("get('session-name').blur()");
  await until("record()?.committed === true");
  await evaluate(`
    set('main-technique', 'Decca Tree', 'change');
    click('[data-add=secondary]');
  `);
  assert.deepEqual(await evaluate(`[
    get('point-type').value,
    get('point-type').selectedIndex,
    get('point-type').selectedOptions[0].disabled,
    [...get('point-type').options].some((option) => option.value === 'ORTF-3D'),
    [...get('point-type').options].some((option) => option.value === 'Cello')
  ]`), ['', 0, true, true, false]);
  assert.equal(await evaluate("!!get('point-list').firstElementChild.querySelector('[data-remove-point]')"), false);
  await evaluate(`set('point-type', 'ORTF-3D', 'change'); click('[data-add=spot]')`);
  assert.deepEqual(await evaluate(`[
    get('point-type').value,
    get('point-type').selectedIndex,
    get('point-type').selectedOptions[0].disabled,
    get('point-measurement').hidden,
    [...get('point-type').options].some((option) => option.value === 'Cello'),
    [...get('point-type').options].some((option) => option.value === 'ORTF-3D')
  ]`), ['', 0, true, true, true, false]);
  await until("record()?.points[2]?.type === ''");
  assert.equal(await evaluate("get('point-list').lastElementChild.querySelector('[data-remove-point]').textContent"), '×');
  await evaluate("click('#point-list > :last-child [data-remove-point]')");
  await until("record()?.points.length === 2");
  await evaluate(`
    set('venue', 'Recording Hall');
    click('[data-add=spot]');
    set('point-type', 'Cello', 'change');
    set('point-fields-distance', '1');
    click('[data-units=us]');
  `);
  assert.equal(await evaluate("get('download-pdf').disabled"), false);
  assert.equal(await evaluate("get('export-session').disabled"), false);
  await until("record()?.points[2]?.measurements[record().referenceId]?.distance === 1");
  await evaluate("click('#download-pdf')");
  const pdf = await evaluate("lastFile.text()");
  assert.match(pdf, /\/Helvetica/);
  const pdfLabels = [...pdf.matchAll(/<([a-f0-9]+)> Tj/g)]
    .map((match) => Buffer.from(match[1], 'hex').toString('latin1')).join('\n');
  assert.match(pdfLabels, /3\.28084 ft/);
  assert.match(pdfLabels, /68 °F/);
  assert.match(pdfLabels, /2\.91 ms/);
  assert.ok(pdfLabels.split('\n').includes('Recording Hall'));
  const recordedDay = await evaluate('record().createdDay');
  assert.ok(pdfLabels.includes(`Recorded ${recordedDay}`));
  if (process.env.DELAY_TEST_PDF) await writeFile(process.env.DELAY_TEST_PDF, pdf);

  await evaluate("set('session-notes', '東京'); click('#download-pdf')");
  assert.match(await evaluate("lastFile.text()"), /\/Subtype \/Image/);
  await evaluate("set('session-notes', '')");
  await until("record()?.notes === ''");

  await evaluate(`
    const remote = record();
    remote.notes = 'Other tab';
    remote.updatedAt += 1000;
    localStorage.setItem(activeKey(), JSON.stringify(remote));
    click('#point-list [aria-pressed=true]');
  `);
  assert.equal(await evaluate("get('session-select').options.length"), 1);
  assert.deepEqual(await evaluate("[...get('point-method').options].map((option) => option.value)"), ['direct', 'heights']);
  await evaluate(`
    click('[data-units=metric]');
    set('point-method', 'heights', 'change');
    set('point-fields-horizontal', '4');
    set('point-fields-pointHeight', '1');
  `);
  assert.equal(await evaluate("get('point-fields-referenceHeight')"), null);
  assert.match(await evaluate("get('result-note').textContent"), /Enter the Main System Stand Height/);
  await evaluate("set('main-height-standHeight', '4')");
  assert.equal(await evaluate("get('path-value').textContent"), '5 m');
  assert.deepEqual(await evaluate(`[
    ...[...document.querySelectorAll('.calculation-steps strong')].map((value) => value.textContent),
    document.querySelector('.calculation-equations').open
  ]`), ['3 m', '5 m', (await evaluate("get('delay').textContent")) + ' ms', false]);
  await evaluate("click('.calculation-equations summary')");
  assert.equal(await evaluate("document.querySelector('.calculation-equations').open"), true);
  assert.equal(await evaluate(`document.querySelector('[data-calculation="distance"]').textContent`), '√(4² + 3²) ≈ 5 m');
  await until("get('session-select').options.length === 2");
  await evaluate(`
    click('#point-list > :nth-child(2) [data-point]');
    set('point-method', 'heights', 'change');
    set('point-fields-horizontal', '6');
    set('point-fields-pointHeight', '4');
  `);
  assert.equal(await evaluate("get('path-value').textContent"), '6 m');
  assert.equal(await evaluate("get('main-height-standHeight').value"), '4');
  await evaluate("click('#point-list > :nth-child(3) [data-point]')");
  assert.equal(await evaluate("get('path-value').textContent"), '5 m');
  await evaluate("click('#export-session')");
  const backup = await evaluate('lastFile.text()');
  assert.equal(JSON.parse(backup).format, 'recording-delay-session');
  const snapshot = JSON.parse(backup).session;
  assert.equal(snapshot.createdDay, recordedDay);
  assert.equal(snapshot.points[0].standHeight, 4);
  assert.equal(snapshot.points[2].measurements[snapshot.referenceId].horizontal, 4);
  assert.equal(Object.hasOwn(snapshot.points[2].measurements[snapshot.referenceId], 'referenceHeight'), false);
  await evaluate(`(() => {
    const transfer = new DataTransfer();
    transfer.items.add(lastFile);
    const input = get('session-backup-file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  await until(`record()?.id !== ${JSON.stringify(snapshot.id)} && get('session-select').options.length === 3`);
  assert.match(await evaluate("get('conditions').textContent"), /20 °C .* 343\.2 m\/s/);
  assert.equal(await evaluate("get('delay').textContent"), '14.57');
  assert.equal(await evaluate("record().createdDay"), recordedDay);
  assert.equal(await evaluate("get('main-height-standHeight').value"), '4');

  const importedId = await evaluate("record().id");
  await evaluate("set('session-name', 'Dress Rehearsal')");
  await until("record()?.name === 'Dress Rehearsal'");
  assert.deepEqual(await evaluate(`[
    record().id !== ${JSON.stringify(importedId)},
    record().committed,
    JSON.parse(localStorage.getItem('delay-calculator:session:' + ${JSON.stringify(importedId)})).name,
    get('new-session').textContent
  ]`), [true, false, 'Winter Concert', 'New Session']);
  await evaluate(`
    set('session-name', [...get('saved-session-names').options]
      .find((option) => option.dataset.id === ${JSON.stringify(importedId)}).value);
  `);
  await until(`record()?.id === ${JSON.stringify(importedId)} && get('session-name').value === 'Winter Concert'`);
  await evaluate("click('#new-session')");
  await until("record()?.name === '' && record().points.length === 1 && !get('new-session').disabled");
  assert.deepEqual(await evaluate("[get('main-technique').value, document.activeElement.id]"), ['', 'session-name']);
  const previousUntitled = await evaluate("record().id");
  await evaluate("click('#new-session')");
  await until(`record()?.id !== ${JSON.stringify(previousUntitled)} && record()?.name === ''`);
  const newUntitled = await evaluate("record().id");
  await call('Page.reload');
  await until(`record()?.id === ${JSON.stringify(newUntitled)} && get('point-list').children.length === 1`);
  assert.equal(await evaluate(`[...get('session-select').options].some(({ value }) => value === ${JSON.stringify(previousUntitled)})`), true);
  await evaluate("click('#session-toggle')");
  await evaluate(`set('session-select', ${JSON.stringify(importedId)}, 'change')`);
  await until(`record()?.id === ${JSON.stringify(importedId)}`);

  await evaluate(`
    const corrupt = record();
    corrupt.id = 'corrupt';
    delete corrupt.points[0].measurements;
    localStorage.setItem('delay-calculator:session:corrupt', JSON.stringify(corrupt));
    const full = record();
    full.id = 'limit-check';
    full.points = [full.points[0], ...Array.from({ length: 100 }, (_, i) => ({
      id: 'point-' + i, category: 'array', type: 'Cello', name: '', notes: '',
      measurements: { [full.referenceId]: { method: 'direct', distance: 1 } },
    }))];
    full.points.push({ id: 'old-main', category: 'main', type: 'OCT2', name: '', notes: '', measurements: {} });
    full.selectedId = 'point-0';
    localStorage.setItem('delay-calculator:session:limit-check', JSON.stringify(full));
    localStorage.setItem('delay-calculator:active-session', full.id);
  `);
  await call('Page.reload');
  await until("get('measurement-count')?.textContent.startsWith('100 of 100')");
  assert.deepEqual(await evaluate("[get('reference-field').hidden, get('reference').options.length]"), [false, 2]);
  assert.equal(await evaluate("get('storage-notice').hidden"), false);
  assert.equal(await evaluate("document.querySelector('[data-add=spot]').disabled"), true);
  await evaluate("click('#clear-measurement')");
  await until("get('measurement-count').textContent.startsWith('99 of 100')");
  assert.equal(await evaluate("document.querySelector('[data-add=secondary]').disabled"), false);
  assert.equal(await evaluate('localStorage.getItem("delay-calculator:session:corrupt") !== null'), true);

  // The second navigation is controlled by the service worker.
  await until('!!navigator.serviceWorker.controller');
  await call('Network.enable');
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call('Page.reload');
  await until("get('measurement-count')?.textContent.startsWith('99 of 100')");
  await evaluate(`window.confirm = () => false; click('[data-remove-point="point-1"]')`);
  assert.equal(await evaluate("!!document.querySelector('[data-point=point-1]')"), true);
  await evaluate(`window.confirm = () => true; click('[data-remove-point="point-1"]')`);
  await until("get('measurement-count').textContent.startsWith('98 of 100')");
  await until("!record()?.points.some((point) => point.id === 'point-1')");
  assert.equal(await evaluate("!!document.querySelector('[data-point=point-0][aria-pressed=true]')"), true);

  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
  assert.equal(await evaluate("document.querySelector('header .manual-button').getBoundingClientRect().height"), 44);
  const mobileSession = await evaluate("record().id");
  const newSessionButton = await evaluate(`(() => {
    const button = get('new-session');
    button.scrollIntoView({ block: 'center' });
    const { x, y, width, height } = button.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, height };
  })()`);
  assert.ok(newSessionButton.height >= 44);
  const { x, y } = newSessionButton;
  await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(`record()?.id !== ${JSON.stringify(mobileSession)} && record()?.name === '' && record()?.points.length === 1`);
  await evaluate(`set('session-select', ${JSON.stringify(mobileSession)}, 'change')`);
  await until(`record()?.id === ${JSON.stringify(mobileSession)}`);
  await evaluate(`
    click('[data-mode=basic]');
    click('[data-units=us]');
    set('basic-fields-distance', '4', 'change');
  `);
  assert.equal(await evaluate("document.querySelector('.point-details-logo').getBoundingClientRect().width"), 0);
  assert.equal(await evaluate("get('basic-fields-distance').tagName"), 'SELECT');
  assert.deepEqual(await evaluate(`[...get('basic-fields-distance-inches').options].map((option) => option.value)`),
    ['', ...Array.from({ length: 13 }, (_, value) => String(value))]);
  await evaluate("set('basic-fields-distance-inches', '6', 'change')");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('delay-calculator:workspace')).basic.distance"), 1.3716);
  await evaluate("set('basic-fields-distance-inches', '12', 'change')");
  assert.deepEqual(await evaluate("[get('basic-fields-distance').value, get('basic-fields-distance-inches').value]"), ['5', '0']);
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('delay-calculator:workspace')).basic.distance"), 1.524);
  const mobileDelaySize = await evaluate("parseFloat(getComputedStyle(get('delay')).fontSize)");
  assert.ok(mobileDelaySize >= 50);

  await evaluate(`
    set('basic-method', 'heights', 'change');
  `);
  assert.ok(await evaluate("parseFloat(getComputedStyle(get('delay')).fontSize)") < mobileDelaySize);
  await evaluate(`
    click('[data-mode=advanced]');
    set('point-method', 'heights', 'change');
  `);
  assert.equal(await evaluate("get('main-height-standHeight-inches').tagName"), 'SELECT');
  assert.equal(await evaluate("get('point-fields-referenceHeight-inches')"), null);
  await evaluate("click('[data-mode=basic]')");
  assert.equal(await evaluate("get('basic-fields-pointHeight-inches').tagName"), 'SELECT');
  await evaluate(`
    set('basic-fields-horizontal', '4', 'change');
    set('basic-fields-referenceHeight', '4', 'change');
    set('basic-fields-pointHeight', '1', 'change');
  `);
  assert.equal(await evaluate("get('angular-calculation').hidden"), false);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.calculation-steps strong')].slice(0, 2).map((value) => value.textContent)`), ['3 ft', '5 ft']);
  assert.equal(await evaluate("get('angular-calculation').scrollWidth <= get('angular-calculation').clientWidth"), true);
  assert.ok(await evaluate("document.querySelector('.calculation-logo').getBoundingClientRect().width > 0"));
  await evaluate(`
    click('[data-units=metric]');
  `);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.calculation-steps strong')].slice(0, 2).map((value) => value.textContent)`), ['0.9144 m', '1.524 m']);
  await evaluate("set('basic-method', 'direct', 'change')");
  assert.equal(await evaluate("get('angular-calculation').hidden"), true);
  assert.deepEqual(await evaluate("[get('basic-fields-distance').value, get('basic-fields-distance-centimeters').value]"), ['1', '52.4']);
  await evaluate(`
    set('basic-fields-distance', '4', 'change');
    set('basic-fields-distance-centimeters', '37', 'change');
  `);
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('delay-calculator:workspace')).basic.distance"), 4.37);
  await evaluate(`
    set('basic-fields-distance-centimeters', 'custom', 'change');
    set('basic-fields-distance-centimeters-custom', '37.5');
    set('basic-fields-distance', 'custom', 'change');
    set('basic-fields-distance-custom', '63');
  `);
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('delay-calculator:workspace')).basic.distance"), 63.375);
  await call('Emulation.clearDeviceMetricsOverride');
  await until("get('basic-fields-distance').tagName === 'INPUT'");
  assert.equal(await evaluate("get('basic-fields-distance').value"), '63.375');
  await evaluate(`
    click('[data-mode=advanced]');
    click('#session-toggle');
    set('venue', 'Concert Hall');
    set('session-notes', 'Keep with this session only');
    window.confirm = () => false;
    click('#reset-session');
  `);
  assert.equal(await evaluate("get('venue').value"), 'Concert Hall');
  assert.ok(await evaluate("get('point-list').children.length > 1"));
  await until("record()?.venue === 'Concert Hall'");
  const otherBefore = await evaluate(`localStorage.getItem('delay-calculator:session:' + ${JSON.stringify(importedId)})`);
  await evaluate(`window.confirm = () => true; click('#reset-session')`);
  await until("record()?.points.length === 1 && get('point-list').children.length === 1");
  assert.deepEqual(await evaluate(`[
    record().id, record().name, record().committed, record().venue, record().notes,
    get('main-technique').value, get('measurement-count').textContent, get('delay').textContent
  ]`), ['limit-check', '', false, '', '', '', '0 of 100 measurements used', '—']);
  assert.equal(await evaluate(`localStorage.getItem('delay-calculator:session:' + ${JSON.stringify(importedId)})`), otherBefore);

  await evaluate(`(() => {
    const old = JSON.parse(localStorage.getItem('delay-calculator:session:' + ${JSON.stringify(importedId)}));
    old.id = 'legacy-alignment';
    old.selectedId = old.points[2].id;
    old.points[2].measurements[old.referenceId] = { method: 'source', referencePath: 8, pointPath: 3 };
    localStorage.setItem('delay-calculator:session:legacy-alignment', JSON.stringify(old));
    localStorage.setItem('delay-calculator:active-session', old.id);
  })()`);
  await call('Page.reload');
  await until("get('point-fields-distance') && record()?.id === 'legacy-alignment'");
  assert.equal(await evaluate("get('point-method').value"), 'direct');
  assert.equal(await evaluate("get('point-fields-distance').value"), '');
  assert.equal(await evaluate("get('delay').textContent"), '—');
  assert.deepEqual(await evaluate("[...get('point-method').options].map((option) => option.value)"), ['direct', 'heights']);
  await evaluate("set('point-fields-distance', '4', 'input')");
  await until("record().points[2].measurements[record().referenceId]?.method === 'direct'");
  assert.deepEqual(await evaluate("record().points[2].measurements[record().referenceId]"), { method: 'direct', distance: 4 });
});
console.log('Delay Calculator browser checks passed.');
