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
