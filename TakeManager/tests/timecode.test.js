import test from "node:test";
import assert from "node:assert/strict";
import {
  FRAME_RATES,
  convertFrameIndex,
  frameIndexToTimecode,
  normalizeManualTimecode,
  parseManualTimecode
} from "../timecode.js";

test("timecode round-trips representative frame rates", () => {
  for (const id of ["24", "25", "29.97df", "29.97ndf", "30"]) {
    const rate = FRAME_RATES[id];
    const frames = rate.nominal * (3 * 3600 + 17 * 60 + 42) + 11;
    assert.equal(parseManualTimecode(frameIndexToTimecode(frames, rate), rate), frames, id);
  }
});

test("drop-frame skips forbidden frame labels", () => {
  const rate = FRAME_RATES["29.97df"];
  assert.throws(() => parseManualTimecode("00:01:00;00", rate), /skipped/);
  assert.throws(() => parseManualTimecode("00:01:00;01", rate), /skipped/);
  assert.equal(parseManualTimecode("00:01:00;02", rate), 1800);
});

test("incomplete timecode entry pads and keeps the selected separator", () => {
  assert.equal(normalizeManualTimecode("1:2:3", FRAME_RATES["25"]), "01:02:03:00");
  assert.equal(normalizeManualTimecode("123", FRAME_RATES["29.97df"]), "00:00:01;23");
});

test("frame-rate conversion rounds to the nearest target frame", () => {
  assert.equal(convertFrameIndex(100, FRAME_RATES["25"], FRAME_RATES["30"]), 120);
});
