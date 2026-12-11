/* Mode-specific marker references. Inputs are treated as read-only. */
export function sortMarkersChronologically(markers) {
  return [...markers].sort((left, right) => left.elapsedMs - right.elapsedMs || left.id - right.id);
}

export function falseTakeLetters(count) {
  let letters = "";
  while (count > 0) {
    count -= 1;
    letters = String.fromCharCode(97 + (count % 26)) + letters;
    count = Math.floor(count / 26);
  }
  return letters;
}

export function toRomanNumeral(number) {
  const values = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
  ];
  let result = "";
  for (const [value, numeral] of values) {
    while (number >= value) {
      result += numeral;
      number -= value;
    }
  }
  return result;
}

export function deriveRecordingNumbering(markers) {
  let nextTakeNumber = 1;
  let falseTakeCount = 0;
  const references = new Map();

  for (const marker of sortMarkersChronologically(markers)) {
    if (marker.type === "Take") {
      references.set(marker.id, `${nextTakeNumber}${falseTakeCount ? falseTakeLetters(falseTakeCount) : ""}`);
      nextTakeNumber += 1;
      falseTakeCount = 0;
    } else if (marker.type === "False take") {
      falseTakeCount += 1;
      references.set(marker.id, `${nextTakeNumber}${falseTakeLetters(falseTakeCount)}`);
    } else if (marker.type === "Noise") {
      references.set(marker.id, `${nextTakeNumber}${falseTakeCount ? falseTakeLetters(falseTakeCount) : ""}`);
    }
  }
  return { references, nextTakeNumber, falseTakeCount };
}

export function deriveConcertNumbering(markers, skipEvents = []) {
  let pieceNumber = 0;
  let movementNumber = 0;
  const references = new Map();
  const events = [
    ...markers.map((marker) => ({ id: marker.id, marker })),
    ...skipEvents.map((skip) => ({ id: skip.id, skip }))
  ].sort((left, right) => left.id - right.id);

  for (const event of events) {
    if (event.skip) {
      if (event.skip.kind === "piece") {
        pieceNumber += 1;
        movementNumber = 0;
      } else {
        if (pieceNumber === 0) pieceNumber = 1;
        movementNumber += 1;
      }
      continue;
    }

    const marker = event.marker;
    if (marker.type === "New piece") {
      pieceNumber += 1;
      movementNumber = 0;
      references.set(marker.id, String(pieceNumber));
    } else if (marker.type === "Movement") {
      if (pieceNumber === 0) pieceNumber = 1;
      movementNumber += 1;
      references.set(marker.id, `${pieceNumber} · ${toRomanNumeral(movementNumber)}`);
    } else {
      references.set(marker.id, pieceNumber === 0
        ? "—"
        : movementNumber
          ? `${pieceNumber} · ${toRomanNumeral(movementNumber)}`
          : String(pieceNumber));
    }
  }
  return { references, pieceNumber, movementNumber };
}
