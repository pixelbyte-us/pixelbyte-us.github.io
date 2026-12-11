/*
 * Marker format builders.
 * These functions accept session data and return Blob output; they do not
 * read application state, access the DOM, or save files.
 */
import {
  frameIndexToTimecode,
  rateById,
  rateFromCode
} from "./timecode.js?v=51";
import { sortMarkersChronologically, toRomanNumeral } from "./marker-numbering.js?v=51";

export function formatMarkerType(type) {
  return ({ "False take": "False Take", "New piece": "New Piece" })[type] || type;
}

function getPieceReferenceParts(reference) {
  const match = /^(\d+)(?:\s*·\s*([IVXLCDM]+))?$/.exec(String(reference ?? ""));
  return { pieceNumber: match?.[1] || "", movementRoman: match?.[2] || "" };
}

function romanNumeralToNumber(roman) {
  const values = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  let previous = 0;
  for (const numeral of roman) {
    const value = values[numeral] || 0;
    total += value < previous ? -value : value;
    previous = value;
  }
  return total;
}

export function formatConcertPieceExportName(marker, concertMarkers) {
  const { pieceNumber, movementRoman } = getPieceReferenceParts(marker.reference);
  if (!pieceNumber) return "Piece";
  if (marker.type === "Movement") {
    return `Piece ${pieceNumber} - ${toRomanNumeral(romanNumeralToNumber(movementRoman) + 1)}`;
  }
  const hasMovements = concertMarkers.some((candidate) =>
    candidate.type === "Movement" && getPieceReferenceParts(candidate.reference).pieceNumber === pieceNumber
  );
  return `Piece ${pieceNumber}${hasMovements ? " - I" : ""}`;
}

export function formatMidiMarkerName(marker, mode, concertMarkers) {
  if (marker.type === "Noise") return "Noise";
  if (mode === "recording") {
    if (marker.type === "Take") return `Take ${marker.reference}`;
    if (marker.type === "False take") return `False Take ${marker.reference}`;
    return formatMarkerType(marker.type);
  }
  if (marker.type === "New piece" || marker.type === "Movement") {
    return formatConcertPieceExportName(marker, concertMarkers);
  }
  if (marker.type === "Intermission") return "Intermission";
  return formatMarkerType(marker.type);
}

function formatCsvTimecode(milliseconds) {
  const roundedMilliseconds = Math.max(0, Math.round(milliseconds));
  const wholeSeconds = Math.floor(roundedMilliseconds / 1000);
  const fraction = roundedMilliseconds % 1000;
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;
  return `${[hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":")}.${String(fraction).padStart(3, "0")}`;
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export function buildMarkerCsv({ mode, markers, concertMarkers = markers }) {
  const recordingHeaders = ["Timecode", "Marker type", "Take number", "Take marker", "False take marker"];
  const concertHeaders = ["Timecode", "Marker type", "Piece number"];
  const rows = [mode === "concert" ? concertHeaders : recordingHeaders];

  for (const marker of sortMarkersChronologically(markers)) {
    const timecode = marker.clockSource === "manual"
      ? formatCsvTimecode(marker.elapsedMs)
      : marker.timecode || formatCsvTimecode(marker.elapsedMs);
    if (mode === "recording") {
      rows.push([
        timecode,
        formatMarkerType(marker.type),
        marker.type === "Noise" ? "" : marker.reference,
        marker.type === "Take" ? `Take ${marker.reference}` : "",
        marker.type === "False take" ? `False Take ${marker.reference}` : ""
      ]);
      continue;
    }
    const pieceLabel = marker.type === "New piece" || marker.type === "Movement"
      ? formatConcertPieceExportName(marker, concertMarkers).replace(/^Piece\s*/, "")
      : marker.type === "Noise" || marker.type === "Intermission"
        ? ""
        : getPieceReferenceParts(marker.reference).pieceNumber;
    rows.push([timecode, marker.type === "New piece" ? "Piece" : formatMarkerType(marker.type), pieceLabel]);
  }
  return new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8"
  });
}

function getMarkerSeconds(marker, fallbackRate) {
  const rate = rateById(marker.frameRateId) || rateFromCode(marker.frameRateCode) || fallbackRate;
  return Math.max(0, Number.isFinite(marker.timelineFrame)
    ? marker.timelineFrame / rate.fps
    : marker.elapsedMs / 1000);
}

export function createExportTimeline(markers, rate) {
  return sortMarkersChronologically(markers).map((marker) => ({
    marker,
    seconds: getMarkerSeconds(marker, rate)
  })).sort((left, right) => left.seconds - right.seconds);
}

function midiVariableLength(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new RangeError("MIDI delta exceeds the Standard MIDI File limit.");
  }
  const bytes = [value % 128];
  value = Math.floor(value / 128);
  while (value > 0) {
    bytes.unshift((value % 128) | 0x80);
    value = Math.floor(value / 128);
  }
  return bytes;
}

function midiUint32(value) {
  return [
    Math.floor(value / 0x1000000) & 0xff,
    Math.floor(value / 0x10000) & 0xff,
    Math.floor(value / 0x100) & 0xff,
    value & 0xff
  ];
}

function midiUint16(value) {
  return [(value >> 8) & 0xff, value & 0xff];
}

function midiTrackChunk(trackBytes) {
  return [0x4d, 0x54, 0x72, 0x6b, ...midiUint32(trackBytes.length), ...trackBytes];
}

function midiTextMetaEvent(type, text) {
  const encodedText = new TextEncoder().encode(text);
  return [0x00, 0xff, type, ...midiVariableLength(encodedText.length), ...encodedText];
}

function midiTempoMetaEvent(microsecondsPerQuarterNote) {
  return [
    0x00, 0xff, 0x51, 0x03,
    (microsecondsPerQuarterNote >>> 16) & 0xff,
    (microsecondsPerQuarterNote >>> 8) & 0xff,
    microsecondsPerQuarterNote & 0xff
  ];
}

export function buildSmpteMidi({ rate, timeline, mode, concertMarkers }) {
  const smpteCode = rate.code === 0 ? 0xe8 : rate.code === 1 ? 0xe7 : rate.code === 2 ? 0xe3 : 0xe2;
  const midiFramesPerSecond = rate.code === 0 ? 24 : rate.code === 1 ? 25 : rate.code === 2 ? 30000 / 1001 : 30;
  const markerTrack = midiTextMetaEvent(0x03, "Take Tracker Markers");
  let previousTick = 0;
  for (const { marker, seconds } of timeline) {
    const tick = Math.max(previousTick, Math.round(seconds * midiFramesPerSecond * 40));
    const markerText = new TextEncoder().encode(formatMidiMarkerName(marker, mode, concertMarkers));
    markerTrack.push(...midiVariableLength(tick - previousTick), 0xff, 0x06, ...midiVariableLength(markerText.length), ...markerText);
    previousTick = tick;
  }
  markerTrack.push(0x00, 0xff, 0x2f, 0x00);
  const conductorTrack = [...midiTextMetaEvent(0x03, "Take Tracker Conductor"), 0x00, 0xff, 0x2f, 0x00];
  const header = [0x4d, 0x54, 0x68, 0x64, ...midiUint32(6), ...midiUint16(1), ...midiUint16(2), smpteCode, 40];
  return new Blob([new Uint8Array([...header, ...midiTrackChunk(markerTrack), ...midiTrackChunk(conductorTrack)])], { type: "audio/midi" });
}

export function buildReaperMidi({ timeline, mode, concertMarkers }) {
  const pulsesPerQuarter = 960;
  const microsecondsPerQuarter = 500000;
  const ticksPerSecond = pulsesPerQuarter * 1000000 / microsecondsPerQuarter;
  const markerTrack = midiTextMetaEvent(0x03, "Take Tracker Markers");
  let previousTick = 0;
  for (const { marker, seconds } of timeline) {
    const tick = Math.max(previousTick, Math.ceil(seconds * ticksPerSecond));
    const markerName = new TextEncoder().encode(formatMidiMarkerName(marker, mode, concertMarkers));
    markerTrack.push(...midiVariableLength(tick - previousTick), 0xff, 0x06, ...midiVariableLength(markerName.length), ...markerName);
    previousTick = tick;
  }
  markerTrack.push(0x00, 0xff, 0x2f, 0x00);
  const conductorTrack = [
    ...midiTextMetaEvent(0x03, "Take Tracker Conductor"),
    ...midiTempoMetaEvent(microsecondsPerQuarter),
    0x00, 0xff, 0x2f, 0x00
  ];
  const header = [0x4d, 0x54, 0x68, 0x64, ...midiUint32(6), ...midiUint16(1), ...midiUint16(2), ...midiUint16(pulsesPerQuarter)];
  return new Blob([new Uint8Array([...header, ...midiTrackChunk(markerTrack), ...midiTrackChunk(conductorTrack)])], { type: "audio/midi" });
}

export function buildReaperMarkerCsv({ rate, timeline, mode, concertMarkers }) {
  const rows = [["Name", "Start", "End"]];
  for (const { marker, seconds } of timeline) {
    const frame = Math.round(seconds * rate.fps);
    rows.push([formatMidiMarkerName(marker, mode, concertMarkers), frameIndexToTimecode(frame, rate), ""]);
  }
  return new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}

function riffText(value) {
  return Array.from(new TextEncoder().encode(value));
}

function riffUint32(value) {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

function riffChunk(name, payload) {
  return [...riffText(name), ...riffUint32(payload.length), ...payload, ...(payload.length % 2 ? [0] : [])];
}

export function estimateSequoiaDataBytes(timeline, sampleRate, bytesPerSample) {
  const lastMarkerSample = timeline.reduce((last, { seconds }) => Math.max(last, Math.round(seconds * sampleRate)), 0);
  return Math.max(sampleRate, lastMarkerSample + sampleRate) * bytesPerSample;
}

export function buildSequoiaAudioMarkerWav({ rate, timeline, mode, concertMarkers, sampleRate, bitDepth }) {
  if (![44100, 48000, 88200, 96000, 176400, 192000].includes(sampleRate) || ![16, 24, 32].includes(bitDepth)) {
    throw new Error("Choose a supported Sequoia sample rate and PCM bit depth.");
  }
  const bytesPerSample = bitDepth / 8;
  const blockAlign = bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const markerSamples = timeline.map(({ marker, seconds }, index) => ({ marker, cueId: index + 1, sampleOffset: Math.round(seconds * sampleRate) }));
  const totalSamples = markerSamples.reduce((end, { sampleOffset }) => Math.max(end, sampleOffset + sampleRate), sampleRate);
  const cuePayload = [...riffUint32(markerSamples.length)];
  const labelChunks = [];
  markerSamples.forEach(({ marker, cueId, sampleOffset }) => {
    cuePayload.push(...riffUint32(cueId), ...riffUint32(sampleOffset), ...riffText("data"), ...riffUint32(0), ...riffUint32(0), ...riffUint32(sampleOffset));
    labelChunks.push(...riffChunk("labl", [...riffUint32(cueId), ...riffText(formatMidiMarkerName(marker, mode, concertMarkers)), 0]));
  });
  const formatChunk = riffChunk("fmt ", [1, 0, 1, 0, ...riffUint32(sampleRate), ...riffUint32(byteRate), blockAlign, 0, bitDepth & 0xff, (bitDepth >> 8) & 0xff]);
  const dataSize = totalSamples * blockAlign;
  const dataHeader = [...riffText("data"), ...riffUint32(dataSize)];
  const dataPadding = dataSize % 2 ? [0] : [];
  const cueChunk = riffChunk("cue ", cuePayload);
  const labelListChunk = riffChunk("LIST", [...riffText("adtl"), ...labelChunks]);
  const riffSize = 4 + formatChunk.length + dataHeader.length + dataSize + dataPadding.length + cueChunk.length + labelListChunk.length;
  if (riffSize > 0xffffffff) throw new Error("The silent marker WAV exceeds the standard WAV size limit.");
  const header = [...riffText("RIFF"), ...riffUint32(riffSize), ...riffText("WAVE")];
  const zeroBlock = new Uint8Array(Math.min(dataSize, 16 * 1024 * 1024));
  const silenceParts = [];
  for (let remaining = dataSize; remaining > 0; remaining -= zeroBlock.length) {
    silenceParts.push(zeroBlock.subarray(0, Math.min(remaining, zeroBlock.length)));
  }
  return new Blob([new Uint8Array(header), new Uint8Array(formatChunk), new Uint8Array(dataHeader), ...silenceParts, new Uint8Array(dataPadding), new Uint8Array(cueChunk), new Uint8Array(labelListChunk)], { type: "audio/wav" });
}

function escapeReaperText(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"').replace(/[\r\n]+/g, " ");
}

function getReaperTimeMode(rate) {
  const settings = {
    "23.976": [0, 24, 2], "24": [1, 24, 0], "25": [2, 25, 0],
    "29.97df": [3, 30, 1], "29.97ndf": [4, 30, 2], "30": [5, 30, 0]
  };
  const [preset, nominal, rateFlag] = settings[rate.id] || [2, 25, 0];
  return `  TIMEMODE 5 ${preset} 0 ${nominal} ${rateFlag} -1 0 0`;
}

export function buildReaperMarkerProject({ rate, timeline, mode, concertMarkers }) {
  const markerLines = timeline.map(({ marker, seconds }, index) =>
    `  MARKER ${index + 1} ${seconds.toFixed(9)} "${escapeReaperText(formatMidiMarkerName(marker, mode, concertMarkers))}" 0`
  );
  const projectLines = [
    '<REAPER_PROJECT 0.1 "7.0" 0 0',
    "  RIPPLE 0", "  GROUPOVERRIDE 0 0 0", "  AUTOXFADE 1", "  TEMPO 120 4 4",
    getReaperTimeMode(rate), "  PLAYRATE 1 0 0.25 4", ...markerLines, ">"
  ];
  return new Blob([projectLines.join("\r\n")], { type: "text/plain;charset=utf-8" });
}
