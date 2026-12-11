import test from "node:test";
import assert from "node:assert/strict";
import { filterRestorableSessionMemories, mergeSessionMemories } from "../session-memory.js";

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
