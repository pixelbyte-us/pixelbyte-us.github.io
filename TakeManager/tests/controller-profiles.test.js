import test from "node:test";
import assert from "node:assert/strict";
import {
  createControllerProfileSnapshot,
  validateControllerProfile,
  validateMidiPreset
} from "../controller-profiles.js";

const actionNames = { record: "Record", stop: "Stop" };
const defaults = { record: { code: "KeyR", label: "R" }, stop: { code: "KeyS", label: "S" } };
const inputs = [{ id: "new-device-id", name: "Controller" }];
const getDeviceName = (input) => input?.name || "";

test("MIDI preset rebinds a saved device by name and ignores unknown actions", () => {
  const mappings = validateMidiPreset({
    format: "take-tracker-midi-preset", version: 1,
    mappings: {
      record: { kind: "note", channel: 0, number: 60, inputId: "old-id", deviceName: "Controller" },
      obsolete: { kind: "cc", channel: 0, number: 1, inputId: "old-id" }
    }
  }, { actionNames, availableInputs: inputs, getDeviceName });
  assert.deepEqual(mappings.record, {
    inputId: "new-device-id", kind: "note", channel: 0, number: 60, deviceName: "Controller"
  });
  assert.deepEqual(Object.keys(mappings), ["record"]);
});

test("MIDI preset rejects invalid control ranges and unsupported files", () => {
  assert.throws(() => validateMidiPreset({ format: "wrong", version: 1, mappings: {} }, { actionNames }), /supported/);
  assert.throws(() => validateMidiPreset({ format: "take-tracker-midi-preset", version: 1, mappings: {
    record: { kind: "note", channel: 16, number: 60, inputId: "x" }
  } }, { actionNames }), /channel/);
});

test("controller profile restores valid assignments while retaining keyboard defaults", () => {
  const profile = validateControllerProfile({
    format: "take-tracker-controller-profile", version: 1, name: "  Stage  ",
    midiMappings: { record: { kind: "cc", channel: 1, number: 12, inputId: "device", deviceName: "Controller" } },
    keyboardMappings: { record: { code: "F13", label: "F13" }, unknown: { code: "F14" } }
  }, { actionNames, defaultKeyboardMappings: defaults, availableInputs: inputs, getDeviceName });
  assert.equal(profile.name, "Stage");
  assert.deepEqual(profile.keyboardMappings, { record: { code: "F13", label: "F13" }, stop: defaults.stop });
  assert.equal(profile.midiMappings.record.inputId, "new-device-id");
});

test("profile snapshot is portable and includes device names and timestamp", () => {
  const snapshot = createControllerProfileSnapshot("Tour", {
    record: { inputId: "id", kind: "note", channel: 0, number: 1 }
  }, defaults, (id) => id === "id" ? "Controller" : "", "2026-12-11T00:00:00.000Z");
  assert.equal(snapshot.format, "take-tracker-controller-profile");
  assert.equal(snapshot.updatedAt, "2026-12-11T00:00:00.000Z");
  assert.equal(snapshot.midiMappings.record.deviceName, "Controller");
  assert.deepEqual(snapshot.keyboardMappings, defaults);
});
