import test from 'node:test';
import assert from 'node:assert/strict';
import { feetAndInchesToMeters, metersToFeetAndInches, propagationMilliseconds, solveGeometry, speedOfSound } from '../acoustic-math.js';
import { formatAngularCalculation } from '../calculation-display.js';

test('uses the hypotenuse and applies the session temperature to travel time', () => {
  const solution = solveGeometry({ method: 'heights', horizontal: 4, referenceHeight: 4, pointHeight: 1 });
  assert.equal(solution.path, 5);
  assert.ok(Math.abs(solution.extraDistance - 1) < 1e-12);
  assert.equal(propagationMilliseconds(solution.path, speedOfSound(20)).toFixed(2), '14.57');
  assert.equal(propagationMilliseconds(solution.path, speedOfSound(30)).toFixed(2), '14.33');
});

test('does not lose a correction below the whole-inch display precision', () => {
  const solution = solveGeometry({
    method: 'heights', horizontal: feetAndInchesToMeters(20, 0),
    referenceHeight: feetAndInchesToMeters(5, 0), pointHeight: feetAndInchesToMeters(4, 0),
  });
  assert.deepEqual(metersToFeetAndInches(solution.path), [20, 0]);
  assert.ok(solution.extraDistance > 0 && solution.extraDistance < 0.0254);
  assert.equal(propagationMilliseconds(solution.extraDistance, speedOfSound(20)).toFixed(3), '0.022');
});

test('switches every equation between meters and decimal feet without changing delay', () => {
  const solution = solveGeometry({
    method: 'heights',
    horizontal: feetAndInchesToMeters(4, 0),
    referenceHeight: feetAndInchesToMeters(4, 6),
    pointHeight: feetAndInchesToMeters(1, 6),
  });
  const speed = speedOfSound(20);
  const customary = formatAngularCalculation(solution, speed, 'us', 'en-US');
  const metric = formatAngularCalculation(solution, speed, 'metric', 'en-US');

  assert.equal(customary.height, '|1.5 − 4.5| = 3 ft');
  assert.equal(customary.distance, '√(4² + 3²) ≈ 5 ft');
  assert.match(customary.delay, /^5 ft ÷ 1126\.1 ft\/s/);
  assert.equal(metric.height, '|0.4572 − 1.3716| = 0.9144 m');
  assert.equal(metric.distance, '√(1.2192² + 0.9144²) ≈ 1.524 m');
  assert.match(metric.delay, /^1.524 m ÷ 343\.2 m\/s/);
  assert.equal(customary.delay.split('≈ ')[1], metric.delay.split('≈ ')[1]);
});
