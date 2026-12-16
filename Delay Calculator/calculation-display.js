import { propagationMilliseconds } from './acoustic-math.js';
import { METERS_PER_FOOT } from './measurement-units.js';

export function formatAngularCalculation(solution, speed, units, locale) {
  // Decimal feet keep the equations readable while measurement fields use whole inches.
  const unitsPerMeter = units === 'us' ? 1 / METERS_PER_FOOT : 1;
  const unit = units === 'us' ? 'ft' : 'm';
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 4, useGrouping: false }).format;
  const distance = (meters) => format(meters * unitsPerMeter);
  const { referenceHeight, pointHeight, rise, horizontal, path } = solution;
  const height = distance(Math.abs(rise));
  const base = distance(horizontal);
  const diagonal = distance(path);
  const delay = propagationMilliseconds(path, speed);
  const validSpeed = Number.isFinite(speed) && speed > 0;
  const soundSpeed = validSpeed ? `${(speed * unitsPerMeter).toFixed(1)} ${unit}/s` : '—';
  const travelTime = delay === null ? '—' : `${delay.toFixed(2)} ms`;
  return {
    heightDifference: `${height} ${unit}`,
    baseDistance: `${base} ${unit}`,
    pathDistance: `${diagonal} ${unit}`,
    soundSpeed,
    travelTime,
    height: `|${distance(pointHeight)} − ${distance(referenceHeight)}| = ${height} ${unit}`,
    distance: `√(${base}² + ${height}²) ≈ ${diagonal} ${unit}`,
    delay: delay === null ? '—' : `${diagonal} ${unit} ÷ ${soundSpeed} × 1,000 ≈ ${travelTime}`,
  };
}
