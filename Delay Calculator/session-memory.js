// Session records and calculator preferences are independent browser saves.
import { methods } from './catalog.js';

const LEGACY_KEY = 'delay-calculator-v1';
const SESSION_PREFIX = 'delay-calculator:session:';
const ACTIVE_KEY = 'delay-calculator:active-session';
const WORKSPACE_KEY = 'delay-calculator:workspace';
export const defaultAir = Object.freeze({ celsius: 20, source: 'default' });
export const pendingAir = Object.freeze({ ...defaultAir, source: 'pending' });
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

function restoreSession(session) {
  if (
    !validId(session?.id) ||
    (session.version != null && session.version !== SESSION_VERSION) ||
    !['name', 'venue', 'notes'].every((field) => typeof session[field] === 'string') ||
    !Array.isArray(session.points) || !session.points.every(isPoint)
  ) return null;
  // Drop retired readings while preserving their points, stand heights, and notes.
  const points = session.points.map((point) => {
    const measurements = Object.fromEntries(
      Object.entries(point.measurements).filter(([, reading]) => reading?.method !== 'source'),
    );
    for (const reading of Object.values(measurements)) {
      if (reading && Object.hasOwn(methods, reading.method)) {
        delete reading.referencePath;
        delete reading.pointPath;
      }
    }
    return { ...point, measurements };
  });
  const mains = new Set(session.points.filter((point) => point.category === 'main').map((point) => point.id));
  const ids = new Set(session.points.map((point) => point.id));
  const valid = mains.has(session.referenceId) && ids.has(session.selectedId) &&
    ids.size === points.length && points.every((point) => (
      Object.entries(point.measurements).every(([id, reading]) =>
        mains.has(id) && id !== point.id && reading && Object.hasOwn(methods, reading.method))
    ));
  if (!valid) return null;
  restoreStandHeights(points);
  const restored = { ...session, points };
  if (!isLocation(restored.location)) delete restored.location;
  if (restored.createdAt != null && !validTimestamp(restored.createdAt)) restored.createdAt = null;
  if (restored.updatedAt != null && !validTimestamp(restored.updatedAt)) delete restored.updatedAt;
  return restored;
}

function restoreStandHeights(points) {
  const savedHeights = new Map(points.map(({ id }) => [id, new Set()]));
  const validHeight = (height) => Number.isFinite(height) && height >= 0;
  for (const point of points) {
    for (const [referenceId, reading] of Object.entries(point.measurements)) {
      if (!['heights', 'standAngles'].includes(reading.method)) continue;
      if (validHeight(reading.referenceHeight)) savedHeights.get(referenceId).add(reading.referenceHeight);
      if (validHeight(reading.pointHeight)) savedHeights.get(point.id).add(reading.pointHeight);
    }
  }
  for (const point of points) {
    const heights = savedHeights.get(point.id);
    // Keep explicit edits, including cleared heights. Infer only an agreed legacy height.
    if (!Object.hasOwn(point, 'standHeight') && heights.size === 1) [point.standHeight] = heights;
  }
}

function validId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id) && !Object.hasOwn(Object.prototype, id);
}

function isPoint(point) {
  return validId(point?.id) && ['type', 'name', 'notes'].every((field) => typeof point[field] === 'string') &&
    ['main', 'secondary', 'array', 'spot', 'choir'].includes(point.category) &&
    point.measurements && typeof point.measurements === 'object' && !Array.isArray(point.measurements);
}

export function isNamedSession(session) {
  return Boolean(session.name.trim()) && session.committed !== false;
}

export function renameSession(session, name, copyId) {
  if (isNamedSession(session) && name.trim() !== session.name.trim()) {
    return { ...structuredClone(session), id: copyId(), name, committed: false, updatedAt: 0 };
  }
  return { ...session, name };
}

function normalizeSession(session, now) {
  return {
    ...session,
    version: SESSION_VERSION,
    createdAt: validTimestamp(session.createdAt) ? session.createdAt : null,
    createdDay: /^\d{4}-\d{2}-\d{2}$/.test(session.createdDay) ? session.createdDay : null,
    updatedAt: validTimestamp(session.updatedAt) ? session.updatedAt : now,
    air: hasSavedAir(session.air) ? session.air : defaultAir,
  };
}

function validTimestamp(time) {
  return Number.isFinite(time) && Math.abs(time) <= 8.64e15;
}

function hasSavedAir(air) {
  return Number.isFinite(air?.celsius) && air.celsius > -273.15;
}

function isLocation(location) {
  return Number.isFinite(location?.latitude) && Math.abs(location.latitude) <= 90
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180
    && validTimestamp(location.capturedAt);
}

export function localDay(at) {
  if (!validTimestamp(at)) return null;
  const date = new Date(at);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function finalizeSessionConditions(session, day, conditions) {
  if (session.createdDay !== day || session.air?.source !== 'pending') return session;
  const { air, location } = conditions ?? {};
  const measuredThatDay = day && hasSavedAir(air) && localDay(air.measuredAt) === day;
  const locatedThatDay = day && isLocation(location) && localDay(location.capturedAt) === day;
  return {
    ...session,
    air: measuredThatDay ? air : defaultAir,
    location: locatedThatDay ? location : undefined,
  };
}

export function sameRecording(first, second) {
  // Reset keeps the storage ID but starts a new recording with its own conditions.
  return (first.createdAt ?? null) === (second.createdAt ?? null)
    && (first.createdDay ?? null) === (second.createdDay ?? null);
}

export function sessionFromEvent(key, value) {
  if (!key?.startsWith(SESSION_PREFIX)) return null;
  const session = restoreSession(parseJson(value));
  return session && key === SESSION_PREFIX + session.id ? session : null;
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

export function saveSessionMemory(storage, session, now, copyId, { keepSavedConditions = true } = {}) {
  const remote = readSessionMemory(storage, session.id);
  const concurrent = remote && remote.updatedAt > (session.updatedAt ?? 0);
  // An asynchronous weather save can finalize the same revision in another tab.
  const conditions = keepSavedConditions && remote && sameRecording(session, remote)
    && hasSavedAir(remote.air) && remote.air.source !== 'pending'
    ? remote : session;
  const saved = {
    ...session, air: conditions.air, location: conditions.location, version: SESSION_VERSION,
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
    const restored = legacy.sessions.map(restoreSession).filter(Boolean);
    const newRecords = restored
      .filter((item) => !records.has(item.id))
      .map((item) => normalizeSession(item, now));
    const invalidCount = legacy.sessions.length - restored.length;
    unreadable += invalidCount;
    const written = [];
    try {
      for (const item of newRecords) {
        writeSessionMemory(storage, item);
        written.push(item);
      }
      if (workspace) saveWorkspace(storage, { mode: workspace.mode, units: workspace.units, basic: workspace.basic });
      if (activeId) rememberActiveSession(storage, activeId);
      if (!invalidCount) storage.removeItem(LEGACY_KEY);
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
  const session = restoreSession(backup?.session);
  if (backup?.format !== 'recording-delay-session' || backup.version !== 1 || !session) {
    throw new Error('This file is not a supported session backup.');
  }
  if (measurementCount(session) > MAX_MEASUREMENTS) {
    throw new Error(`This backup exceeds the ${MAX_MEASUREMENTS}-measurement limit.`);
  }
  const item = normalizeSession({ ...session, id, updatedAt: 0 }, now);
  return item.air.source === 'pending' ? { ...item, air: defaultAir } : item;
}
