import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidAngle, measurementResult, propagationMilliseconds, solveGeometry, speedOfSound,
} from '../acoustic-math.js';
import {
  feetAndInchesToMeters, metersAndCentimetersToMeters, metersToFeetAndInches,
  metersToMetersAndCentimeters,
} from '../measurement-units.js';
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

test('mobile metric pickers preserve centimeters and previously saved fractional centimeters', () => {
  assert.deepEqual(metersToMetersAndCentimeters(null), [null, null]);
  assert.deepEqual(metersToMetersAndCentimeters(4.375), [4, 37.5]);
  assert.equal(metersAndCentimetersToMeters(4, 37.5), 4.375);
  assert.equal(metersAndCentimetersToMeters(null, 5), 0.05);
  assert.equal(metersAndCentimetersToMeters(null, null), null);
  assert.deepEqual(metersToMetersAndCentimeters(2 - Number.EPSILON), [2, 0]);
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

test('direct readings support zero and reject missing or invalid distances and speeds', () => {
  assert.equal(measurementResult({ method: 'direct', distance: 0 }, speedOfSound(20)).delay, 0);
  for (const distance of [null, -1, Infinity]) assert.equal(solveGeometry({ method: 'direct', distance }), null);
  assert.equal(solveGeometry(null), null);
  assert.equal(speedOfSound(-273.15), null);
  assert.ok(Number.isFinite(speedOfSound(Number.MAX_VALUE)));
  for (const speed of [0, null, -1, Infinity]) assert.equal(propagationMilliseconds(5, speed), null);
  assert.equal(propagationMilliseconds(Number.MAX_VALUE, 1), null);
});

test('saved angular methods handle complementary angles and a point below the main system', () => {
  const elevation = { method: 'angle', horizontal: 4, angle: -45 };
  assert.ok(Math.abs(solveGeometry(elevation).rise + 4) < 1e-12);
  assert.equal(isValidAngle('angle', 90), false);
  assert.equal(isValidAngle('unknown', 30), false);
  const saved = { method: 'standAngles', referenceHeight: 5, pointHeight: 2, horizontalAngle: 30, verticalAngle: 60 };
  assert.ok(Math.abs(solveGeometry(saved).path - 6) < 1e-12);
  assert.equal(solveGeometry(saved).angle, -30);
  assert.match(measurementResult({ ...saved, verticalAngle: 50 }, 343).issue, /add up to 90/);
});

test('distance converters reject non-numeric parts and angular display handles invalid speed', () => {
  assert.equal(feetAndInchesToMeters(4, '6'), null);
  assert.equal(metersAndCentimetersToMeters(4, Infinity), null);
  assert.deepEqual(metersToFeetAndInches(-4), [null, null]);
  const flat = solveGeometry({ method: 'heights', horizontal: 4, referenceHeight: 1, pointHeight: 1 });
  assert.equal(flat.extraDistance, 0);
  assert.equal(formatAngularCalculation(flat, null, 'metric', 'en-US').travelTime, '—');
});
