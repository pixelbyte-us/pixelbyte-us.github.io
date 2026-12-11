import test from "node:test";
import assert from "node:assert/strict";
import { FRAME_RATES } from "../timecode.js";
import {
  buildMarkerCsv,
  buildReaperMarkerCsv,
  buildReaperMarkerProject,
  buildReaperMidi,
  buildSequoiaAudioMarkerWav,
  buildSmpteMidi,
  createExportTimeline
} from "../marker-exports.js";

const rate = FRAME_RATES["25"];
const concertMarkers = [
  { id: 1, type: "New piece", reference: "4", elapsedMs: 3000, timelineFrame: 75, frameRateId: "25" },
  { id: 2, type: "Movement", reference: "4 · I", elapsedMs: 4000, timelineFrame: 100, frameRateId: "25" },
  { id: 3, type: "Noise", reference: "4 · II", elapsedMs: 5000, timelineFrame: 125, frameRateId: "25" },
  { id: 4, type: "Intermission", reference: "4 · II", elapsedMs: 6000, timelineFrame: 150, frameRateId: "25" }
];
const exportContext = {
  rate,
  timeline: createExportTimeline(concertMarkers, rate),
  mode: "concert",
  concertMarkers
};

function decodeFirstTrackMarkers(bytes) {
  let cursor = 22;
  let tick = 0;
  const events = [];
  while (cursor < bytes.length) {
    let delta = 0;
    let byte;
    do {
      byte = bytes[cursor++];
      delta = delta * 128 + (byte & 0x7f);
    } while (byte & 0x80);
    tick += delta;
    assert.equal(bytes[cursor++], 0xff, "expected MIDI meta event");
    const type = bytes[cursor++];
    let length = 0;
    do {
      byte = bytes[cursor++];
      length = length * 128 + (byte & 0x7f);
    } while (byte & 0x80);
    const value = new TextDecoder().decode(bytes.slice(cursor, cursor + length));
    cursor += length;
    if (type === 0x06) events.push({ tick, value });
    if (type === 0x2f) break;
  }
  return events;
}

test("REAPER marker CSV preserves frame positions and classical naming", async () => {
  assert.equal(await buildReaperMarkerCsv(exportContext).text(), [
    '"Name","Start","End"',
    '"Piece 4 - I","00:00:03:00",""',
    '"Piece 4 - II","00:00:04:00",""',
    '"Noise","00:00:05:00",""',
    '"Intermission","00:00:06:00",""'
  ].join("\r\n"));
});

test("REAPER project marker export matches its marker-only fixture", async () => {
  assert.equal(await buildReaperMarkerProject(exportContext).text(), [
    '<REAPER_PROJECT 0.1 "7.0" 0 0',
    "  RIPPLE 0",
    "  GROUPOVERRIDE 0 0 0",
    "  AUTOXFADE 1",
    "  TEMPO 120 4 4",
    "  TIMEMODE 5 2 0 25 0 -1 0 0",
    "  PLAYRATE 1 0 0.25 4",
    '  MARKER 1 3.000000000 "Piece 4 - I" 0',
    '  MARKER 2 4.000000000 "Piece 4 - II" 0',
    '  MARKER 3 5.000000000 "Noise" 0',
    '  MARKER 4 6.000000000 "Intermission" 0',
    ">"
  ].join("\r\n"));
});

test("REAPER CSV and RPP retain exact three-hour frame positions", async () => {
  const markers = [{ id: 1, type: "Noise", reference: "7", elapsedMs: 10800000, timelineFrame: 270000, frameRateId: "25" }];
  const context = { ...exportContext, timeline: createExportTimeline(markers, rate) };
  assert.equal(await buildReaperMarkerCsv(context).text(), [
    '"Name","Start","End"',
    '"Noise","03:00:00:00",""'
  ].join("\r\n"));
  assert.ok((await buildReaperMarkerProject(context).text()).includes('  MARKER 1 10800.000000000 "Noise" 0'));
});

test("general concert CSV keeps marker categories and piece column", async () => {
  const csv = buildMarkerCsv({ mode: "concert", markers: concertMarkers, concertMarkers });
  assert.deepEqual([...new Uint8Array(await csv.arrayBuffer()).slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(await csv.text(), [
    "\"Timecode\",\"Marker type\",\"Piece number\"",
    '"00:00:03.000","Piece","4 - I"',
    '"00:00:04.000","Movement","4 - II"',
    '"00:00:05.000","Noise",""',
    '"00:00:06.000","Intermission",""'
  ].join("\r\n"));
});

test("MIDI exporters produce Type 1 files with their expected division", async () => {
  const reaper = new Uint8Array(await buildReaperMidi(exportContext).arrayBuffer());
  const smpte = new Uint8Array(await buildSmpteMidi(exportContext).arrayBuffer());
  assert.deepEqual([...reaper.slice(0, 14)], [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 0x03, 0xc0]);
  assert.deepEqual([...smpte.slice(0, 14)], [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 0xe7, 40]);
  assert.deepEqual(decodeFirstTrackMarkers(smpte), [
    { tick: 3000, value: "Piece 4 - I" },
    { tick: 4000, value: "Piece 4 - II" },
    { tick: 5000, value: "Noise" },
    { tick: 6000, value: "Intermission" }
  ]);
});

test("REAPER MIDI marker positions use absolute seconds on a 120 BPM, 960 PPQ timeline", async () => {
  const longMarkers = [
    { id: 1, type: "New piece", reference: "1", elapsedMs: 1, timelineFrame: 75, frameRateId: "25" },
    { id: 2, type: "Noise", reference: "1", elapsedMs: 2, timelineFrame: 270000, frameRateId: "25" }
  ];
  const context = { ...exportContext, timeline: createExportTimeline(longMarkers, rate) };
  const midi = new Uint8Array(await buildReaperMidi(context).arrayBuffer());
  assert.deepEqual(decodeFirstTrackMarkers(midi), [
    { tick: 5760, value: "Piece 1" },
    { tick: 20736000, value: "Noise" }
  ]);
});

test("REAPER MIDI rounds a 25 fps frame boundary to the nearest available PPQ tick", async () => {
  const markers = [
    { id: 1, type: "New piece", reference: "1", elapsedMs: 0, timelineFrame: 0, frameRateId: "25" },
    { id: 2, type: "Noise", reference: "1", elapsedMs: 40, timelineFrame: 1, frameRateId: "25" }
  ];
  const context = { ...exportContext, timeline: createExportTimeline(markers, rate) };
  const midi = new Uint8Array(await buildReaperMidi(context).arrayBuffer());
  assert.deepEqual(decodeFirstTrackMarkers(midi), [
    { tick: 0, value: "Piece 1" },
    { tick: 77, value: "Noise" }
  ]);
});

test("Sequoia carrier keeps cue markers and rejects unsupported audio settings", async () => {
  const wav = await buildSequoiaAudioMarkerWav({ ...exportContext, sampleRate: 44100, bitDepth: 16 }).arrayBuffer();
  const bytes = new Uint8Array(wav);
  const ascii = new TextDecoder().decode(bytes);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), "RIFF");
  assert.ok(ascii.includes("cue "));
  assert.ok(ascii.includes("Piece 4 - I"));
  assert.throws(() => buildSequoiaAudioMarkerWav({ ...exportContext, sampleRate: 12345, bitDepth: 16 }), /supported/);
});
