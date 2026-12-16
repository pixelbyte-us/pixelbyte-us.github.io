import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionBackup, defaultAir, finalizeSessionConditions, hasMeasurementSpace,
  importSessionBackup, isNamedSession, loadSessionMemories, localDay, measurementCount,
  pendingAir, readSessionMemory, rememberActiveSession, renameSession, saveSessionMemory, saveWorkspace,
  sessionFromEvent, withSessionLock, writeSessionMemory,
} from '../session-memory.js';

const firstDay = '2026-12-15';
const nextDay = '2026-12-16';
const localTime = new Date(2026, 11, 15, 12).getTime();
const reading = { celsius: 24, source: 'location', measuredAt: localTime };
const location = { latitude: 35, longitude: -111, capturedAt: localTime };
const conditions = { air: reading, location };

function memoryStorage(entries = [], failKey) {
  const values = new Map(entries);
  return {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (key === failKey) throw new Error('Quota exceeded');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  };
}

function session(id, overrides = {}) {
  return {
    id, updatedAt: 10, version: 1, createdAt: localTime, createdDay: firstDay, air: reading,
    name: '', venue: '', notes: '', selectedId: 'main', referenceId: 'main',
    points: [{ id: 'main', category: 'main', name: '', type: 'Decca Tree', notes: '', measurements: {} }],
    ...overrides,
  };
}

test('stores sessions separately and remembers the selected one independently of units', () => {
  const storage = memoryStorage();
  const first = session('first');
  const second = session('second', { updatedAt: 20 });
  writeSessionMemory(storage, first);
  writeSessionMemory(storage, second);
  rememberActiveSession(storage, first.id);
  saveWorkspace(storage, { units: 'us', basic: { method: 'direct', distance: 4 } });
  const secondRecord = storage.getItem('delay-calculator:session:second');

  saveSessionMemory(storage, { ...first, notes: 'Rehearsal' }, 30, () => 'unused');
  assert.equal(storage.getItem('delay-calculator:session:second'), secondRecord);
  const restored = loadSessionMemories(storage, 40);
  assert.equal(restored.activeId, 'first');
  assert.equal(restored.workspace.units, 'us');
  assert.deepEqual(restored.sessions.map(({ id }) => id), ['first', 'second']);
  assert.equal(restored.sessions[0].notes, 'Rehearsal');
});

test('recovers the most recently updated session when the active pointer is missing', () => {
  const storage = memoryStorage();
  writeSessionMemory(storage, session('old'));
  writeSessionMemory(storage, session('recent', { updatedAt: 70 }));
  rememberActiveSession(storage, 'invalid');
  assert.equal(loadSessionMemories(storage, 100).activeId, 'recent');
});

test('keeps measurements and known air readings when migrating the old collection', () => {
  const old = session('old', { createdAt: undefined, createdDay: undefined, air: undefined });
  const known = session('known');
  const legacy = { mode: 'advanced', units: 'us', sessionId: 'old', sessions: [old, known] };
  const storage = memoryStorage([['delay-calculator-v1', JSON.stringify(legacy)]]);
  assert.equal(loadSessionMemories(storage, 100).activeId, 'old');
  assert.equal(storage.getItem('delay-calculator-v1'), null);
  assert.equal(readSessionMemory(storage, 'old').createdAt, null);
  assert.deepEqual(readSessionMemory(storage, 'old').air, defaultAir);
  assert.deepEqual(readSessionMemory(storage, 'known').air, reading);
  assert.deepEqual(readSessionMemory(storage, 'old').points, old.points);
});

test('keeps the legacy source if migration runs out of storage', () => {
  const legacy = JSON.stringify({ sessions: [session('old'), session('fail')] });
  const storage = memoryStorage([['delay-calculator-v1', legacy]], 'delay-calculator:session:fail');
  assert.equal(loadSessionMemories(storage, 100).sessions.length, 2);
  assert.equal(storage.getItem('delay-calculator-v1'), legacy);
  assert.equal(readSessionMemory(storage, 'old'), null);
});

test('forks a stale tab instead of replacing the newer record', () => {
  const storage = memoryStorage();
  const stale = session('same', { notes: 'First' });
  const remote = { ...stale, notes: 'From the other tab', updatedAt: 44 };
  writeSessionMemory(storage, remote);
  const local = { ...stale, notes: 'From this tab' };
  const { saved, other } = saveSessionMemory(storage, local, 50, () => 'copy');
  assert.equal(saved.id, 'copy');
  assert.equal(saved.notes, local.notes);
  assert.deepEqual(other, remote);
  assert.deepEqual(readSessionMemory(storage, stale.id), remote);
  assert.equal(readSessionMemory(storage, 'copy').createdDay, firstDay);
  assert.deepEqual(readSessionMemory(storage, 'copy').air, reading);
});

test('pins recording conditions to the creation day including a late same-day lookup', () => {
  assert.equal(localDay(localTime), firstDay);
  const pending = session('new', { air: pendingAir });
  assert.strictEqual(finalizeSessionConditions(pending, nextDay, conditions), pending);
  const captured = finalizeSessionConditions(pending, firstDay, conditions);
  assert.deepEqual(captured.air, reading);
  assert.deepEqual(captured.location, location);
  assert.strictEqual(finalizeSessionConditions(captured, firstDay, null), captured);
  assert.deepEqual(finalizeSessionConditions(pending, firstDay, null).air, defaultAir);
  const nextDayTime = new Date(2026, 11, 16, 12).getTime();
  const mismatched = finalizeSessionConditions(pending, firstDay, {
    air: { ...reading, measuredAt: nextDayTime },
    location: { ...location, capturedAt: nextDayTime },
  });
  assert.deepEqual(mismatched.air, defaultAir);
  assert.equal(mismatched.location, undefined);
  const weatherUnavailable = finalizeSessionConditions(pending, firstDay, { location });
  assert.deepEqual(weatherUnavailable.air, defaultAir);
  assert.deepEqual(weatherUnavailable.location, location);
});

test('saving a session after its temperature was captured elsewhere keeps the captured reading', () => {
  const storage = memoryStorage();
  const pending = session('new', { air: pendingAir });
  writeSessionMemory(storage, finalizeSessionConditions(pending, firstDay, conditions));
  const { saved } = saveSessionMemory(storage, pending, 25, () => 'unused');
  assert.deepEqual(saved.air, reading);
  assert.deepEqual(readSessionMemory(storage, saved.id).air, reading);
  assert.deepEqual(readSessionMemory(storage, saved.id).location, location);
});

test('resetting a session replaces its saved temperature without modifying another session', () => {
  const storage = memoryStorage();
  const previous = session('active', { name: 'Concert', location });
  const other = session('other', { name: 'Rehearsal', location });
  writeSessionMemory(storage, previous);
  writeSessionMemory(storage, other);
  const blank = session('active', { air: pendingAir, createdDay: nextDay });
  const { saved } = saveSessionMemory(storage, blank, 20, () => 'unused', { keepSavedConditions: false });
  assert.equal(saved.air.source, 'pending');
  assert.equal(saved.location, undefined);
  assert.equal(saved.name, '');
  assert.deepEqual(readSessionMemory(storage, 'other'), other);
});

test('a stale tab keeps its recording conditions when the active session was reset elsewhere', () => {
  const storage = memoryStorage();
  const stale = session('active', { location });
  const newLocation = { ...location, latitude: 42, capturedAt: localTime + 1000 };
  const reset = { ...stale, createdAt: localTime + 1000, updatedAt: 20, air: defaultAir, location: newLocation };
  writeSessionMemory(storage, reset);
  const { saved, other } = saveSessionMemory(storage, stale, 25, () => 'copy');
  assert.equal(saved.id, 'copy');
  assert.deepEqual(saved.air, reading);
  assert.deepEqual(saved.location, location);
  assert.deepEqual(other.location, newLocation);
});

test('ignores other apps and damaged storage events', () => {
  assert.equal(sessionFromEvent('takeManagerSession:first', JSON.stringify(session('first'))), null);
  assert.equal(sessionFromEvent('delay-calculator:session:first', '{'), null);
  assert.equal(sessionFromEvent('delay-calculator:session:first', JSON.stringify(session('second'))), null);
});

test('opens valid sessions without deleting an incomplete record', () => {
  const key = 'delay-calculator:session:damaged';
  const damaged = session('damaged');
  delete damaged.points[0].measurements;
  const data = JSON.stringify(damaged);
  const storage = memoryStorage([[key, data]]);
  writeSessionMemory(storage, session('intact'));
  const result = loadSessionMemories(storage, 50);
  assert.equal(result.unreadable, 1);
  assert.equal(result.activeId, 'intact');
  assert.equal(storage.getItem(key), data);
});

test('limits new measurements across references but permits editing an existing record', () => {
  const current = session('full');
  const spot = (id, measurements = {}) => ({ id, category: 'array', name: '', type: 'Cello', notes: '', measurements });
  current.points.push(...Array.from({ length: 100 }, (_, index) =>
    spot(`spot-${index}`, { main: { method: 'direct', distance: 2 } })));
  const empty = spot('empty');
  assert.equal(measurementCount(current), 100);
  assert.equal(hasMeasurementSpace(current, current.points[1]), true);
  assert.equal(hasMeasurementSpace(current, empty), false);
  assert.throws(() => importSessionBackup(
    createSessionBackup({ ...current, points: [...current.points, spot('extra', { main: { method: 'direct' } })] }),
    'restored', 50,
  ), /100-measurement limit/);
  delete current.points[1].measurements.main;
  assert.equal(hasMeasurementSpace(current, empty), true);
});

test('backup restore retains precision and conditions as a distinct session', () => {
  const original = session('original', { location, venue: 'Concert Hall' });
  original.points.push({ id: 'spot', category: 'array', name: '', type: 'Cello', notes: '',
    measurements: { main: { method: 'direct', distance: 4.0012 } } });
  const imported = importSessionBackup(createSessionBackup(original), 'restored', 50);
  assert.equal(imported.id, 'restored');
  assert.deepEqual(imported.points, original.points);
  assert.deepEqual(imported.air, original.air);
  assert.deepEqual(imported.location, location);
  assert.equal(imported.venue, 'Concert Hall');
  assert.equal(imported.createdDay, firstDay);
});

test('restores shared stand heights for old backups and browser saves', () => {
  const original = session('old-heights');
  const spot = (id, referenceHeight, pointHeight) => ({
    id, category: 'spot', type: 'Cello', name: '', notes: '',
    measurements: { main: { method: 'heights', horizontal: 4, referenceHeight, pointHeight } },
  });
  original.points.push(spot('cello', 4, 1), spot('viola', 4, 2));
  const restore = () => importSessionBackup(createSessionBackup(original), 'new-heights', 50);
  assert.deepEqual(restore().points.map(({ standHeight }) => standHeight), [4, 1, 2]);

  const storage = memoryStorage();
  writeSessionMemory(storage, original);
  assert.deepEqual(readSessionMemory(storage, original.id).points.map(({ standHeight }) => standHeight), [4, 1, 2]);

  original.points[2].measurements.main.referenceHeight = 5;
  assert.equal(restore().points[0].standHeight, undefined);
  original.points[0].standHeight = null;
  assert.equal(restore().points[0].standHeight, null);
});

test('discards invalid timestamps and location without losing the session', () => {
  const original = session('bad-time', { createdAt: 1e100, updatedAt: 1e100, location: { ...location, capturedAt: 1e100 } });
  const storage = memoryStorage();
  writeSessionMemory(storage, original);
  const loaded = loadSessionMemories(storage, 50).sessions[0];
  assert.equal(loaded.createdAt, null);
  assert.equal(loaded.updatedAt, 50);
  assert.equal(loaded.location, undefined);
  assert.equal(localDay(1e100), null);
});

test('opens older sessions and backups with retired readings removed', () => {
  const original = session('old');
  const spot = { id: 'spot', category: 'spot', name: '', type: 'Cello', notes: 'Keep', standHeight: 1.25 };
  original.points.push(
    { ...spot, measurements: { main: { method: 'source', referencePath: 8, pointPath: 3 } } },
    { ...spot, id: 'other', measurements: { main: { method: 'direct', distance: 4.25, pointPath: 3 } } },
  );
  original.selectedId = spot.id;
  const currentStorage = memoryStorage([['delay-calculator:session:old', JSON.stringify(original)]]);
  const legacyStorage = memoryStorage([['delay-calculator-v1', JSON.stringify({ sessions: [original] })]]);
  const expected = [
    original.points[0],
    { ...spot, measurements: {} },
    { ...spot, id: 'other', measurements: { main: { method: 'direct', distance: 4.25 } } },
  ];
  for (const storage of [currentStorage, legacyStorage]) {
    const loaded = loadSessionMemories(storage, 50);
    assert.equal(loaded.unreadable, 0);
    assert.equal(loaded.sessions[0].selectedId, spot.id);
    assert.deepEqual(loaded.sessions[0].points, expected);
  }
  assert.deepEqual(importSessionBackup(createSessionBackup(original), 'restored', 50).points, expected);
});

test('an untitled or uncommitted name stays a draft while renaming a named save creates a copy', () => {
  const draft = session('draft', { name: '', committed: false });
  assert.equal(isNamedSession(draft), false);
  assert.equal(isNamedSession({ ...draft, name: 'Concert' }), false);
  assert.equal(isNamedSession({ ...draft, committed: true }), false);
  const typed = renameSession(draft, 'Concert', () => 'unused');
  assert.equal(typed.id, draft.id);
  const original = { ...typed, committed: true };
  assert.equal(isNamedSession(original), true);
  assert.equal(isNamedSession({ ...original, committed: undefined }), true);
  const copy = renameSession(original, 'Rehearsal', () => 'copy');
  assert.equal(copy.id, 'copy');
  assert.equal(copy.committed, false);
  assert.equal(copy.updatedAt, 0);
  assert.equal(copy.createdDay, original.createdDay);
  copy.points[0].type = 'ORTF';
  assert.equal(original.points[0].type, 'Decca Tree');
});

test('concurrent saves use the same lock and retain both sets of edits', async () => {
  const store = memoryStorage();
  const original = session('shared');
  writeSessionMemory(store, original);
  let tail = Promise.resolve();
  const locks = { request(name, task) {
    assert.equal(name, 'recording-delay-calculator:sessions');
    tail = tail.then(task);
    return tail;
  } };
  const first = withSessionLock(locks, () => saveSessionMemory(store, { ...original, notes: 'A' }, 20, () => 'copy-a'));
  const second = withSessionLock(locks, () => saveSessionMemory(store, { ...original, notes: 'B' }, 20, () => 'copy-b'));
  await Promise.all([first, second]);
  assert.equal(readSessionMemory(store, 'shared').notes, 'A');
  assert.equal(readSessionMemory(store, 'copy-b').notes, 'B');
});
