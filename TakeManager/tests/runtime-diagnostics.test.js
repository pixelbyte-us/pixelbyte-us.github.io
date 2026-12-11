import test from "node:test";
import assert from "node:assert/strict";
import { createMarkerReportSnapshot, summarizeSamples } from "../runtime-diagnostics.js";

test("sample summary filters invalid values and reports average, p95, and maximum", () => {
  assert.deepEqual(summarizeSamples([10, 20, 30, Infinity, NaN]), {
    count: 3, average: 20, p95: 30, maximum: 30
  });
  assert.deepEqual(summarizeSamples([]), { count: 0, average: null, p95: null, maximum: null });
});

test("marker report snapshot keeps reliability fields and excludes private marker data", () => {
  const [snapshot] = createMarkerReportSnapshot([{
    type: "Noise", timecode: "00:00:01:00", frameRate: "25", timelineFrame: 25,
    elapsedMs: 1000, sessionElapsedMs: 1000, segmentElapsedMs: 500, clockSource: "free-run",
    inputSource: "keyboard", inputEventToHandlerMs: 3, noiseBackdateMs: 1000,
    name: "private session", deviceId: "private-device"
  }]);
  assert.deepEqual(snapshot, {
    type: "Noise", timecode: "00:00:01:00", frameRate: "25", timelineFrame: 25,
    elapsedMs: 1000, sessionElapsedMs: 1000, segmentElapsedMs: 500, clockSource: "free-run",
    inputSource: "keyboard", inputEventToHandlerMs: 3, noiseBackdateMs: 1000
  });
});
