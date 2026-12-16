import {
  cableLengthInFeetAndInches, METERS_PER_FOOT, METERS_PER_INCH, METERS_PER_MILLIMETER, splitFeetAndInches,
} from './measurement-units.js';

export function createMeasurementDisplay(locale) {
  const formats = [0, 1, 2, 3, 4].map((maximumFractionDigits) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits, useGrouping: false }));
  const number = (value, precision = 3) => formats[precision].format(value);

  function distanceParts(meters, units) {
    if (units === 'metric') return [[number(meters), 'm']];
    const [feet, inches] = splitFeetAndInches(meters);
    return [[number(feet, 0), 'ft'], [number(inches, 2), 'in']];
  }

  function distance(meters, units) {
    if (!Number.isFinite(meters)) return '—';
    return distanceParts(meters, units).map(([value, unit]) => `${value} ${unit}`).join(' ');
  }

  function cableLengthParts(meters, units, anchorHeight) {
    if (units === 'metric') return distanceParts(meters, units);
    const [feet, inches] = cableLengthInFeetAndInches(meters, anchorHeight);
    return [[number(feet, 0), 'ft'], [number(inches, 0), 'in']];
  }

  function extraLength(meters, units) {
    const minimumDisplayed = units === 'metric' ? 0.0005 : METERS_PER_INCH * 0.005;
    if (meters > 0 && meters < minimumDisplayed) return units === 'metric' ? '< 1 mm' : '< 0.01 in';
    return distance(meters, units);
  }

  function microphoneOffset(millimeters, units) {
    if (units === 'metric') return `${number(millimeters, 1)} mm`;
    return `${number(millimeters * METERS_PER_MILLIMETER / METERS_PER_INCH, 2)} in`;
  }

  function equation({ verticalDrop, horizontalDistance, length }, units) {
    const isMetric = units === 'metric';
    const scale = isMetric ? 1 : METERS_PER_FOOT;
    const term = (meters) => number(meters / scale, 4);
    const unit = isMetric ? 'm' : 'ft';
    return `√(${term(verticalDrop)}² + ${term(horizontalDistance)}²) ≈ ${term(length)} ${unit}`;
  }

  return { distance, cableLengthParts, extraLength, microphoneOffset, equation, angle: (degrees) => `${number(degrees, 1)}°` };
}
