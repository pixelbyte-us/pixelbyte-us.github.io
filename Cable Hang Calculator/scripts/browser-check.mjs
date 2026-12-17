import assert from 'node:assert/strict';
import { withCalculatorBrowser } from '../../test-support/calculator-browser.mjs';

await withCalculatorBrowser(new URL('../', import.meta.url), async ({ call, evaluate, until, url }) => {
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const get = (id) => document.getElementById(id);
    const set = (id, value, event = 'change') => {
      get(id).value = value;
      get(id).dispatchEvent(new Event(event, { bubbles: true }));
    };
    const choose = (name, value) => document.querySelector('input[name="' + name + '"][value="' + value + '"]').click();
    const cableLength = () => get('length').textContent.trim();
    const diagramColor = (x, y) => {
      const canvas = get('diagram');
      return [...canvas.getContext('2d').getImageData(
        Math.floor(x * canvas.width / 500), Math.floor(y * canvas.height / 318), 1, 1,
      ).data].slice(0, 3);
    };
  ` });
  await call('Page.navigate', { url });
  await until("!!get('anchorHeight-m')");
  assert.equal(await evaluate("get('anchorHeight-m').tagName"), 'SELECT');
  assert.equal(await evaluate("document.querySelectorAll('.inputs input[type=number], .inputs input[type=range]').length"), 0);
  assert.equal(await evaluate("get('mic-settings').open"), false);
  assert.equal(await evaluate("get('sag-settings').open"), false);
  assert.equal(await evaluate("fetch(document.querySelector('header .manual-button').href).then((response) => response.ok)"), true);
  assert.equal(await evaluate("get('calculator-dev-panel').open"), false);
  await evaluate("[...document.querySelectorAll('[data-dev-panel]')].find((button) => button.getClientRects().length).click()");
  await until("/^[a-f0-9]{12}$/.test(get('calculator-build-id').textContent)");
  const buildId = await evaluate("get('calculator-build-id').textContent");
  assert.equal(await evaluate("get('calculator-build-history').querySelector('code').textContent"), buildId);
  await evaluate("get('calculator-dev-panel').querySelector('button').click()");
  assert.equal(await evaluate("get('calculator-dev-panel').open"), false);

  await evaluate(`
    set('anchorHeight-m', '8');
    set('capsuleHeight-m', '5');
    set('horizontal-m', '4');
  `);
  assert.match(await evaluate("get('sag-status').textContent"), /Default · 30°/);
  assert.ok(await evaluate("get('sag-enabled').checked && !get('sag-metric').hidden"));
  assert.ok(await evaluate("parseFloat(cableLength()) > 5"));
  await evaluate("get('sag-enabled').click()");
  assert.equal(await evaluate("get('sag-status').textContent"), 'Off');
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Forward/);

  const forward = await evaluate("get('diagram').toDataURL()");
  await evaluate("choose('direction', 'backward')");
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Backward/);
  assert.notEqual(await evaluate("get('diagram').toDataURL()"), forward);

  await evaluate("set('horizontal-m', '0')");
  assert.equal(await evaluate('cableLength()'), '3 m');
  await evaluate("set('horizontal-m', '4'); choose('direction', 'forward')");
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.equal(await evaluate("get('horizontal-m').value"), '4');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Forward/);

  assert.equal(await evaluate("document.querySelector('label[for=microphone]').textContent"), 'Microphone');
  assert.equal(await evaluate("get('microphone').getClientRects().length > 0 && !get('mic-settings').open"), true);
  assert.equal(await evaluate("get('micOffset')"), null);
  assert.equal(await evaluate("get('microphone').querySelector('option[value=custom]')"), null);
  await evaluate("set('microphone', 'josephson-c617', 'change')");
  assert.deepEqual(await evaluate('diagramColor(370, 155)'), [232, 189, 135]);
  assert.ok((await evaluate('diagramColor(370, 148)')).every((channel) => channel < 100));
  assert.deepEqual(await evaluate('diagramColor(370, 143)'), [119, 135, 149]);
  await evaluate("choose('direction', 'backward')");
  assert.deepEqual(await evaluate('diagramColor(130, 155)'), [232, 189, 135]);
  await evaluate("set('horizontal-m', '0')");
  assert.deepEqual(await evaluate('diagramColor(250, 155)'), [232, 189, 135]);
  await evaluate("set('horizontal-m', '4'); choose('direction', 'forward')");
  assert.equal(await evaluate("get('drop').textContent"), '2.824 m');
  assert.equal(await evaluate('cableLength()'), '4.896 m');
  await evaluate("set('microphone', 'dpa-2006c', 'change')");
  assert.equal(await evaluate("get('drop').textContent"), '2.942 m');
  await evaluate("set('microphone', 'sennheiser-mkh8040', 'change')");
  assert.equal(await evaluate("get('drop').textContent"), '2.925 m');
  await evaluate("set('microphone', 'neumann-m50v', 'change')");
  assert.equal(await evaluate("get('drop').textContent"), '2.837 m');
  await evaluate("set('microphone', 'austrian-audio-oc818', 'change')");
  assert.equal(await evaluate("get('drop').textContent"), '2.843 m');
  await evaluate("set('microphone', 'ohma-ribbon', 'change')");
  assert.equal(await evaluate("get('drop').textContent"), '2.81 m');
  assert.match(await evaluate("get('microphone').selectedOptions[0].textContent"), /Figure-8/);
  await evaluate("set('microphone', 'josephson-c617', 'change')");
  await evaluate("set('capsuleHeight-m', '9')");
  assert.equal(await evaluate('cableLength()'), '—');
  assert.match(await evaluate("get('result-note').textContent"), /below the hanging point/);
  await evaluate("set('capsuleHeight-m', '5')");

  await call('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 2, mobile: true });
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.equal(await evaluate("document.querySelector('header .manual-button').getBoundingClientRect().height"), 44);
  await evaluate("choose('units', 'us')");
  for (const key of ['anchorHeight', 'capsuleHeight', 'horizontal', 'mountAllowance']) {
    assert.deepEqual(await evaluate(`[get('${key}-ft')?.tagName, get('${key}-in')?.tagName]`), ['SELECT', 'SELECT']);
    assert.equal(await evaluate(`get('${key}-m')`), null);
  }
  assert.equal(await evaluate("get('horizontal-tip').hidden"), true);
  await evaluate("get('horizontal').querySelector('legend .measure-info').click()");
  assert.equal(await evaluate("get('horizontal-tip').hidden"), false);
  assert.equal(await evaluate("get('horizontal').querySelector('legend .measure-info').getAttribute('aria-expanded')"), 'true');
  await evaluate("get('horizontal').querySelector('legend .measure-info').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  assert.equal(await evaluate("get('horizontal-tip').hidden"), true);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.equal(await evaluate('cableLength()'), '16 ft 1 in');
  assert.match(await evaluate("get('diagram').ariaLabel"), /Cable length 16 ft 1 in/);
  assert.equal(await evaluate("get('anchorHeight-in').ariaLabel"), 'Hanging Point Height, Inches');
  await evaluate(`
    set('horizontal-ft', '4');
    set('horizontal-in', '0');
    choose('direction', 'backward');
  `);
  assert.deepEqual(await evaluate("[get('horizontal-ft').value, get('horizontal-in').value]"), ['4', '0']);
  const savedLength = await evaluate('cableLength()');
  await call('Page.reload');
  await until("cableLength().includes('ft')");
  assert.equal(await evaluate('cableLength()'), savedLength);
  assert.equal(await evaluate("get('sag-enabled').checked"), false);
  assert.equal(await evaluate("get('sag-status').textContent"), 'Off');
  assert.match(await evaluate("get('diagram').ariaLabel"), /Backward/);
  await evaluate("choose('units', 'metric')");
  assert.equal(await evaluate("get('anchorHeight-m').value"), '8');
  assert.equal(await evaluate("get('microphone').value"), 'josephson-c617');
  await evaluate(`
    set('horizontal-m', '4');
    set('horizontal-cm', '0');
    get('sag-enabled').click();
    get('sag-settings').open = true;
    set('sag-angle', '35', 'input');
    set('sag-angle', '35');
  `);
  assert.equal(await evaluate("get('sag-angle-value').textContent"), '35°');
  assert.equal(await evaluate("get('sag-settings').querySelectorAll('select').length"), 1);
  assert.equal(await evaluate("get('sag-angle-tip').hidden"), true);
  await evaluate("document.querySelector('[aria-controls=sag-angle-tip]').click()");
  assert.equal(await evaluate("get('sag-angle-tip').hidden"), false);
  assert.ok(await evaluate("get('sag-angle-tip').querySelector('.tie-diagram-arc').getBoundingClientRect().width > 0"));
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate("document.querySelector('[aria-controls=sag-angle-tip]').click()");
  assert.equal(await evaluate("get('sag-angle-tip').hidden"), true);
  assert.equal(await evaluate("get('tie-off-fields').hidden"), true);
  await evaluate("get('calculate-sag-angle').click()");
  assert.equal(await evaluate("get('calculate-sag-angle').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluate("get('manual-angle-fields').hidden"), true);
  assert.equal(await evaluate("get('tie-off-fields').hidden"), false);
  assert.equal(await evaluate("get('tie-distance-tip').hidden"), true);
  await evaluate("get('tie-off-fields').querySelector('.measure-info').click()");
  assert.equal(await evaluate("get('tie-distance-tip').hidden"), false);
  assert.equal(await evaluate("get('tie-distance-tip').querySelector('[role=img]').getBoundingClientRect().height"), 113);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate("get('tie-off-fields').querySelector('.measure-info').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  assert.equal(await evaluate("get('tie-distance-tip').hidden"), true);
  await evaluate(`
    set('tie-rise', '1000', 'input');
    set('tie-run', '2000', 'input');
    get('use-tie-angle').click();
  `);
  assert.match(await evaluate("get('sag-status').textContent"), /Custom · 26.6°/);
  assert.equal(await evaluate("get('tie-status').textContent"), 'Fishing line angle set to 26.6°.');
  assert.equal(await evaluate("get('sag-angle-value').textContent"), '26.6°');
  assert.equal(await evaluate("get('sag-angle').disabled"), true);
  assert.equal(await evaluate("get('manual-sag-angle').hidden"), false);
  assert.equal(await evaluate("get('sag-mass')"), null);
  assert.equal(await evaluate("get('sag-extra').textContent"), '0.135 m (2.8%)');
  await evaluate("set('microphone', 'line-audio-cm4')");
  assert.equal(await evaluate("get('sag-extra').textContent"), '0.167 m (3.4%)');
  await evaluate("set('microphone', 'sennheiser-mkh8020')");
  assert.equal(await evaluate("get('sag-extra').textContent"), '0.28 m (5.7%)');
  await evaluate("set('microphone', 'josephson-c617')");
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  const customLength = await evaluate('cableLength()');
  await evaluate(`(() => {
    const key = 'cable-hang:measurements';
    const saved = JSON.parse(localStorage.getItem(key));
    saved.sag.mass = 300;
    localStorage.setItem(key, JSON.stringify(saved));
  })()`);
  await call('Page.reload');
  await until("get('sag-status').textContent.includes('Custom')");
  assert.equal(await evaluate('cableLength()'), customLength);
  assert.equal(await evaluate("get('sag-angle').max"), '89');
  assert.equal(await evaluate("get('sag-angle').disabled"), true);
  assert.equal(await evaluate("get('tie-run-value').textContent"), '20 m');
  await evaluate("get('sag-settings').open = true");
  await evaluate("get('manual-sag-angle').click()");
  assert.equal(await evaluate("get('manual-sag-angle').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluate("get('manual-angle-fields').hidden"), false);
  assert.equal(await evaluate("get('tie-off-fields').hidden"), true);
  assert.equal(await evaluate("get('sag-angle').disabled"), false);
  assert.equal(await evaluate("get('sag-angle-value').textContent"), '26.6°');
  await evaluate("get('calculate-sag-angle').click()");
  assert.deepEqual(await evaluate("[get('tie-rise').value, get('tie-run').value]"), ['0', '0']);
  await evaluate("get('reset-sag').click()");
  assert.match(await evaluate("get('sag-status').textContent"), /Default · 30°/);
  assert.equal(await evaluate("get('sag-cable').value"), 'canare-l2t2s');
  assert.equal(await evaluate("get('sag-cable').selectedOptions[0].textContent"), 'Canare L-2T2S · 46 g/m');
  const defaultLength = await evaluate('cableLength()');
  await evaluate("set('sag-cable', 'mogami-w2534', 'change')");
  assert.match(await evaluate("get('sag-cable').selectedOptions[0].textContent"), /55 g\/m/);
  assert.ok(await evaluate('parseFloat(cableLength())') > Number.parseFloat(defaultLength));
  await evaluate("set('sag-cable', 'custom'); set('sag-cableMass', '62', 'input'); set('sag-cableMass', '62')");
  await evaluate("set('sag-cable', 'redco-tgs-01', 'change')");
  assert.match(await evaluate("get('sag-cable').selectedOptions[0].textContent"), /≈16 g\/m/);
  assert.equal(await evaluate("get('cable-weight-note').textContent"), 'Estimated cable weight');
  await evaluate("get('sag-enabled').click()");
  await call('Page.reload');
  await until("get('sag-status').textContent === 'Off'");
  await evaluate("get('sag-enabled').click()");
  assert.equal(await evaluate("get('sag-cable').value"), 'redco-tgs-01');
  await evaluate("set('sag-cable', 'custom', 'change')");
  assert.equal(await evaluate("get('sag-cableMass').value"), '62');

  await evaluate(`
    const saved = JSON.parse(localStorage.getItem('cable-hang:measurements'));
    delete saved.sagCable;
    localStorage.setItem('cable-hang:measurements', JSON.stringify(saved));
  `);
  await call('Page.reload');
  await until("get('sag-cable').options.length > 1 && get('sag-cable').value === 'custom'");
  assert.equal(await evaluate("get('sag-cableMass').value"), '62');

  const sagBeforeMount = await evaluate("get('sag-extra').textContent");
  const dropBeforeMount = await evaluate("get('drop').textContent");
  const metersBeforeMount = await evaluate('parseFloat(cableLength())');
  await evaluate("choose('units', 'us'); set('mountAllowance-in', '10'); choose('units', 'metric')");
  assert.equal(await evaluate("get('mount-extra').textContent"), '0.254 m');
  assert.equal(await evaluate("get('mount-metric').hidden"), false);
  assert.equal(await evaluate("get('sag-extra').textContent"), sagBeforeMount);
  assert.equal(await evaluate("get('drop').textContent"), dropBeforeMount);
  assert.ok(Math.abs(await evaluate('parseFloat(cableLength())') - metersBeforeMount - 0.254) < 0.000001);
  await evaluate("get('sag-enabled').click(); choose('units', 'us')");
  const withMount = await evaluate('cableLength()');
  await call('Page.reload');
  await until("get('mountAllowance-in')?.value === '10' && cableLength().includes('ft')");
  assert.equal(await evaluate('cableLength()'), withMount);
  assert.equal(await evaluate("get('sag-enabled').checked"), false);
  assert.equal(await evaluate("[...get('mountAllowance-in').options].some(({ value }) => Number(value) < 0 || Number(value) >= 12)"), false);
  await evaluate("set('mountAllowance-ft', ''); set('mountAllowance-in', '')");
  assert.equal(await evaluate("get('mount-metric').hidden"), true);
  assert.notEqual(await evaluate('cableLength()'), withMount);

  await evaluate(`
    const saved = JSON.parse(localStorage.getItem('cable-hang:measurements'));
    saved.microphone = 'custom';
    saved.micOffset = 0.1524;
    localStorage.setItem('cable-hang:measurements', JSON.stringify(saved));
  `);
  await call('Page.reload');
  await until("get('microphone').value === 'custom'");
  assert.equal(await evaluate("get('microphone').selectedOptions[0].textContent"), 'Saved microphone setup');
  assert.equal(await evaluate("get('micOffset')"), null);
  await evaluate("choose('units', 'metric')");
  assert.equal(await evaluate("get('drop').textContent"), '2.848 m');

  await call('Page.navigate', { url: new URL('manual.html', url).href });
  await until("get('usual-sag')?.textContent === '6.3'");
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('main canvas')].map((canvas) => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return canvas.clientWidth <= innerWidth && pixels.some((channel, index) => index % 4 === 3 && channel > 0)
      ? canvas.id : null;
  })`), ['connector-diagram', 'mount-diagram', 'mount-graph', 'sag-diagram', 'sag-graph']);
});
console.log('Cable Hang Calculator browser checks passed.');
