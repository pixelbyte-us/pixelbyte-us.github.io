import test from 'node:test';
import assert from 'node:assert/strict';
import {
  creationAir, createSessionBackup, defaultAir, finalizeSessionAir, hasMeasurementSpace,
  importSessionBackup, loadSessionMemories, localDay, measurementCount,
  readSessionMemory, rememberActiveSession, saveSessionMemory, saveWorkspace,
  sessionFromEvent, withSessionLock, writeSessionMemory,
} from '../session-memory.js';

const firstDay = '2026-12-15';
const nextDay = '2026-12-16';
const localTime = new Date(2026, 11, 15, 12).getTime();
const reading = { celsius: 24, source: 'location', measuredAt: localTime };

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

test('pins the temperature to the creation day including a late same-day lookup', () => {
  assert.equal(localDay(localTime), firstDay);
  assert.equal(creationAir(firstDay, { day: nextDay, settled: true, air: reading }).source, 'pending');
  assert.deepEqual(creationAir(firstDay, { day: firstDay, settled: true, air: reading }), reading);
  const pending = session('new', { air: creationAir(firstDay) });
  assert.strictEqual(finalizeSessionAir(pending, nextDay, reading), pending);
  const captured = finalizeSessionAir(pending, firstDay, reading);
  assert.deepEqual(captured.air, reading);
  assert.strictEqual(finalizeSessionAir(captured, firstDay, { ...reading, celsius: 32 }), captured);
  assert.deepEqual(finalizeSessionAir(pending, firstDay, null).air, defaultAir);
  assert.deepEqual(finalizeSessionAir(pending, firstDay, {
    ...reading, measuredAt: new Date(2026, 11, 16, 12).getTime(),
  }).air, defaultAir);
});

test('saving a session after its temperature was captured elsewhere keeps the captured reading', () => {
  const storage = memoryStorage();
  const pending = session('new', { air: creationAir(firstDay) });
  writeSessionMemory(storage, finalizeSessionAir(pending, firstDay, reading));
  const { saved } = saveSessionMemory(storage, pending, 25, () => 'unused');
  assert.deepEqual(saved.air, reading);
  assert.deepEqual(readSessionMemory(storage, saved.id).air, reading);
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
  const original = session('original');
  original.points.push({ id: 'spot', category: 'array', name: '', type: 'Cello', notes: '',
    measurements: { main: { method: 'source', referencePath: 4.0012, pointPath: 1.002 } } });
  const imported = importSessionBackup(createSessionBackup(original), 'restored', 50);
  assert.equal(imported.id, 'restored');
  assert.deepEqual(imported.points, original.points);
  assert.deepEqual(imported.air, original.air);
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
