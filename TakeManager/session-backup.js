/*
 * Portable full-session backups.
 * Kept separate from marker exporters so a backup can never change marker files.
 */
export const SESSION_BACKUP_FORMAT = "db-labs-take-tracker-session";
export const SESSION_BACKUP_VERSION = 1;

const ALLOWED_MARKER_TYPES = new Set([
  "Take", "False take", "Noise", "New piece", "Movement", "Intermission"
]);

export function makeSessionBackup(sessionName, snapshot, exportedAt = new Date().toISOString()) {
  if (!snapshot || ![1, 2].includes(snapshot.version)) {
    throw new TypeError("The active session could not be backed up.");
  }
  return {
    format: SESSION_BACKUP_FORMAT,
    version: SESSION_BACKUP_VERSION,
    exportedAt,
    sessionName: String(sessionName ?? "").slice(0, 80),
    snapshot
  };
}

export function parseSessionBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new TypeError("This file is not valid session backup JSON.");
  }
  if (!backup || backup.format !== SESSION_BACKUP_FORMAT || backup.version !== SESSION_BACKUP_VERSION) {
    throw new TypeError("This is not a supported dB Labs Take Tracker session backup.");
  }
  const snapshot = backup.snapshot;
  if (!snapshot || ![1, 2].includes(snapshot.version) || !snapshot.markerLogs ||
      !Array.isArray(snapshot.markerLogs.recording) || !Array.isArray(snapshot.markerLogs.concert)) {
    throw new TypeError("The backup is missing valid marker histories.");
  }
  for (const markers of Object.values(snapshot.markerLogs)) {
    if (!Array.isArray(markers) || markers.some((marker) =>
      !marker || !Number.isFinite(marker.id) || !ALLOWED_MARKER_TYPES.has(marker.type) ||
      (marker.elapsedMs !== undefined && !Number.isFinite(marker.elapsedMs)))) {
      throw new TypeError("The backup contains invalid marker data.");
    }
  }
  return {
    sessionName: typeof backup.sessionName === "string" ? backup.sessionName.slice(0, 80) : "",
    snapshot
  };
}

export function sessionBackupFilename(sessionName, date = new Date()) {
  const safeName = String(sessionName ?? "").trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return `${safeName ? `${safeName}-` : ""}${day}-session-backup.json`;
}
