// Geometry uses meters and degrees. Sound speed uses meters per second.
const DRY_AIR_HEAT_CAPACITY_RATIO = 1.4;
const DRY_AIR_GAS_CONSTANT = 287.05;
const DEGREES_TO_RADIANS = Math.PI / 180;
const isDistance = (value) => Number.isFinite(value) && value >= 0;

export function speedOfSound(celsius) {
  if (!Number.isFinite(celsius)) return null;
  const kelvin = celsius + 273.15;
  if (kelvin <= 0) return null;
  // Separate the square roots to keep the intermediate product finite.
  return Math.sqrt(DRY_AIR_HEAT_CAPACITY_RATIO * DRY_AIR_GAS_CONSTANT) * Math.sqrt(kelvin);
}

export function propagationMilliseconds(meters, speed) {
  if (!isDistance(meters) || !Number.isFinite(speed) || speed <= 0) return null;
  const milliseconds = meters / speed * 1000;
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

const angleRanges = {
  angle: (value) => Math.abs(value) < 90,
  horizontalAngle: (value) => value > 0 && value < 90,
  verticalAngle: (value) => value > 0 && value < 90,
};

export const isAngleField = (key) => Object.hasOwn(angleRanges, key);
export const isValidAngle = (key, value) => isAngleField(key) && Number.isFinite(value) && angleRanges[key](value);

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
  const radians = elevation * DEGREES_TO_RADIANS;
  const path = Math.abs(rise) / Math.sin(radians);
  const horizontal = Math.abs(rise) / Math.tan(radians);
  if (!Number.isFinite(path)) {
    return { solution: null, issue: 'The angle is too close to level to calculate a distance.' };
  }
  const angle = Math.sign(rise) * elevation;
  return { solution: { horizontal, rise, path, angle }, issue: null };
}

export function solveGeometry(measurement) {
  switch (measurement?.method) {
    case 'direct': {
      const { distance } = measurement;
      return isDistance(distance) ? { path: distance } : null;
    }
    case 'angle': {
      const { horizontal, angle } = measurement;
      if (!isDistance(horizontal) || !isValidAngle('angle', angle)) return null;
      const rise = horizontal * Math.tan(angle * DEGREES_TO_RADIANS);
      const path = Math.hypot(horizontal, rise);
      return Number.isFinite(path) ? { horizontal, rise, path, angle } : null;
    }
    case 'heights': {
      const { horizontal, referenceHeight, pointHeight } = measurement;
      if (![horizontal, referenceHeight, pointHeight].every(isDistance)) return null;
      const rise = pointHeight - referenceHeight;
      // The mic-to-mic path is the hypotenuse of the base distance and height difference.
      const path = Math.hypot(horizontal, rise);
      if (!Number.isFinite(path)) return null;
      const angle = Math.atan2(rise, horizontal) / DEGREES_TO_RADIANS;
      const heightDifference = Math.abs(rise);
      // Equivalent to path - horizontal without subtracting nearly equal lengths.
      const extraDistance = path === 0 ? 0 : heightDifference * (heightDifference / path) / (1 + horizontal / path);
      return { horizontal, referenceHeight, pointHeight, rise, path, extraDistance, angle };
    }
    case 'standAngles':
      return solveStandAngles(measurement).solution;
    default:
      return null;
  }
}

export function measurementResult(measurement, speed) {
  const { solution, issue } = measurement?.method === 'standAngles'
    ? solveStandAngles(measurement)
    : { solution: solveGeometry(measurement), issue: null };
  const delay = solution ? propagationMilliseconds(solution.path, speed) : null;
  return { solution, delay, issue };
}
