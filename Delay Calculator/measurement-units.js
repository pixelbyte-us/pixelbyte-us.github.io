export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_INCH = 0.0254;

function validParts(major, minor) {
  return (major !== null || minor !== null)
    && [major, minor].every((value) => value === null || Number.isFinite(value) && value >= 0);
}

export function feetAndInchesToMeters(feet, inches) {
  if (!validParts(feet, inches)) return null;
  return (feet ?? 0) * METERS_PER_FOOT + (inches ?? 0) * METERS_PER_INCH;
}

export function metersToFeetAndInches(meters) {
  if (!Number.isFinite(meters) || meters < 0) return [null, null];
  const totalInches = Math.round(meters / METERS_PER_INCH);
  return [Math.floor(totalInches / 12), totalInches % 12];
}

export function metersToMetersAndCentimeters(distance) {
  if (!Number.isFinite(distance) || distance < 0) return [null, null];
  const meters = Math.floor(distance);
  const centimeters = Number(((distance - meters) * 100).toFixed(6));
  return centimeters === 100 ? [meters + 1, 0] : [meters, centimeters];
}

export function metersAndCentimetersToMeters(meters, centimeters) {
  if (!validParts(meters, centimeters)) return null;
  return (meters ?? 0) + (centimeters ?? 0) / 100;
}

export const celsiusToFahrenheit = (celsius) => celsius * 9 / 5 + 32;
