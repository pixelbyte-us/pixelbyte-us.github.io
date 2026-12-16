// Heights, offsets, and lengths are in meters. The horizontal distance is signed.
export function solveCableHang({ anchorHeight, capsuleHeight, horizontal, micOffset }) {
  if (![anchorHeight, capsuleHeight, horizontal, micOffset].every(Number.isFinite)) {
    return { issue: 'Enter both heights, the horizontal distance, and any custom offset.' };
  }
  if (anchorHeight < 0 || capsuleHeight < 0 || micOffset < 0) {
    return { issue: 'Heights and microphone offsets must be zero or greater.' };
  }

  const cableEndHeight = capsuleHeight + micOffset;
  const verticalDrop = anchorHeight - cableEndHeight;
  // Treat a difference smaller than the precision of the inputs as level.
  const heightPrecision = Number.EPSILON * Math.max(anchorHeight, cableEndHeight);
  if (verticalDrop <= heightPrecision) {
    return { issue: 'The cable end must sit below the hanging point. Lower the capsule height or reduce the microphone offset.' };
  }

  const length = Math.hypot(verticalDrop, horizontal);
  if (!Number.isFinite(length)) return { issue: 'Enter smaller measurements to calculate a cable length.' };
  const horizontalDistance = Math.abs(horizontal);
  // Rationalize length - verticalDrop so short pulls retain their correction.
  const extraLength = horizontalDistance * (horizontalDistance / length) / (1 + verticalDrop / length);
  const angleFromVertical = Math.atan2(horizontalDistance, verticalDrop) * (180 / Math.PI);
  return { cableEndHeight, verticalDrop, horizontalDistance, length, extraLength, angleFromVertical };
}
