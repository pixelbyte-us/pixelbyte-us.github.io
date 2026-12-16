/* Pure policies for merging and retaining local saved-session records. */
export function mergeSessionMemories(...collections) {
  const newestById = new Map();
  for (const memory of collections.flat()) {
    if (!memory || typeof memory.id !== "string") continue;
    const previous = newestById.get(memory.id);
    if (!previous || Number(memory.updatedAt) >= Number(previous.updatedAt)) {
      newestById.set(memory.id, memory);
    }
  }
  return [...newestById.values()];
}

export function filterRestorableSessionMemories(sessions, now) {
  if (!Array.isArray(sessions)) return [];
  return sessions.filter((memory) =>
    memory && typeof memory.id === "string" &&
    Number.isFinite(memory.expiresAt) && memory.expiresAt > now &&
    [1, 2].includes(memory.snapshot?.version)
  );
}

const COLLECTION_KEY = "takeManagerSavedSessions";
const SESSION_PREFIX = "takeManagerSession:";
const ACTIVE_KEY = "takeManagerActiveSession";

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

export function readSessionMemory(storage, id) {
  return readJson(storage, SESSION_PREFIX + id);
}

export function writeSessionMemory(storage, memory) {
  storage.setItem(SESSION_PREFIX + memory.id, JSON.stringify(memory));
}

export function rememberActiveSession(storage, id) {
  try {
    if (storage.getItem(ACTIVE_KEY) !== id) storage.setItem(ACTIVE_KEY, id);
  } catch {
    // The latest saved record is the fallback when the pointer cannot be stored.
  }
}

export function loadSessionMemories(storage, now) {
  const legacy = readJson(storage, COLLECTION_KEY);
  const legacySessions = filterRestorableSessionMemories(legacy?.sessions, now);
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  const current = [];
  for (const key of keys) {
    if (!key?.startsWith(SESSION_PREFIX)) continue;
    const memory = readJson(storage, key);
    if (Number.isFinite(memory?.expiresAt) && memory.expiresAt <= now) {
      try { storage.removeItem(key); } catch { /* Expired records remain hidden. */ }
    } else if (memory?.id === key.slice(SESSION_PREFIX.length)) {
      current.push(memory);
    }
  }
  const sessions = mergeSessionMemories(legacySessions, filterRestorableSessionMemories(current, now));
  const activeSessionId = storage.getItem(ACTIVE_KEY) || legacy?.activeSessionId;
  if (Array.isArray(legacy?.sessions)) {
    const created = [];
    try {
      const currentById = new Map(current.map((memory) => [memory.id, memory]));
      for (const memory of sessions) {
        const saved = currentById.get(memory.id);
        if (!saved || Number(saved.updatedAt) < Number(memory.updatedAt)) {
          writeSessionMemory(storage, memory);
          if (!saved) created.push(memory);
        }
      }
      if (activeSessionId) rememberActiveSession(storage, activeSessionId);
      storage.removeItem(COLLECTION_KEY);
    } catch {
      // Keep the source on quota failure, and release space used by new copies.
      for (const memory of created) {
        try {
          const saved = readSessionMemory(storage, memory.id);
          if (saved?.updatedAt === memory.updatedAt) storage.removeItem(SESSION_PREFIX + memory.id);
        } catch { /* The original collection is still available. */ }
      }
    }
  }
  return { sessions, activeSessionId };
}

export function readSessionMemoryEvent(key, value, now) {
  if (!key?.startsWith(SESSION_PREFIX) || !value) return null;
  const memory = JSON.parse(value);
  if (memory?.id !== key.slice(SESSION_PREFIX.length)) return null;
  return filterRestorableSessionMemories([memory], now)[0] ?? null;
}
