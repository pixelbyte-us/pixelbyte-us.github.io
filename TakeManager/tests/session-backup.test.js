import test from "node:test";
import assert from "node:assert/strict";
import { makeSessionBackup, parseSessionBackup, sessionBackupFilename } from "../session-backup.js";

const snapshot = {
  version: 2,
  sessionMode: "concert",
  sessionName: "Tour",
  elapsedMs: 12000,
  markerLogs: {
    recording: [{ id: 1, type: "Take", elapsedMs: 4000 }],
    concert: [{ id: 2, type: "New piece", elapsedMs: 8000 }]
  }
};

test("session backups preserve both marker histories", () => {
  const encoded = makeSessionBackup("Tour", snapshot, "2026-12-11T00:00:00Z");
  const restored = parseSessionBackup(JSON.stringify(encoded));
  assert.equal(restored.sessionName, "Tour");
  assert.deepEqual(restored.snapshot.markerLogs, snapshot.markerLogs);
});

test("session backup import rejects unsupported or malformed marker records", () => {
  assert.throws(() => parseSessionBackup("not JSON"), /valid session backup JSON/);
  assert.throws(() => parseSessionBackup(JSON.stringify({ format: "wrong", version: 1 })), /not a supported/);
  const bad = makeSessionBackup("Tour", {
    version: 2,
    markerLogs: { recording: [{ id: 1, type: "script", elapsedMs: 0 }], concert: [] }
  });
  assert.throws(() => parseSessionBackup(JSON.stringify(bad)), /invalid marker data/);
});

test("session backup filenames are safe and dated", () => {
  assert.equal(sessionBackupFilename("Tour / 2026?", new Date(2026, 11, 11)), "Tour-2026-2026-12-11-session-backup.json");
  assert.equal(sessionBackupFilename("", new Date(2026, 11, 11)), "2026-12-11-session-backup.json");
});
