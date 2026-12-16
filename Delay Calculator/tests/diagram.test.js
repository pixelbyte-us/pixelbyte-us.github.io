import assert from 'node:assert/strict';
import test from 'node:test';
import { solveGeometry } from '../acoustic-math.js';
import { renderDiagram } from '../diagram.js';

function draw(svg, measurement) {
  const solution = solveGeometry(measurement);
  renderDiagram(svg, { replaceChildren() {} }, measurement.method, solution, (value) => `${value} m`);
}

test('illustrates both stand heights and keeps the triangle when the mic heights match', () => {
  const attributes = new Map();
  const svg = { setAttribute: (key, value) => attributes.set(key, value) };
  const measurement = { method: 'heights', horizontal: 4, referenceHeight: 4, pointHeight: 1 };
  draw(svg, measurement);
  assert.equal(attributes.get('viewBox'), '0 0 520 312');
  assert.match(attributes.get('aria-label'), /Main system stand height 4 m\. Point stand height 1 m/);
  assert.match(svg.innerHTML, /Base to Base · 4 m/);
  assert.match(svg.innerHTML, /Δ 3 m/);
  assert.equal([...svg.innerHTML.matchAll(/class="mic-stand"/g)].length, 2);

  draw(svg, { ...measurement, pointHeight: 4 });
  assert.match(svg.innerHTML, /plot-right-angle/);
  assert.match(svg.innerHTML, /Δ 0 m/);

  draw(svg, { ...measurement, pointHeight: 7 });
  assert.match(svg.innerHTML, /class="plot-right-angle" d="M 377 144 h -12 v 12"/);

  draw(svg, { method: 'direct', distance: 4 });
  assert.equal(attributes.get('viewBox'), '0 0 520 258');
  assert.doesNotMatch(svg.innerHTML, /mic-stand/);
});
