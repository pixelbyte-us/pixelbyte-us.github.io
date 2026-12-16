export const METERS_PER_INCH = 0.0254;
export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_MILLIMETER = 0.001;

export function feetAndInchesToMeters(feet, inches) {
  if (feet === null && inches === null) return null;
  if ([feet, inches].some((value) => value !== null && (!Number.isFinite(value) || value < 0))) return null;
  const meters = (feet ?? 0) * METERS_PER_FOOT + (inches ?? 0) * METERS_PER_INCH;
  return Number.isFinite(meters) ? meters : null;
}

export function splitFeetAndInches(meters) {
  if (!Number.isFinite(meters) || meters < 0) return [null, null];
  // Round before splitting so 11.999 inches carries to the next foot.
  const hundredthsOfAnInch = Math.round(meters / METERS_PER_INCH * 100);
  if (!Number.isSafeInteger(hundredthsOfAnInch)) return [Math.round(meters / METERS_PER_FOOT), 0];
  return [Math.floor(hundredthsOfAnInch / 1200), (hundredthsOfAnInch % 1200) / 100];
}

export function cableLengthInFeetAndInches(meters, anchorHeight = meters) {
  if (!Number.isFinite(meters) || meters < 0) return [null, null];
  const inches = meters / METERS_PER_INCH;
  const nearestInch = Math.round(inches);
  // The vertical drop subtracts two heights. Bound rounding noise by the
  // original height scale, even when the computed span is much shorter.
  const roundingNoise = Math.min(0.000001, 8 * Number.EPSILON * (Math.max(meters, anchorHeight) / METERS_PER_INCH));
  const atWholeInch = nearestInch > 0 && Math.abs(inches - nearestInch) <= roundingNoise;
  const wholeInches = atWholeInch ? nearestInch : Math.ceil(inches);
  if (!Number.isSafeInteger(wholeInches)) return [Math.ceil(meters / METERS_PER_FOOT), 0];
  return [Math.floor(wholeInches / 12), wholeInches % 12];
}
