/* Pure summaries used by the reliability report and developer panel. */
export function summarizeSamples(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return { count: 0, average: null, p95: null, maximum: null };
  return {
    count: sorted.length,
    average: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    p95: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    maximum: sorted[sorted.length - 1]
  };
}

// The caller supplies chronological order so app-specific sorting stays local.
export function createMarkerReportSnapshot(markers) {
  return markers.map((marker) => ({
    type: marker.type,
    timecode: marker.timecode ?? null,
    frameRate: marker.frameRate ?? null,
    timelineFrame: Number.isFinite(marker.timelineFrame) ? marker.timelineFrame : null,
    elapsedMs: Number.isFinite(marker.elapsedMs) ? marker.elapsedMs : null,
    sessionElapsedMs: Number.isFinite(marker.sessionElapsedMs) ? marker.sessionElapsedMs : null,
    segmentElapsedMs: Number.isFinite(marker.segmentElapsedMs) ? marker.segmentElapsedMs : null,
    clockSource: marker.clockSource ?? null,
    inputSource: marker.inputSource ?? null,
    inputEventToHandlerMs: Number.isFinite(marker.inputEventToHandlerMs) ? marker.inputEventToHandlerMs : null,
    noiseBackdateMs: Number.isFinite(marker.noiseBackdateMs) ? marker.noiseBackdateMs : null
  }));
}
