import assert from 'node:assert/strict';
import { withCalculatorBrowser } from '../../test-support/calculator-browser.mjs';

await withCalculatorBrowser(new URL('../', import.meta.url), async ({ call, evaluate, until, url }) => {
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const get = (id) => document.getElementById(id);
    const set = (id, value, event = 'input') => {
      get(id).value = value;
      get(id).dispatchEvent(new Event(event, { bubbles: true }));
    };
    const choose = (name, value) => document.querySelector('input[name="' + name + '"][value="' + value + '"]').click();
    const cableLength = () => get('length').textContent.trim();
  ` });
  await call('Page.navigate', { url });
  await until("!!get('anchorHeight-m')");
  await evaluate(`
    set('anchorHeight-m', '8');
    set('capsuleHeight-m', '5');
    set('horizontal-m', '4');
  `);
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Forward/);

  const forward = await evaluate("get('diagram').toDataURL()");
  await evaluate("choose('direction', 'backward')");
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Backward/);
  assert.notEqual(await evaluate("get('diagram').toDataURL()"), forward);

  await evaluate("set('pull-slider', '0')");
  assert.equal(await evaluate('cableLength()'), '3 m');
  await evaluate("set('pull-slider', '400')");
  assert.equal(await evaluate('cableLength()'), '5 m');
  assert.equal(await evaluate("get('horizontal-m').value"), '4');
  assert.match(await evaluate("get('diagram').ariaLabel"), /4 m Forward/);

  await evaluate("set('microphone', 'josephson-c617', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /176 mm/);
  assert.equal(await evaluate('cableLength()'), '4.896 m');
  assert.match(await evaluate("get('mic-source').href"), /josephson\.com/);
  await evaluate("set('microphone', 'dpa-2006c', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /58 mm/);
  await evaluate("set('microphone', 'sennheiser-mkh8040', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /75 mm/);
  await evaluate("set('microphone', 'neumann-m50v', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /163 mm/);
  await evaluate("set('microphone', 'austrian-audio-oc818', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /157 mm/);
  await evaluate("set('microphone', 'ohma-ribbon', 'change')");
  assert.match(await evaluate("get('mic-help').textContent"), /190\.5 mm/);
  assert.match(await evaluate("get('microphone').selectedOptions[0].textContent"), /Figure-8/);
  await evaluate("set('microphone', 'josephson-c617', 'change')");
  await evaluate("set('capsuleHeight-m', '9')");
  assert.equal(await evaluate('cableLength()'), '—');
  assert.match(await evaluate("get('result-note').textContent"), /below the hanging point/);
  await evaluate("set('capsuleHeight-m', '5')");

  await call('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 2, mobile: true });
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate("choose('units', 'us')");
  assert.equal(await evaluate('cableLength()'), '16 ft 1 in');
  assert.match(await evaluate("get('diagram').ariaLabel"), /Cable length 16 ft 1 in/);
  assert.equal(await evaluate("get('anchorHeight-in').ariaLabel"), 'Hanging Point Height, Inches');
  await evaluate(`
    set('microphone', 'custom', 'change');
    set('micOffset-in', '6');
    set('horizontal-ft', '3');
    set('horizontal-in', '12', 'input');
    set('horizontal-in', '12', 'change');
    choose('direction', 'backward');
  `);
  assert.equal(await evaluate("get('micOffset').hidden"), false);
  assert.deepEqual(await evaluate("[get('horizontal-ft').value, get('horizontal-in').value]"), ['4', '0']);
  const savedLength = await evaluate('cableLength()');
  await call('Page.reload');
  await until("cableLength().includes('ft')");
  assert.equal(await evaluate('cableLength()'), savedLength);
  assert.match(await evaluate("get('diagram').ariaLabel"), /Backward/);
  await evaluate("choose('units', 'metric')");
  assert.equal(await evaluate("get('anchorHeight-m').value"), '8');
  assert.equal(await evaluate("get('micOffset-mm').value"), '152.4');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
});
console.log('Cable Hang Calculator browser checks passed.');
