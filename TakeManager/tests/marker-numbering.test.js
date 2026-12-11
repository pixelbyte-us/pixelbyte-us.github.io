import test from "node:test";
import assert from "node:assert/strict";
import {
  deriveConcertNumbering,
  deriveRecordingNumbering,
  falseTakeLetters,
  sortMarkersChronologically,
  toRomanNumeral
} from "../marker-numbering.js";

test("recording numbering recalculates false takes, takes, and noise chronologically", () => {
  const markers = [
    { id: 4, type: "Noise", elapsedMs: 4 },
    { id: 3, type: "False take", elapsedMs: 3 },
    { id: 2, type: "Take", elapsedMs: 2 },
    { id: 1, type: "False take", elapsedMs: 1 }
  ];
  const result = deriveRecordingNumbering(markers);
  assert.deepEqual([...result.references], [[1, "1a"], [2, "1a"], [3, "2a"], [4, "2a"]]);
  assert.equal(result.nextTakeNumber, 2);
  assert.equal(result.falseTakeCount, 1);
  assert.equal(markers[0].reference, undefined, "input records remain unchanged");
});

test("false-take suffixes continue alphabetically beyond z", () => {
  assert.deepEqual([1, 26, 27, 28, 52, 53].map(falseTakeLetters), ["a", "z", "aa", "ab", "az", "ba"]);
});

test("concert movement and skip events preserve piece and Roman numeral sequence", () => {
  const markers = [
    { id: 1, type: "New piece" },
    { id: 3, type: "Movement" },
    { id: 6, type: "Noise" },
    { id: 7, type: "New piece" }
  ];
  const skips = [{ id: 2, kind: "movement" }, { id: 4, kind: "piece" }, { id: 5, kind: "movement" }];
  const result = deriveConcertNumbering(markers, skips);
  assert.deepEqual([...result.references], [[1, "1"], [3, "1 · II"], [6, "2 · I"], [7, "3"]]);
  assert.equal(result.pieceNumber, 3);
  assert.equal(result.movementNumber, 0);
  assert.equal(markers[1].reference, undefined, "input records remain unchanged");
});

test("chronological ordering uses marker ID to break same-time ties", () => {
  const markers = [{ id: 2, elapsedMs: 0 }, { id: 1, elapsedMs: 0 }];
  assert.deepEqual(sortMarkersChronologically(markers).map(({ id }) => id), [1, 2]);
  assert.equal(toRomanNumeral(49), "XLIX");
});
