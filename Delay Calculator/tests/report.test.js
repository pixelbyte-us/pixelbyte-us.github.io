import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReport } from '../report.js';

test('a 100-point Latin report is compact, paginated and uses text objects', async () => {
  const original = globalThis.document;
  globalThis.document = {
    createElement() {
      return { getContext: () => ({ measureText: (value) => ({ width: value.length * 5 }) }) };
    },
  };
  try {
    const report = makeReport({
      name: 'Répertoire', venue: 'Concert Hall', reference: 'Decca Tree',
      location: '35.00° N, 111.00° W', recordedDay: '2025-04-12',
      temperature: '20 °C', speed: '343.231978 m/s', airSource: 'Default',
      notes: '',
      points: Array.from({ length: 100 }, (_, index) => ({
        name: `Spot ${index + 1}`, type: 'Array / Cello', method: 'Direct / Laser',
        inputs: ['Distance to Main System: 3.28084 ft'], notes: '', result: '2.91 ms',
      })),
    });
    const data = await report.text();
    const pageCount = Number(data.match(/\/Count (\d+)/)?.[1]);
    assert.ok(pageCount > 1 && pageCount <= 10);
    assert.match(data, /<52e9706572746f697265> Tj/);
    assert.match(data, /<53706f7420313030> Tj/);
    for (const value of ['Recorded 2025-04-12', 'Concert Hall · 35.00° N, 111.00° W']) {
      assert.ok(data.includes(`<${Buffer.from(value, 'latin1').toString('hex')}> Tj`));
    }
    assert.doesNotMatch(data, /\/Subtype \/Image/);
    assert.ok(report.size < 150000);
  } finally {
    globalThis.document = original;
  }
});
