import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SAG, solveCableHang, solveCableSag } from '../cable-math.js';
import { createMeasurementDisplay } from '../calculation-display.js';
import { feetAndInchesToMeters, splitFeetAndInches } from '../measurement-units.js';
import { micGroups } from '../microphones.js';

const hang = { anchorHeight: 8, capsuleHeight: 5, horizontal: 4, micOffset: 0 };

test('a 3-4-5 triangle gives the same cable length in either direction', () => {
  const forward = solveCableHang(hang);
  assert.deepEqual(solveCableHang({ ...hang, horizontal: -4 }), forward);
  assert.equal(forward.length, 5);
  assert.equal(forward.verticalDrop, 3);
  assert.equal(forward.extraLength, 2);
  assert.ok(Math.abs(forward.angleFromVertical - 53.1301) < 0.0001);
});

test('the mic offset raises the cable end while keeping the capsule at the target', () => {
  const result = solveCableHang({ ...hang, horizontal: 0, micOffset: 0.176 });
  assert.equal(result.cableEndHeight, 5.176);
  assert.ok(Math.abs(result.length - 2.824) < 1e-12);
  assert.equal(result.extraLength, 0);
  assert.equal(result.angleFromVertical, 0);
  assert.ok(solveCableHang({ ...hang, micOffset: 0.176 }).length < 5);
  assert.equal(solveCableHang({ ...hang, horizontal: 0.000001 }).extraLength > 0, true);
});

test('incomplete measurements and unreachable heights produce no length', () => {
  for (const values of [{ anchorHeight: null }, { micOffset: null }, { capsuleHeight: 8 }, { micOffset: 4 }, { horizontal: Infinity }]) {
    const result = solveCableHang({ ...hang, ...values });
    assert.equal(result.length, undefined);
    assert.ok(result.issue);
  }
  const levelDespiteRounding = solveCableHang({ anchorHeight: .8, capsuleHeight: .7, micOffset: .1, horizontal: 2 });
  assert.match(levelDespiteRounding.issue, /below the hanging point/);
});

test('feet and inches carry at twelve and retain hundredths for converted readings', () => {
  assert.equal(feetAndInchesToMeters(4, 12), feetAndInchesToMeters(5, 0));
  assert.ok(Math.abs(feetAndInchesToMeters(null, 6) - .1524) < 1e-12);
  assert.equal(feetAndInchesToMeters(null, null), null);
  assert.deepEqual(splitFeetAndInches(feetAndInchesToMeters(5, 11.999)), [6, 0]);
  assert.deepEqual(splitFeetAndInches(feetAndInchesToMeters(5, 2.25)), [5, 2.25]);
  assert.deepEqual(splitFeetAndInches(null), [null, null]);
  assert.equal(feetAndInchesToMeters(-1, 4), null);
  assert.equal(feetAndInchesToMeters(4, Infinity), null);
});

test('the equation and small corrections use the selected units', () => {
  const display = createMeasurementDisplay('en-US');
  const result = solveCableHang({ ...hang, horizontal: -4 });
  assert.equal(display.equation(result, 'metric'), '√(3² + 4²) ≈ 5 m');
  assert.equal(display.equation(result, 'us'), '√(9.8425² + 13.1234²) ≈ 16.4042 ft');
  assert.equal(display.extraLength(.00001, 'metric'), '< 1 mm');
  assert.equal(display.extraLength(.00001, 'us'), '< 0.01 in');
  assert.equal(display.distance(null, 'us'), '—');
});

test('US cable length rounds up to whole inches, carrying into feet when needed', () => {
  const display = createMeasurementDisplay('en-US');
  const shown = (feet, inches) => display.cableLengthParts(feetAndInchesToMeters(feet, inches), 'us');
  assert.deepEqual(shown(4, 6), [['4', 'ft'], ['6', 'in']]);
  assert.deepEqual(shown(4, 6.1), [['4', 'ft'], ['7', 'in']]);
  assert.deepEqual(shown(4, 11.1), [['5', 'ft'], ['0', 'in']]);
});

test('whole-inch results account for rounding noise from subtracting the heights', () => {
  const display = createMeasurementDisplay('en-US');
  const anchorHeight = feetAndInchesToMeters(19, 4);
  const capsuleHeight = feetAndInchesToMeters(19, 1);
  const result = solveCableHang({ anchorHeight, capsuleHeight, horizontal: feetAndInchesToMeters(0, 4), micOffset: 0 });
  assert.deepEqual(display.cableLengthParts(result.length, 'us', anchorHeight), [['0', 'ft'], ['5', 'in']]);
  assert.deepEqual(display.cableLengthParts(feetAndInchesToMeters(0, 5.00001), 'us', anchorHeight), [['0', 'ft'], ['6', 'in']]);
  assert.deepEqual(display.cableLengthParts(feetAndInchesToMeters(0, .00001), 'us', anchorHeight), [['0', 'ft'], ['1', 'in']]);
});

test('the 24 ft 3 in hang and 16 ft 3 in pull display as 21 feet', () => {
  const anchorHeight = feetAndInchesToMeters(24, 3);
  const result = solveCableHang({
    anchorHeight,
    capsuleHeight: feetAndInchesToMeters(11, 0),
    horizontal: -feetAndInchesToMeters(16, 3),
    micOffset: 0,
  });
  assert.ok(Math.abs(result.length / 0.0254 - 251.606836155141) < 1e-10);
  assert.deepEqual(createMeasurementDisplay('en-US').cableLengthParts(result.length, 'us', anchorHeight),
    [['21', 'ft'], ['0', 'in']]);
  const withSag = solveCableSag(result, DEFAULT_SAG);
  assert.ok(Math.abs(withSag.extra / .0254 - 12.06529) < .001);
  assert.deepEqual(createMeasurementDisplay('en-US').cableLengthParts(withSag.length, 'us', anchorHeight),
    [['22', 'ft'], ['0', 'in']]);
});

test('sag varies with geometry, angle, and the ratio of mic weight to cable weight', () => {
  const reference = solveCableHang({ ...hang, horizontal: 10 * .3048, capsuleHeight: 8 - 20 * .3048 });
  const expected = solveCableSag(reference, DEFAULT_SAG);
  assert.ok(Math.abs(expected.percent - 2.33165) < .001);
  assert.ok(solveCableSag(reference, { ...DEFAULT_SAG, angle: 15 }).extra < expected.extra);
  assert.ok(solveCableSag(reference, { ...DEFAULT_SAG, mass: 200 }).extra < expected.extra);
  assert.ok(solveCableSag(reference, { ...DEFAULT_SAG, cableMass: 60 }).extra > expected.extra);
  const longer = solveCableHang({ ...hang, horizontal: 5 });
  assert.ok(solveCableSag(longer, DEFAULT_SAG).extra > solveCableSag(solveCableHang(hang), DEFAULT_SAG).extra);
  const vertical = solveCableHang({ ...hang, horizontal: 0 });
  assert.deepEqual(solveCableSag(vertical, DEFAULT_SAG), { length: 3, extra: 0, percent: 0 });
  assert.ok(solveCableSag(reference, { ...DEFAULT_SAG, angle: 90 }).issue);
});

test('catalog presets have unique IDs, positive offsets, and a source', () => {
  const microphones = micGroups.flatMap(({ mics }) => mics);
  assert.equal(new Set(microphones.map(({ id }) => id)).size, microphones.length);
  for (const { mm, source, grams, weightSource } of microphones) {
    assert.ok(Number.isFinite(mm) && mm > 0);
    assert.equal(new URL(source).protocol, 'https:');
    if (grams !== undefined) {
      assert.ok(Number.isFinite(grams) && grams > 0);
      assert.equal(new URL(weightSource).protocol, 'https:');
    }
  }
  assert.equal(microphones.find(({ id }) => id === 'josephson-c617').mm, 176);
  assert.equal(microphones.find(({ id }) => id === 'schoeps-cmc6-mk2h').mm, 135);
});

test('audited presets follow the model-specific DPA and Sennheiser dimensions', () => {
  const offsets = new Map(micGroups.flatMap(({ mics }) => mics.map(({ id, mm }) => [id, mm])));
  assert.deepEqual(['dpa-2006a', 'dpa-2006c', 'dpa-4006a', 'dpa-4006c'].map((id) => offsets.get(id)), [164, 58, 170, 64]);
  assert.deepEqual(['mkh8020', 'mkh8040', 'mkh8050'].map((model) => offsets.get(`sennheiser-${model}`)), [75, 75, 75]);
});

test('classic and modern models preserve the dimensions of their named configurations', () => {
  const offsets = new Map(micGroups.flatMap(({ mics }) => mics.map(({ id, mm }) => [id, mm])));
  assert.deepEqual(['neumann-m50c', 'neumann-m50v', 'neumann-m150-tube'].map((id) => offsets.get(id)), [163, 163, 165]);
  assert.deepEqual(['neumann-km83-binder', 'neumann-km83i'].map((id) => offsets.get(id)), [100, 110]);
  assert.deepEqual(['dpa-4006-original', 'dpa-4006tl', 'dpa-4006a'].map((id) => offsets.get(id)), [165, 165, 170]);
  assert.deepEqual(['austrian-audio-oc818', 'austrian-audio-oc-s10', 'ohma-condenser', 'ohma-ribbon', 'ohma-ohmie']
    .map((id) => offsets.get(id)), [157, 205, 190.5, 190.5, 157]);
});
