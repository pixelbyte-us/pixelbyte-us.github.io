import test from "node:test";
import assert from "node:assert/strict";
import { filterRestorableSessionMemories, mergeSessionMemories } from "../session-memory.js";
import { loadSessionMemories, writeSessionMemory } from "../session-memory.js";

function memoryStorage(entries, failKey) {
  const records = new Map(entries);
  return {
    get length() { return records.size; },
    key: (index) => [...records.keys()][index] ?? null,
    getItem: (key) => records.get(key) ?? null,
    setItem(key, value) {
      if (key === failKey) throw new Error("Quota exceeded");
      records.set(key, value);
    },
    removeItem: (key) => records.delete(key)
  };
}

const legacyKey = "takeManagerSavedSessions";
const legacySessions = ["a", "b"].map((id) => ({
  id, updatedAt: 1, expiresAt: 100, snapshot: { version: 2 }
}));
const legacyCollection = JSON.stringify({ activeSessionId: "a", sessions: legacySessions });

test("legacy sessions migrate and saving one leaves the other record untouched", () => {
  const storage = memoryStorage([[legacyKey, legacyCollection]]);
  assert.equal(loadSessionMemories(storage, 2).activeSessionId, "a");
  assert.equal(storage.getItem(legacyKey), null);
  const otherRecord = storage.getItem("takeManagerSession:b");
  assert.ok(otherRecord);
  writeSessionMemory(storage, { ...legacySessions[0], updatedAt: 3 });
  assert.equal(storage.getItem("takeManagerSession:b"), otherRecord);
  assert.equal(loadSessionMemories(storage, 4).sessions.length, 2);
});

test("interrupted migration retains the original collection", () => {
  const storage = memoryStorage([[legacyKey, legacyCollection]], "takeManagerSession:b");
  assert.deepEqual(loadSessionMemories(storage, 2).sessions, legacySessions);
  assert.equal(storage.getItem(legacyKey), legacyCollection);
  assert.equal(storage.getItem("takeManagerSession:a"), null);
});

test("session merge keeps the newest copy of each ID and retains separate IDs", () => {
  const oldCopy = { id: "a", updatedAt: 10, value: "old" };
  const newerCopy = { id: "a", updatedAt: 20, value: "new" };
  const otherSession = { id: "b", updatedAt: 5, value: "other" };
  assert.deepEqual(mergeSessionMemories([oldCopy, otherSession], [newerCopy]), [newerCopy, otherSession]);
});

test("equal timestamps prefer the later collection, matching cross-tab reconciliation", () => {
  const local = { id: "a", updatedAt: 10, value: "local" };
  const remote = { id: "a", updatedAt: 10, value: "remote" };
  assert.deepEqual(mergeSessionMemories([local], [remote]), [remote]);
});

test("restore keeps unexpired supported snapshots and rejects expired or malformed entries", () => {
  const sessions = [
    { id: "a", expiresAt: 101, snapshot: { version: 1 } },
    { id: "b", expiresAt: 100, snapshot: { version: 2 } },
    { id: "c", expiresAt: 101, snapshot: { version: 3 } },
    { id: 4, expiresAt: 101, snapshot: { version: 1 } },
    null
  ];
  assert.deepEqual(filterRestorableSessionMemories(sessions, 100), [sessions[0]]);
  assert.deepEqual(filterRestorableSessionMemories(null, 100), []);
});
