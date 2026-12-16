import { METERS_PER_FOOT, propagationMilliseconds } from './acoustic-math.js';

export function formatAngularCalculation(solution, speed, units, locale) {
  // Decimal feet keep the equations readable while measurement fields use whole inches.
  const unitsPerMeter = units === 'us' ? 1 / METERS_PER_FOOT : 1;
  const unit = units === 'us' ? 'ft' : 'm';
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 4, useGrouping: false }).format;
  const distance = (meters) => format(meters * unitsPerMeter);
  const { referenceHeight, pointHeight, rise, horizontal, path } = solution;
  const height = distance(Math.abs(rise));
  const delay = propagationMilliseconds(path, speed);
  return {
    height: `|${distance(pointHeight)} − ${distance(referenceHeight)}| = ${height} ${unit}`,
    distance: `√(${distance(horizontal)}² + ${height}²) ≈ ${distance(path)} ${unit}`,
    delay: `${distance(path)} ${unit} ÷ ${(speed * unitsPerMeter).toFixed(1)} ${unit}/s × 1,000 ≈ ${delay.toFixed(2)} ms`,
  };
}
