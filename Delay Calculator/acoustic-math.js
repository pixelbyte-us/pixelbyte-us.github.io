export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_INCH = 0.0254;

export function feetAndInchesToMeters(feet, inches) {
  if ((feet === null && inches === null) || feet < 0 || inches < 0) return null;
  return (feet ?? 0) * METERS_PER_FOOT + (inches ?? 0) * METERS_PER_INCH;
}

export function metersToFeetAndInches(meters) {
  if (meters === null) return [null, null];
  const totalInches = Math.round(meters / METERS_PER_INCH);
  const feet = Math.floor(totalInches / 12);
  return [feet, totalInches % 12];
}

export const celsiusToFahrenheit = (celsius) => celsius * 9 / 5 + 32;
export const fahrenheitToCelsius = (fahrenheit) => (fahrenheit - 32) * 5 / 9;

export function speedOfSound(celsius) {
  // NASA ideal-gas relation, using dry air's heat-capacity ratio and gas constant.
  const kelvin = celsius + 273.15;
  return Number.isFinite(celsius) && kelvin > 0 ? Math.sqrt(1.4 * 287.05 * kelvin) : null;
}

export function propagationMilliseconds(meters, speed) {
  return speed > 0 ? meters / speed * 1000 : null;
}

const isDistance = (value) => Number.isFinite(value) && value >= 0;

const angleRanges = {
  angle: (value) => Math.abs(value) < 90,
  horizontalAngle: (value) => value > 0 && value < 90,
  verticalAngle: (value) => value > 0 && value < 90,
};

export const isAngleField = (key) => Object.hasOwn(angleRanges, key);
export const isValidAngle = (key, value) => Number.isFinite(value) && angleRanges[key](value);

export function solveStandAngles({ referenceHeight, pointHeight, horizontalAngle, verticalAngle }) {
  if (![referenceHeight, pointHeight].every(isDistance)) {
    return { solution: null, issue: 'Enter both stand heights measured from the same level.' };
  }
  const rise = pointHeight - referenceHeight;
  if (rise === 0) {
    return { solution: null, issue: 'Equal stand heights leave no vertical distance to solve the triangle. Use a direct or horizontal distance.' };
  }

  const angles = [];
  if (horizontalAngle != null) angles.push(['horizontalAngle', horizontalAngle]);
  if (verticalAngle != null) angles.push(['verticalAngle', verticalAngle]);
  if (!angles.length) {
    return { solution: null, issue: 'Enter the angle from horizontal or the angle from vertical.' };
  }
  if (angles.some(([key, value]) => !isValidAngle(key, value))) {
    return { solution: null, issue: 'Enter angles greater than 0° and less than 90°.' };
  }
  if (angles.length === 2 && Math.abs(horizontalAngle + verticalAngle - 90) > 1) {
    return { solution: null, issue: 'The two angles should add up to 90° within 1°. Check the readings or clear one angle.' };
  }

  // Convert both readings to an angle from horizontal before averaging.
  const fromHorizontal = angles.map(([key, value]) => key === 'horizontalAngle' ? value : 90 - value);
  const elevation = fromHorizontal.reduce((sum, value) => sum + value, 0) / fromHorizontal.length;
  const radians = elevation * Math.PI / 180;
  const path = Math.abs(rise) / Math.sin(radians);
  const horizontal = Math.abs(rise) / Math.tan(radians);
  if (!Number.isFinite(path)) {
    return { solution: null, issue: 'The angle is too close to level to calculate a distance.' };
  }
  const angle = Math.sign(rise) * elevation;
  return { solution: { horizontal, rise, path, difference: path, angle }, issue: null };
}

export function solveGeometry(measurement) {
  switch (measurement.method) {
    case 'direct': {
      const { distance } = measurement;
      return isDistance(distance) ? { path: distance, difference: distance } : null;
    }
    case 'angle': {
      const { horizontal, angle } = measurement;
      if (!isDistance(horizontal) || !isValidAngle('angle', angle)) return null;
      const rise = horizontal * Math.tan(angle * Math.PI / 180);
      const path = Math.hypot(horizontal, rise);
      return Number.isFinite(path) ? { horizontal, rise, path, difference: path, angle } : null;
    }
    case 'heights': {
      const { horizontal, referenceHeight, pointHeight } = measurement;
      if (![horizontal, referenceHeight, pointHeight].every(isDistance)) return null;
      const rise = pointHeight - referenceHeight;
      // The mic-to-mic path is the hypotenuse of the base distance and height difference.
      const path = Math.hypot(horizontal, rise);
      if (!Number.isFinite(path)) return null;
      const angle = Math.atan2(rise, horizontal) * 180 / Math.PI;
      const heightDifference = Math.abs(rise);
      // Equivalent to path - horizontal without subtracting nearly equal lengths.
      const extraDistance = path === 0 ? 0 : heightDifference * (heightDifference / path) / (1 + horizontal / path);
      return { horizontal, referenceHeight, pointHeight, rise, path, extraDistance, difference: path, angle };
    }
    case 'standAngles':
      return solveStandAngles(measurement).solution;
    case 'source': {
      const { referencePath, pointPath } = measurement;
      if (![referencePath, pointPath].every(isDistance)) return null;
      // The path to the earlier mic is shorter. Delay that channel by the difference.
      return { referencePath, pointPath, difference: referencePath - pointPath };
    }
    default:
      return null;
  }
}

export function measurementResult(measurement, speed) {
  const { solution, issue } = measurement?.method === 'standAngles'
    ? solveStandAngles(measurement)
    : { solution: measurement ? solveGeometry(measurement) : null, issue: null };
  const delay = solution ? propagationMilliseconds(solution.difference, speed) : null;
  return { solution, delay, issue };
}
