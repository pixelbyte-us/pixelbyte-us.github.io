// Session records and calculator preferences are independent browser saves.
import { methods } from './catalog.js';

const LEGACY_KEY = 'delay-calculator-v1';
const SESSION_PREFIX = 'delay-calculator:session:';
const ACTIVE_KEY = 'delay-calculator:active-session';
const WORKSPACE_KEY = 'delay-calculator:workspace';
export const defaultAir = Object.freeze({ celsius: 20, source: 'default' });
export const MAX_MEASUREMENTS = 100;
const SESSION_VERSION = 1;

export function measurementCount(session) {
  return session.points.reduce((total, point) => total + Object.keys(point.measurements).length, 0);
}

export function hasMeasurementSpace(session, point) {
  return Object.hasOwn(point.measurements, session.referenceId) || measurementCount(session) < MAX_MEASUREMENTS;
}

let lockDatabase;

export function withSessionLock(locks, task, databaseApi = globalThis.indexedDB) {
  if (locks?.request) return locks.request('recording-delay-calculator:sessions', task);
  if (!databaseApi) return Promise.reject(new Error('Safe browser storage is unavailable.'));
  lockDatabase ??= new Promise((resolve, reject) => {
    const request = databaseApi.open('recording-delay-lock', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('sessions');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  // An exclusive readwrite transaction serializes synchronous localStorage
  // updates on browsers without Web Locks.
  return lockDatabase.then((database) => new Promise((resolve, reject) => {
    const tx = database.transaction('sessions', 'readwrite');
    let result;
    const request = tx.objectStore('sessions').get('lock');
    request.onsuccess = () => {
      try { result = task(); } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  }));
}

function parseJson(value) {
  try { return JSON.parse(value); } catch { return null; }
}

function isSession(session) {
  if (
    !validId(session?.id) ||
    (session.version != null && session.version !== SESSION_VERSION) ||
    !['name', 'venue', 'notes'].every((field) => typeof session[field] === 'string') ||
    !Array.isArray(session.points) || !session.points.every(isPoint)
  ) return false;
  const mains = new Set(session.points.filter((point) => point.category === 'main').map((point) => point.id));
  const ids = new Set(session.points.map((point) => point.id));
  return mains.has(session.referenceId) && ids.has(session.selectedId) &&
    ids.size === session.points.length && session.points.every((point) => (
      Object.entries(point.measurements).every(([id, reading]) =>
        mains.has(id) && id !== point.id && reading && Object.hasOwn(methods, reading.method))
    ));
}

function validId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id) && !Object.hasOwn(Object.prototype, id);
}

function isPoint(point) {
  return validId(point?.id) && ['type', 'name', 'notes'].every((field) => typeof point[field] === 'string') &&
    ['main', 'array', 'spot', 'choir'].includes(point.category) &&
    point.measurements && typeof point.measurements === 'object' && !Array.isArray(point.measurements);
}

function normalizeSession(session, now) {
  return {
    ...session,
    version: SESSION_VERSION,
    createdAt: Number.isFinite(session.createdAt) && Math.abs(session.createdAt) <= 8.64e15 ? session.createdAt : null,
    createdDay: /^\d{4}-\d{2}-\d{2}$/.test(session.createdDay) ? session.createdDay : null,
    updatedAt: Number.isFinite(session.updatedAt) ? session.updatedAt : now,
    air: hasSavedAir(session.air) ? session.air : defaultAir,
  };
}

function hasSavedAir(air) {
  return Number.isFinite(air?.celsius) && air.celsius > -273.15;
}

export function localDay(at) {
  const date = new Date(at);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function creationAir(day, weather) {
  if (weather?.day === day && weather.settled) return weather.air ?? defaultAir;
  return { ...defaultAir, source: 'pending' };
}

export function finalizeSessionAir(session, day, reading) {
  if (session.createdDay !== day || session.air?.source !== 'pending') return session;
  const measuredThatDay = hasSavedAir(reading) && localDay(reading.measuredAt) === day;
  return { ...session, air: measuredThatDay ? reading : defaultAir };
}

export function sessionFromEvent(key, value) {
  if (!key?.startsWith(SESSION_PREFIX)) return null;
  const session = parseJson(value);
  return isSession(session) && key === SESSION_PREFIX + session.id ? session : null;
}

export function readSessionMemory(storage, id) {
  const key = SESSION_PREFIX + id;
  return sessionFromEvent(key, storage.getItem(key));
}

export function writeSessionMemory(storage, session) {
  storage.setItem(SESSION_PREFIX + session.id, JSON.stringify({ ...session, version: SESSION_VERSION }));
}

export function rememberActiveSession(storage, id) {
  if (storage.getItem(ACTIVE_KEY) !== id) storage.setItem(ACTIVE_KEY, id);
}

export function saveWorkspace(storage, workspace) {
  storage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
}

export function saveSessionMemory(storage, session, now, copyId) {
  const remote = readSessionMemory(storage, session.id);
  const concurrent = remote && remote.updatedAt > (session.updatedAt ?? 0);
  // An asynchronous weather save can finalize the same revision in another tab.
  const air = remote && hasSavedAir(remote.air) && remote.air.source !== 'pending' ? remote.air : session.air;
  const saved = {
    ...session, air, version: SESSION_VERSION,
    id: concurrent ? copyId() : session.id,
    updatedAt: Math.max(now, (session.updatedAt ?? 0) + 1),
  };
  writeSessionMemory(storage, saved);
  return { saved, other: concurrent ? remote : null };
}

export function loadSessionMemories(storage, now) {
  let unreadable = 0;
  const records = new Map();
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) {
    if (!key?.startsWith(SESSION_PREFIX)) continue;
    const item = sessionFromEvent(key, storage.getItem(key));
    if (item) records.set(item.id, normalizeSession(item, now));
    else unreadable++;
  }
  const legacy = parseJson(storage.getItem(LEGACY_KEY));
  const activeId = storage.getItem(ACTIVE_KEY) || legacy?.sessionId;
  const workspace = parseJson(storage.getItem(WORKSPACE_KEY)) ?? legacy;
  if (Array.isArray(legacy?.sessions)) {
    const newRecords = legacy.sessions.filter(isSession)
      .filter((item) => !records.has(item.id))
      .map((item) => normalizeSession(item, now));
    const invalid = legacy.sessions.filter((item) => !isSession(item));
    unreadable += invalid.length;
    const written = [];
    try {
      for (const item of newRecords) {
        writeSessionMemory(storage, item);
        written.push(item);
      }
      if (workspace) saveWorkspace(storage, { mode: workspace.mode, units: workspace.units, basic: workspace.basic });
      if (activeId) rememberActiveSession(storage, activeId);
      if (!invalid.length) storage.removeItem(LEGACY_KEY);
    } catch {
      // Leave the old collection intact so a quota failure cannot erase a session.
      for (const item of written) {
        try {
          if (JSON.stringify(readSessionMemory(storage, item.id)) === JSON.stringify(item)) {
            storage.removeItem(SESSION_PREFIX + item.id);
          }
        } catch { /* Keep using the in-memory copy. */ }
      }
    }
    for (const item of newRecords) records.set(item.id, item);
  }
  const sessions = [...records.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    workspace,
    sessions,
    unreadable,
    activeId: records.has(activeId) ? activeId : sessions[0]?.id,
  };
}

export function createSessionBackup(session) {
  return JSON.stringify({ format: 'recording-delay-session', version: 1, session }, null, 2);
}

export function importSessionBackup(text, id, now) {
  const backup = parseJson(text);
  if (backup?.format !== 'recording-delay-session' || backup.version !== 1 || !isSession(backup.session)) {
    throw new Error('This file is not a supported session backup.');
  }
  if (measurementCount(backup.session) > MAX_MEASUREMENTS) {
    throw new Error(`This backup exceeds the ${MAX_MEASUREMENTS}-measurement limit.`);
  }
  const item = normalizeSession({ ...backup.session, id, updatedAt: 0 }, now);
  return item.air.source === 'pending' ? { ...item, air: defaultAir } : item;
}
