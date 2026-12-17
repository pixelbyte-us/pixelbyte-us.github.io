import { DEFAULT_CABLE, cablePresets } from './cable-presets.js';

// Heights, offsets, and lengths are in meters. The horizontal distance is signed.
export const DEFAULT_SAG = Object.freeze({ angle: 30, mass: 100, cableMass: cablePresets.get(DEFAULT_CABLE).gramsPerMeter });

const sagLimits = {
  angle: (value) => value >= 0 && value < 90,
  mass: (value) => value > 0,
  cableMass: (value) => value > 0,
};

export function validSagInput(key, value) {
  return Number.isFinite(value) && sagLimits[key](value);
}

export function solveCableSag({ horizontalDistance, verticalDrop, length }, settings) {
  const { angle, mass, cableMass } = settings;
  if (!Object.keys(DEFAULT_SAG).every((key) => validSagInput(key, settings[key]))) {
    return { issue: 'Enter an upward angle from 0° to less than 90° and positive weights.' };
  }
  if (horizontalDistance === 0) return { length, extra: 0, percent: 0 };

  const distance = horizontalDistance;
  const slope = verticalDrop / distance;
  const pullSlope = Math.tan(angle * Math.PI / 180);
  const massRatio = mass / cableMass / distance;
  // z is half the horizontal span divided by the catenary constant.
  // Force balance at the mic gives the cable's slope there as 2*z*massRatio - pullSlope.
  const widthRatio = (z) => (z === 0 ? 1 : Math.sinh(z) / z);
  const riseRatio = (z) => widthRatio(z) * Math.sinh(Math.asinh(2 * z * massRatio - pullSlope) + z);
  let low = 0;
  let high = 1;
  while (high < 512 && riseRatio(high) < slope) high *= 2;
  // The predicted rise increases with z. Bisect until the curve passes through the anchor.
  for (let step = 0; step < 60; step++) {
    const middle = low + (high - low) / 2;
    if (riseRatio(middle) < slope) low = middle;
    else high = middle;
  }

  const width = distance * widthRatio(high);
  const curved = Math.hypot(verticalDrop, width);
  if (!Number.isFinite(curved) || !Number.isFinite(slope) || !Number.isFinite(massRatio)) {
    return { issue: 'Use smaller measurements or turn off sag correction.' };
  }
  const extra = curved - length;
  return { length: curved, extra, percent: extra / length * 100 };
}

export function solveCableHang({ anchorHeight, capsuleHeight, horizontal, micOffset }) {
  if (![anchorHeight, capsuleHeight, horizontal, micOffset].every(Number.isFinite)) {
    return { issue: 'Enter both heights and the horizontal distance.' };
  }
  if (anchorHeight < 0 || capsuleHeight < 0 || micOffset < 0) {
    return { issue: 'Heights and microphone offsets must be zero or greater.' };
  }

  const cableEndHeight = capsuleHeight + micOffset;
  const verticalDrop = anchorHeight - cableEndHeight;
  // Treat a difference smaller than the precision of the inputs as level.
  const heightPrecision = Number.EPSILON * Math.max(anchorHeight, cableEndHeight);
  if (verticalDrop <= heightPrecision) {
    return { issue: 'The cable end must sit below the hanging point. Lower the capsule height or check the microphone selection.' };
  }

  const length = Math.hypot(verticalDrop, horizontal);
  if (!Number.isFinite(length)) return { issue: 'Enter smaller measurements to calculate a cable length.' };
  const horizontalDistance = Math.abs(horizontal);
  // Rationalize length - verticalDrop so short pulls retain their correction.
  const extraLength = horizontalDistance * (horizontalDistance / length) / (1 + verticalDrop / length);
  const angleFromVertical = Math.atan2(horizontalDistance, verticalDrop) * (180 / Math.PI);
  return { cableEndHeight, verticalDrop, horizontalDistance, length, extraLength, angleFromVertical };
}
