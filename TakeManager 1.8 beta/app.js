import { makeSessionBackup, parseSessionBackup, sessionBackupFilename } from "./session-backup.js?v=48";
import {
  FRAME_RATES,
  caretAfterTimecodeDigits,
  convertFrameIndex,
  countTimecodeDigits,
  formatElapsedTimecode,
  formatManualTimecodeWhileTyping,
  frameIndexToTimecode,
  normalizeManualTimecode,
  parseManualTimecode,
  rateById,
  rateFromCode,
  timecodeToFrameIndex
} from "./timecode.js?v=48";

/*
 * Take Tracker interactions
 * ------------------------
 * elapsedBeforeRun stores the time accumulated before the current recording.
 * runStartedAt stores the performance clock value for the current run.
 * In local mode these values pause/resume the performance clock. In DAW mode,
 * MTC is authoritative and MMC controls the transport state.
 */

// Keep this metadata aligned with the Developer version strip and dated notes.
const APP_VERSION = "Beta 1.8";
const APP_VERSION_DATE = "2026-12-11";
const APP_CHANGE_NOTE = "fix: harden session recovery and DAW reconnect";
const REPORT_SCHEMA = "db-labs-take-tracker-reliability";
const REPORT_SCHEMA_VERSION = 1;

const timecode = document.querySelector("#timecode");
const clockRecoveryStatus = document.querySelector("#clock-recovery-status");
const screenWakeIndicator = document.querySelector("#screen-wake-indicator");
const screenWakeLabel = document.querySelector("#screen-wake-label");
const screenWakeControl = document.querySelector(".screen-wake-control");
const screenWakeTooltip = document.querySelector("#screen-wake-tooltip");
const timecodeRate = document.querySelector("#timecode-rate");
const timerCard = document.querySelector("#timer-card");
const historyPanel = document.querySelector("#history-panel");
const markerList = document.querySelector("#marker-list");
const sessionStartEditor = document.querySelector("#session-start-time-editor");
const sessionStartTimecodeInput = document.querySelector("#session-start-timecode");
const sessionStartTimecodeHint = document.querySelector("#session-start-time-hint");
const sessionStartTimecodeError = document.querySelector("#session-start-time-error");
const sessionStartApplyButton = document.querySelector("#session-start-apply");
const sessionStartClearButton = document.querySelector("#session-start-clear");
const emptyState = document.querySelector("#empty-state");
const markerLogs = { recording: [], concert: [] };
const concertSkipEvents = [];
const manualTimecodeSegments = new Map();
const SESSION_BACKUP_KEY = "takeManagerSessionBackup";
const SESSION_COLLECTION_KEY = "takeManagerSavedSessions";
const SESSION_BACKUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const statusText = document.querySelector("#status-text");
const liveLabel = document.querySelector("#live-label");
const historyState = document.querySelector("#history-state");
const recordButton = document.querySelector("#record-button");
const stopButton = document.querySelector("#stop-button");
const stopCountdown = document.querySelector("#stop-countdown");
const toast = document.querySelector("#toast");
const takeNumberDisplay = document.querySelector("#take-number");
const takeSuffixDisplay = document.querySelector("#take-suffix");
const logToggle = document.querySelector("#log-toggle");
const logToggleLabel = document.querySelector("#log-toggle-label");
const modeToggleButton = document.querySelector("#mode-toggle-button");
const themeToggleButton = document.querySelector("#theme-toggle");
const sessionModeLabel = document.querySelector("#session-mode-label");
const sessionTitle = document.querySelector("#session-title");
const sessionNameInput = document.querySelector("#session-name");
const savedSessionsList = document.querySelector("#saved-sessions-list");
const newSessionButton = document.querySelector("#new-session-button");
const takeCounter = document.querySelector("#take-counter");
const counterLabel = document.querySelector("#counter-label");
const markerReferenceHeading = document.querySelector("#marker-reference-heading");
const midiMapButton = document.querySelector("#midi-map-button");
const midiMapPanel = document.querySelector("#midi-map-panel");
const toolsMenuButton = document.querySelector("#tools-menu-button");
const toolsMenu = document.querySelector("#tools-menu");
const sessionBackupOpenButton = document.querySelector("#session-backup-open");
const sessionBackupPanel = document.querySelector("#session-backup-panel");
const sessionBackupCloseButton = document.querySelector("#session-backup-close");
const sessionBackupExportButton = document.querySelector("#session-backup-export");
const sessionBackupImportButton = document.querySelector("#session-backup-import");
const sessionBackupFileInput = document.querySelector("#session-backup-file");
const sessionBackupStatus = document.querySelector("#session-backup-status");
const freeRunFrameRateSelect = document.querySelector("#free-run-frame-rate");
const noiseDelayModeSelect = document.querySelector("#noise-delay-mode");
const noiseDelayCustomControl = document.querySelector("#noise-delay-custom-control");
const noiseDelaySecondsInput = document.querySelector("#noise-delay-seconds");
const mainFreeRunFrameRateSelect = document.querySelector("#main-free-run-frame-rate");
const mainFreeRunRateControl = document.querySelector("#main-free-run-rate-control");
const freeRunRateControl = document.querySelector("#free-run-rate-control");
const freeRunRateHint = document.querySelector("#free-run-rate-hint");
const retimeSessionButton = document.querySelector("#retime-session-button");
const midiSupportNote = document.querySelector("#midi-support-note");
const keyboardControllerButton = document.querySelector("#keyboard-controller-button");
const keyboardControllerPanel = document.querySelector("#keyboard-controller-panel");
const keyboardControllerStatus = document.querySelector("#keyboard-controller-status");
const keyboardControllerStatusText = document.querySelector("#keyboard-controller-status-text");
const retimeDialog = document.querySelector("#retime-dialog");
const retimeCloseButton = document.querySelector("#retime-close");
const retimeFrameRateSelect = document.querySelector("#retime-frame-rate");
const retimeCurrentSummary = document.querySelector("#retime-current-summary");
const retimeMarkerCount = document.querySelector("#retime-marker-count");
const retimePreviewText = document.querySelector("#retime-preview-text");
const retimeDawNote = document.querySelector("#retime-daw-note");
const retimeApplyButton = document.querySelector("#retime-apply");
const retimeUndoButton = document.querySelector("#retime-undo");
const retimeCancelButton = document.querySelector("#retime-cancel");
const dawSyncButton = document.querySelector("#daw-sync-button");
const dawSyncPanel = document.querySelector("#daw-sync-panel");
const dawMidiInputSelect = document.querySelector("#daw-midi-input");
const dawSourceSelect = document.querySelector("#daw-source");
const sequoiaSetupNotes = document.querySelector("#sequoia-setup-notes");
const protoolsWindowsSetupNotes = document.querySelector("#protools-windows-setup-notes");
const protoolsMacSetupNotes = document.querySelector("#protools-mac-setup-notes");
const reaperWindowsSetupNotes = document.querySelector("#reaper-windows-setup-notes");
const reaperMacSetupNotes = document.querySelector("#reaper-mac-setup-notes");
const dawSyncStatus = document.querySelector("#daw-sync-status");
const dawTransportState = document.querySelector("#daw-transport-state");
const dawFrameRate = document.querySelector("#daw-frame-rate");
const dawFrameRateOverride = document.querySelector("#daw-frame-rate-override");
const dawFrameOffset = document.querySelector("#daw-frame-offset");
const syncConnectionIndicator = document.querySelector("#sync-connection-indicator");
const syncConnectionLabel = document.querySelector("#sync-connection-label");
const sysexStatusIndicator = document.querySelector("#sysex-status-indicator");
const sysexStatusLabel = document.querySelector("#sysex-status-label");
const midiInputSelect = document.querySelector("#midi-input");
const midiStatus = document.querySelector("#midi-status");
const midiPresetFileInput = document.querySelector("#midi-preset-file");
const CONTROLLER_PROFILES_STORAGE_KEY = "takeTrackerControllerProfiles";
const CONTROLLER_PROFILE_FORMAT = "take-tracker-controller-profile";
const sharePanel = document.querySelector("#share-panel");
const shareToggleButton = document.querySelector("#share-toggle-button");
const shareModeNote = document.querySelector("#share-mode-note");
const sequoiaSampleRateSelect = document.querySelector("#sequoia-sample-rate");
const sequoiaBitDepthSelect = document.querySelector("#sequoia-bit-depth");
const sequoiaSizeEstimate = document.querySelector("#sequoia-size-estimate");
const welcomeDialog = document.querySelector("#welcome-dialog");
const welcomeDontShowCheckbox = document.querySelector("#welcome-dont-show-again");
const betaPanel = document.querySelector("#beta-panel");
const betaPanelCloseButton = document.querySelector("#beta-panel-close");
const betaPanelFooterCloseButton = document.querySelector("#beta-panel-close-footer");
const developerLogoTrigger = document.querySelector("#developer-logo-trigger");
const diagnosticsLog = document.querySelector("#diagnostics-log");
const diagnosticsLogCount = document.querySelector("#diagnostics-log-count");
const diagnosticEvents = [];
const runtimeIssues = [];
const RUNTIME_ISSUE_LIMIT = 50;
let diagnosticEventTotalCount = 0;
const diagnosticLastLogged = new Map();
const betaChordKeys = new Set();

let isRecording = false;
let hasStarted = false;
let elapsedBeforeRun = 0;
let runStartedAt = 0;
let nextTakeNumber = 1;
let falseTakeCount = 0;
let sessionMode = "concert";
let concertPieceNumber = 0;
let concertMovementNumber = 0;
let nextMarkerId = 1;
let retimeUndo = null;
let sessionMemories = [];
let activeMemoryId = "";
let activeMemoryBaseUpdatedAt = 0;
let activeSessionIsCommitted = false;
let forkedFromSessionId = null;
let toastTimeout;
let betaChordHoldTimer = null;
let betaChordActive = false;
let developerLogoHoldFrame = 0;
let developerLogoHoldStartedAt = 0;
let developerLogoHoldSource = null;
let midiAccess = null;
let midiAccessAttempted = false;
let midiAccessDenied = false;
let learningKeyboardAction = null;
const keyboardStopCodes = new Set();
const DEFAULT_KEYBOARD_MAPPINGS = Object.freeze({
  record: { code: "KeyR", label: "R" },
  stop: { code: "KeyS", label: "S" },
  take: { code: "KeyT", label: "T" },
  falseTake: { code: "KeyF", label: "F" },
  piece: { code: "KeyP", label: "P" },
  movement: { code: "KeyM", label: "M" },
  intermission: { code: "KeyI", label: "I" },
  noise: { code: "KeyN", label: "N" }
});
let keyboardMappings = { ...DEFAULT_KEYBOARD_MAPPINGS };
try {
  const savedKeyboardMappings = JSON.parse(localStorage.getItem("takeTrackerKeyboardMappings") || "{}");
  if (savedKeyboardMappings && typeof savedKeyboardMappings === "object" && !Array.isArray(savedKeyboardMappings)) {
    for (const [action, mapping] of Object.entries(savedKeyboardMappings)) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_KEYBOARD_MAPPINGS, action) && typeof mapping?.code === "string") {
        keyboardMappings[action] = mapping;
      }
    }
  }
} catch {
  // Built-in shortcuts remain available when browser storage is blocked.
}
let activeMidiInput = null;
let activeDawInput = null;
const midiBoundInputs = new Set();
let learningMidiAction = null;
const mtcNibbles = new Array(8).fill(null);
let mtcReceivedMask = 0;
let lastMtcPiece = null;
let detectedMtcRate = null;
let latestDawPosition = null;
let latestDawPositionAt = 0;
let lastDawSignalAt = 0;
let dawTransportPlaying = false;
let dawTransportSource = "unknown";
let lastRawDawFrame = null;
let dawDayOffset = 0;
let dawPlaybackDirection = 1;
let dawMarkerOffsetFrames = 0;
let hasReceivedMmcTransport = false;
let dawNeedsRelock = false;
let dawMidiAccessAttempted = false;
let dawInputDisconnected = false;
let hasLoggedFirstTimecode = false;
let localSessionFrameRate = null;
let sessionStartFrame = null;
let sessionStartTimecode = "";
let screenWakeLock = null;
let screenWakeLockRequest = null;
let screenWakeLockState = "idle";
let screenWakeHelpPinned = false;
let screenWakeHelpHovered = false;
let screenWakeHelpFocused = false;
let screenWakeHelpFocusDismissed = false;
let screenWakeLockLastError = null;
const screenWakeLockEvents = [];
const SCREEN_WAKE_EVENT_LIMIT = 20;
let clockRefreshLastAt = performance.now();
const clockRefreshGaps = [];
let clockRefreshGapCount = 0;
let clockRefreshGapTotalMs = 0;
let clockRefreshGapMaxMs = 0;
const appStartedAt = Date.now();
const mtcReceiptIntervals = [];
const mtcDiscontinuities = [];
let lastMtcReceiptAt = 0;
let lastMtcDiscontinuityLogAt = -Infinity;
let backgroundClockCheckpoint = null;
let mtcTransportStale = false;
let lastBackgroundClockRecoveryMs = 0;
let backgroundClockRecoveryCount = 0;
let activeInputTimestamp = null;
const inputEventDelays = [];
let mtcDriftBaselineFrame = null;
let mtcDriftBaselineAt = 0;
let mtcDriftLastSampleAt = 0;
let mtcDriftRateId = null;
const mtcDriftSamples = [];
let lastMtcDriftEstimate = null;
let mtcDriftRunId = 0;
let lastTimecodeFitKey = "";
let currentManualSegmentId = null;
let pendingManualSegmentId = null;
let lastMtcMovementAt = 0;
let lastSyncIndicatorState = null;
const heldMidiButtons = new Set();
const activeMidiStopKeys = new Set();
const STOP_HOLD_DURATION_MS = 3000;
let stopHoldSource = null;
let stopHoldStartedAt = 0;
let stopHoldTimeout = null;
let stopHoldInterval = null;
const midiActions = {
  record: toggleRecording,
  take: markTake,
  falseTake: markFalseTake,
  piece: markNewPiece,
  movement: markMovement,
  intermission: markIntermission,
  noise: markNoise
};
const midiActionNames = {
  record: "Record toggle",
  stop: "Stop",
  take: "Take",
  falseTake: "False Take",
  piece: "New Piece",
  movement: "Movement",
  intermission: "Intermission",
  noise: "Noise"
};

const recordingControllerActions = new Set(["record", "stop", "take", "falseTake", "noise"]);
const concertControllerActions = new Set(["record", "stop", "piece", "movement", "intermission", "noise"]);

// MIDI mappings stay in this browser so the controller only needs to be learned once.
let midiMappings;
try {
  const savedMappings = JSON.parse(localStorage.getItem("takeManagerMidiMappings") || "{}");
  midiMappings = savedMappings && typeof savedMappings === "object" ? savedMappings : {};
} catch {
  midiMappings = {};
}
let controllerProfiles = [];
try {
  const savedProfiles = JSON.parse(localStorage.getItem(CONTROLLER_PROFILES_STORAGE_KEY) || "[]");
  controllerProfiles = Array.isArray(savedProfiles)
    ? savedProfiles.filter((profile) => profile && typeof profile.name === "string" && profile.name.trim())
    : [];
} catch {
  controllerProfiles = [];
}

const FREE_RUN_FRAME_RATE_KEY = "takeTrackerFreeRunFrameRate";
const NOISE_DELAY_SETTING_KEY = "takeTrackerNoiseMarkerDelay";
const DEFAULT_NOISE_DELAY_MS = 1000;
const MAX_NOISE_DELAY_MS = 60000;
let noiseMarkerDelaySetting = { mode: "preset", seconds: 1 };
try {
  const savedNoiseDelay = JSON.parse(localStorage.getItem(NOISE_DELAY_SETTING_KEY) || "null");
  if (savedNoiseDelay?.mode === "off") noiseMarkerDelaySetting = { mode: "off", seconds: 0 };
  else if (savedNoiseDelay?.mode === "custom" && Number.isFinite(savedNoiseDelay.seconds)) {
    noiseMarkerDelaySetting = { mode: "custom", seconds: Math.max(0, Math.min(MAX_NOISE_DELAY_MS / 1000, savedNoiseDelay.seconds)) };
  }
} catch { /* The default one-second offset remains available when storage is blocked. */ }
noiseDelayModeSelect.value = noiseMarkerDelaySetting.mode === "off" ? "off" : noiseMarkerDelaySetting.mode === "custom" ? "custom" : "preset";
noiseDelaySecondsInput.value = noiseMarkerDelaySetting.mode === "custom" ? String(noiseMarkerDelaySetting.seconds) : "1";
noiseDelayCustomControl.hidden = noiseDelayModeSelect.value !== "custom";

function getNoiseMarkerDelayMs() {
  if (noiseDelayModeSelect.value === "off") return 0;
  if (noiseDelayModeSelect.value !== "custom") return DEFAULT_NOISE_DELAY_MS;
  const rawSeconds = noiseDelaySecondsInput.value.trim();
  if (!rawSeconds) return DEFAULT_NOISE_DELAY_MS;
  const seconds = Number(rawSeconds);
  return Number.isFinite(seconds) ? Math.max(0, Math.min(MAX_NOISE_DELAY_MS, seconds * 1000)) : DEFAULT_NOISE_DELAY_MS;
}

function saveNoiseMarkerDelaySetting() {
  const mode = noiseDelayModeSelect.value;
  noiseMarkerDelaySetting = mode === "off"
    ? { mode: "off", seconds: 0 }
    : mode === "custom"
      ? { mode: "custom", seconds: getNoiseMarkerDelayMs() / 1000 }
      : { mode: "preset", seconds: 1 };
  if (mode === "custom") noiseDelaySecondsInput.value = String(noiseMarkerDelaySetting.seconds);
  try { localStorage.setItem(NOISE_DELAY_SETTING_KEY, JSON.stringify(noiseMarkerDelaySetting)); } catch { /* The setting remains active for this page load. */ }
  noiseDelayCustomControl.hidden = mode !== "custom";
  updateDiagnostics();
}
try {
  const savedFreeRunRate = localStorage.getItem(FREE_RUN_FRAME_RATE_KEY);
  if (FRAME_RATES[savedFreeRunRate]) {
    freeRunFrameRateSelect.value = savedFreeRunRate;
    mainFreeRunFrameRateSelect.value = savedFreeRunRate;
  }
} catch { /* The 30 fps default remains available when browser storage is blocked. */ }

// Some local-file and private browsing modes block storage. MIDI should still
// work for the open page even if the browser cannot remember its mappings.
function saveMidiMappings() {
  try {
    localStorage.setItem("takeManagerMidiMappings", JSON.stringify(midiMappings));
    return true;
  } catch {
    return false;
  }
}

function saveKeyboardMappings() {
  try {
    localStorage.setItem("takeTrackerKeyboardMappings", JSON.stringify(keyboardMappings));
    return true;
  } catch {
    return false;
  }
}

function showKeyboardMappings() {
  document.querySelectorAll("[data-keyboard-assignment]").forEach((label) => {
    const mapping = keyboardMappings[label.dataset.keyboardAssignment];
    label.textContent = mapping?.label || mapping?.code || "Not mapped";
  });
}

function setKeyboardControllerStatus(message, state = "waiting") {
  keyboardControllerStatus.dataset.state = state;
  keyboardControllerStatusText.textContent = message;
}

function noteKeyboardInput(event) {
  if (!keyboardControllerPanel.hidden && event.code && event.code !== "Unidentified") {
    setKeyboardControllerStatus(`Key input received: ${event.code}. The browser cannot confirm physical attachment.`, "received");
  }
}

function cancelKeyboardLearning() {
  learningKeyboardAction = null;
  document.querySelectorAll("[data-keyboard-learn]").forEach((button) => {
    button.textContent = "Learn";
    button.classList.remove("is-learning");
  });
}

function beginKeyboardLearning(action) {
  cancelKeyboardLearning();
  learningKeyboardAction = action;
  const button = document.querySelector(`[data-keyboard-learn="${action}"]`);
  if (button) {
    button.textContent = "Press a key…";
    button.classList.add("is-learning");
  }
  setKeyboardControllerStatus(`Press an uncommon key for ${midiActionNames[action]}. Avoid letters used by the visible shortcuts.`);
}

function learnKeyboardMapping(event) {
  const protectedCodes = new Set([
    "KeyD", "KeyB", "KeyR", "KeyS", "KeyT", "KeyF", "KeyP", "KeyM", "KeyI", "KeyN",
    "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
    "Tab", "Escape", "Enter", "NumpadEnter", "Space", "Backspace", "Delete", "Home", "End",
    "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"
  ]);
  const code = event.code;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !code || code === "Unidentified" || protectedCodes.has(code)) {
    setKeyboardControllerStatus("That key is reserved or uses a modifier. Try an unused F13–F24 or keypad key.", "received");
    return false;
  }
  const duplicate = Object.entries(keyboardMappings).find(([action, mapping]) => action !== learningKeyboardAction && mapping?.code === code);
  if (duplicate) {
    setKeyboardControllerStatus(`${code} is already assigned to ${midiActionNames[duplicate[0]]}. Choose another key.`, "received");
    return false;
  }

  const action = learningKeyboardAction;
  keyboardMappings[action] = { code, label: event.key.length === 1 ? event.key.toUpperCase() : code };
  cancelKeyboardLearning();
  const saved = saveKeyboardMappings();
  showKeyboardMappings();
  setKeyboardControllerStatus(`${midiActionNames[action]} mapped to ${keyboardMappings[action].label}.${saved ? " Saved on this device." : " Active until this page closes; browser storage is unavailable."}`, "received");
  logDiagnosticEvent("Keyboard controller", `${midiActionNames[action]} mapped to ${code}.`);
  return true;
}

function runKeyboardControllerAction(action, code, event) {
  return runWithInputTimestamp(event, "keyboard", () => {
    if (!isControllerActionAvailable(action)) return;
    if (action === "stop") {
      if (keyboardStopCodes.has(code)) return;
      keyboardStopCodes.add(code);
      beginStopHold("keyboard-controller");
    } else {
      midiActions[action]?.();
    }
  });
}

function updateBrowserControllerOptions() {
  const apiAvailable = Boolean(navigator.requestMIDIAccess);
  const secure = Boolean(window.isSecureContext);
  const midiReady = apiAvailable && secure;
  midiMapButton.hidden = !midiReady;
  dawSyncButton.hidden = !midiReady;
  keyboardControllerButton.hidden = midiReady;
  midiSupportNote.hidden = midiReady;
  midiSupportNote.textContent = !secure && apiAvailable
    ? "Web MIDI requires HTTPS or localhost. Keyboard-style controllers and touch controls remain available."
    : "This browser does not provide Web MIDI. Use touch controls or map a keyboard-style USB/Bluetooth keypad or footswitch; standard MIDI devices are not visible here.";
}

// Turn 1, 2, 3... false takes into a, b, c... and then aa, ab, etc.
function lettersForFalseTake(count) {
  let letters = "";
  while (count > 0) {
    count -= 1;
    letters = String.fromCharCode(97 + (count % 26)) + letters;
    count = Math.floor(count / 26);
  }
  return letters;
}

// A false take is a lettered attempt under the current whole take number.
function getCurrentTakeLabel() {
  return `${nextTakeNumber}${falseTakeCount ? lettersForFalseTake(falseTakeCount) : ""}`;
}

// Convert a movement count to the usual roman numeral form: I, II, III, etc.
function toRomanNumeral(number) {
  const values = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
  ];
  let result = "";
  for (const [value, numeral] of values) {
    while (number >= value) {
      result += numeral;
      number -= value;
    }
  }
  return result;
}

function getConcertMarkerLabel() {
  if (concertPieceNumber === 0) return "—";
  return concertMovementNumber
    ? `${concertPieceNumber} · ${toRomanNumeral(concertMovementNumber)}`
    : String(concertPieceNumber);
}

function getCurrentMarkerLabel() {
  return sessionMode === "concert" ? getConcertMarkerLabel() : getCurrentTakeLabel();
}

function formatMarkerType(type) {
  return ({
    "False take": "False Take",
    "New piece": "New Piece"
  })[type] || type;
}

// Return elapsed time at a browser timestamp; stopped intervals do not advance.
function getElapsedTimeAt(at = performance.now()) {
  if (activeDawInput) {
    return latestDawPosition !== null ? getDawPosition(at).milliseconds : 0;
  }
  if (!isRecording) return elapsedBeforeRun;
  return elapsedBeforeRun + Math.max(0, at - runStartedAt);
}

function getElapsedTime() {
  return getElapsedTimeAt(performance.now());
}

function getInputEventTimestamp(event) {
  const currentTime = performance.now();
  const eventTime = Number(event?.timeStamp);
  return Number.isFinite(eventTime) && eventTime >= 0 && eventTime <= currentTime + 100
    ? eventTime
    : currentTime;
}

function runWithInputTimestamp(event, source, action) {
  if (document.visibilityState === "visible" && backgroundClockCheckpoint) reconcileBackgroundClock();
  const handledAt = performance.now();
  const eventAt = getInputEventTimestamp(event);
  const handlingDelayMs = Math.max(0, handledAt - eventAt);
  inputEventDelays.push({ source, delayMs: handlingDelayMs, handledAt });
  while (inputEventDelays.length > 120 || (inputEventDelays[0] && handledAt - inputEventDelays[0].handledAt > 5 * 60 * 1000)) {
    inputEventDelays.shift();
  }
  if (handlingDelayMs >= 50) {
    logDiagnosticEvent("Input Timing", `${source} event reached its handler ${Math.round(handlingDelayMs)} ms after the browser event timestamp.`);
  }
  const previous = activeInputTimestamp;
  activeInputTimestamp = { eventAt, source, handlingDelayMs };
  try {
    return action();
  } finally {
    activeInputTimestamp = previous;
    if (betaPanel.open) updateDiagnostics();
  }
}

function getCurrentActionTimestamp() {
  return activeInputTimestamp?.eventAt ?? performance.now();
}

function getUiInputSource(event) {
  if (event?.type?.startsWith("key")) return "keyboard";
  if (event?.pointerType === "touch") return "touch";
  if (event?.pointerType === "pen") return "pen";
  if (event?.detail === 0) return "keyboard";
  return "pointer";
}

function renderClockRecoveryStatus() {
  if (!clockRecoveryStatus) return;
  if (lastBackgroundClockRecoveryMs > 0) {
    const amount = lastBackgroundClockRecoveryMs >= 1000
      ? `${(lastBackgroundClockRecoveryMs / 1000).toFixed(1)}s`
      : `${Math.round(lastBackgroundClockRecoveryMs)}ms`;
    clockRecoveryStatus.hidden = false;
    clockRecoveryStatus.textContent = `REC +${amount}`;
    clockRecoveryStatus.setAttribute("aria-label", `Background clock recovered approximately ${amount}. Verify against the DAW.`);
    clockRecoveryStatus.title = "Free-run recovered a monotonic-clock pause using system wall time. Confirm against the DAW; a system clock adjustment could affect this estimate.";
    return;
  }
  if (isRecording && !activeDawInput && ["unsupported", "unavailable"].includes(screenWakeLockState)) {
    clockRecoveryStatus.hidden = false;
    clockRecoveryStatus.textContent = "SCREEN MAY SLEEP";
    clockRecoveryStatus.setAttribute("aria-label", "Screen-sleep prevention is unavailable. Keep the tracker visible and adjust device Auto-Lock settings.");
    clockRecoveryStatus.title = "The browser could not prevent screen sleep. Keep the tracker visible and adjust Auto-Lock; if the page is suspended, free-run will estimate missing time on return.";
    return;
  }
  if (lastBackgroundClockRecoveryMs <= 0) {
    clockRecoveryStatus.hidden = true;
    clockRecoveryStatus.textContent = "";
    clockRecoveryStatus.removeAttribute("title");
    clockRecoveryStatus.removeAttribute("aria-label");
  }
}

function reconcileBackgroundClock() {
  const checkpoint = backgroundClockCheckpoint;
  backgroundClockCheckpoint = null;
  if (!checkpoint || !checkpoint.wasRunning || activeDawInput || !isRecording) return;
  const monotonicElapsed = Math.max(0, performance.now() - checkpoint.performanceAt);
  const wallElapsed = Date.now() - checkpoint.wallAt;
  const missingElapsed = wallElapsed - monotonicElapsed;
  if (missingElapsed > 20) {
    elapsedBeforeRun += missingElapsed;
    lastBackgroundClockRecoveryMs = missingElapsed;
    backgroundClockRecoveryCount += 1;
    const amount = missingElapsed >= 1000 ? `${(missingElapsed / 1000).toFixed(2)} seconds` : `${Math.round(missingElapsed)} ms`;
    logDiagnosticEvent("Clock Recovery", `Added about ${amount} from system time after background/sleep; verify against the DAW.`);
    showToast(`Clock recovered about ${amount} after backgrounding · verify against DAW`);
    renderClockRecoveryStatus();
    scheduleSessionBackup();
  } else if (missingElapsed < -20) {
    logDiagnosticEvent("Clock Recovery", `System wall time trails the monotonic clock by about ${Math.round(Math.abs(missingElapsed))} ms after backgrounding; no negative correction was applied.`);
    showToast("Clock check · no negative background correction applied");
  }
}

function getInputDelaySummary() {
  const now = performance.now();
  const sources = ["touch", "pointer", "keyboard", "midi"];
  const reports = sources.map((source) => {
    const values = inputEventDelays
      .filter((sample) => sample.source === source && now - sample.handledAt <= 5 * 60 * 1000)
      .map((sample) => sample.delayMs)
      .sort((a, b) => a - b);
    if (!values.length) return null;
    const p95 = values[Math.min(values.length - 1, Math.ceil(values.length * 0.95) - 1)];
    return `${source} p95/max ${Math.round(p95)}/${Math.round(values[values.length - 1])} ms`;
  }).filter(Boolean);
  return reports.length ? reports.join(" · ") : "No recent control inputs measured";
}

// Free-run segments share the configured rate, latched on the first Record.
function getConfiguredFreeRunFrameRate() {
  return FRAME_RATES[freeRunFrameRateSelect?.value] || FRAME_RATES["30"];
}

function getLocalSessionFrameRate() {
  return localSessionFrameRate || getConfiguredFreeRunFrameRate();
}

function getManualSegmentPosition(segment, elapsedMs = getElapsedTime()) {
  if (!segment || segment.startFrame === null || segment.startElapsedMs === null) return null;
  const segmentElapsed = Math.max(0, elapsedMs - segment.startElapsedMs);
  const frameIndex = segment.startFrame + Math.floor(segmentElapsed * segment.rate.fps / 1000);
  return {
    milliseconds: frameIndex * 1000 / segment.rate.fps,
    frameIndex,
    timecode: frameIndexToTimecode(frameIndex, segment.rate),
    rate: segment.rate
  };
}

function getSessionStartPosition(elapsedMs, rate = getLocalSessionFrameRate()) {
  if (sessionStartFrame === null) return null;
  const frameIndex = sessionStartFrame + Math.floor(Math.max(0, elapsedMs) * rate.fps / 1000);
  return { milliseconds: frameIndex * 1000 / rate.fps, frameIndex, timecode: frameIndexToTimecode(frameIndex, rate), rate };
}

function getMarkerManualPosition(marker) {
  if (marker.clockSource === "daw") return null;
  const elapsedMs = marker.sessionElapsedMs ?? marker.elapsedMs;
  const segment = marker.timeSegmentId === null ? null : manualTimecodeSegments.get(marker.timeSegmentId);
  if (segment && segment.startFrame !== null && segment.startElapsedMs !== null) {
    return getManualSegmentPosition(segment, elapsedMs);
  }
  return getSessionStartPosition(elapsedMs);
}

function setMarkerManualPosition(marker, position) {
  if (!position) {
    marker.elapsedMs = marker.sessionElapsedMs ?? marker.elapsedMs;
    marker.timelineFrame = null;
    marker.timecode = null;
    marker.frameRate = null;
    marker.frameRateCode = null;
    marker.frameRateId = null;
    marker.dropFrame = false;
    marker.clockSource = "local";
    marker.segmentElapsedMs = null;
    return;
  }
  marker.elapsedMs = position.milliseconds;
  marker.timelineFrame = position.frameIndex;
  marker.timecode = position.timecode;
  marker.frameRate = position.rate.label;
  marker.frameRateCode = position.rate.code;
  marker.frameRateId = position.rate.id;
  marker.dropFrame = position.rate.dropFrame;
  marker.clockSource = "manual";
  const segment = marker.timeSegmentId === null ? null : manualTimecodeSegments.get(marker.timeSegmentId);
  marker.segmentElapsedMs = segment?.startElapsedMs !== null && segment
    ? Math.max(0, (marker.sessionElapsedMs ?? 0) - segment.startElapsedMs)
    : null;
}

function getCurrentManualTimecodePosition(elapsedMs = getElapsedTime()) {
  if (activeDawInput) return null;
  const segment = currentManualSegmentId === null ? null : manualTimecodeSegments.get(currentManualSegmentId);
  if (segment && segment.startFrame !== null && segment.startElapsedMs !== null) {
    return getManualSegmentPosition(segment, elapsedMs);
  }
  return getSessionStartPosition(elapsedMs);
}

function recalculateManualTimecodes() {
  const allMarkers = [...markerLogs.concert, ...markerLogs.recording];
  for (const marker of allMarkers) {
    if (marker.clockSource === "daw") continue;
    setMarkerManualPosition(marker, getMarkerManualPosition(marker));
  }
  recalculateConcertMarkers();
  recalculateRecordingMarkers();
  renderActiveMarkerLog();
  updateDisplay();
  scheduleSessionBackup();
  if (!sharePanel.hidden) updateSequoiaSizeEstimate();
}

function getRetimeableMarkers() {
  return [...markerLogs.concert, ...markerLogs.recording]
    .filter((marker) => marker.clockSource !== "daw" && Number.isFinite(marker.sessionElapsedMs ?? marker.elapsedMs))
    .sort((a, b) => (a.sessionElapsedMs ?? a.elapsedMs) - (b.sessionElapsedMs ?? b.elapsedMs) || a.id - b.id);
}

function getRetimedMarkerFrame(marker, oldRate, newRate) {
  const elapsedMs = marker.sessionElapsedMs ?? marker.elapsedMs;
  const segment = marker.timeSegmentId === null ? null : manualTimecodeSegments.get(marker.timeSegmentId);
  if (segment && segment.startFrame !== null && segment.startElapsedMs !== null) {
    const newStartFrame = convertFrameIndex(segment.startFrame, segment.rate || oldRate, newRate);
    return newStartFrame + Math.floor(Math.max(0, elapsedMs - segment.startElapsedMs) * newRate.fps / 1000);
  }
  if (sessionStartFrame !== null) {
    const newStartFrame = convertFrameIndex(sessionStartFrame, oldRate, newRate);
    return newStartFrame + Math.floor(Math.max(0, elapsedMs) * newRate.fps / 1000);
  }
  return Math.floor(Math.max(0, elapsedMs) * newRate.fps / 1000);
}

function updateRetimeDialog() {
  if (!retimeDialog.open) return;
  const oldRate = localSessionFrameRate || getConfiguredFreeRunFrameRate();
  const newRate = FRAME_RATES[retimeFrameRateSelect.value] || oldRate;
  const markers = getRetimeableMarkers();
  const dawMarkerCount = [...markerLogs.concert, ...markerLogs.recording].filter((marker) => marker.clockSource === "daw").length;
  retimeCurrentSummary.textContent = `Current free-run rate: ${oldRate.label}. ${markers.length} free-run marker${markers.length === 1 ? "" : "s"} across both histories.`;
  retimeMarkerCount.textContent = `${markers.length} affected · ${dawMarkerCount} DAW-synced unchanged`;
  retimeDawNote.textContent = dawMarkerCount
    ? `${dawMarkerCount} DAW-synced marker${dawMarkerCount === 1 ? "" : "s"} keep captured timecode in history. Single-rate exports convert their absolute seconds to ${newRate.label} frame labels. Set the DAW project to that rate before importing. Retime does not correct clock drift or a wrong timeline start offset.`
    : `Set the DAW project to ${newRate.label} before importing these markers. Retime does not correct clock drift or a wrong timeline start offset.`;
  if (newRate.id === oldRate.id) {
    retimePreviewText.textContent = "Choose a different frame rate to see the retime preview.";
    retimeApplyButton.disabled = true;
  } else {
    retimeApplyButton.disabled = false;
    if (!markers.length) {
      retimePreviewText.textContent = "No free-run markers yet. Session and intermission anchors will still be converted.";
    } else {
      const first = markers[0];
      const last = markers[markers.length - 1];
      const oldLabel = (marker) => marker.timecode || formatElapsedTimecode(marker.elapsedMs, oldRate);
      const newLabel = (marker) => frameIndexToTimecode(getRetimedMarkerFrame(marker, oldRate, newRate), newRate);
      const firstChange = `${oldLabel(first)} → ${newLabel(first)}`;
      const lastChange = `${oldLabel(last)} → ${newLabel(last)}`;
      retimePreviewText.textContent = first === last
        ? `Marker preview: ${firstChange}`
        : `First: ${firstChange} · Last: ${lastChange}`;
    }
  }
  retimeUndoButton.hidden = !retimeUndo;
}

function openRetimeDialog() {
  if (!hasStarted || isRecording || activeDawInput) return;
  retimeFrameRateSelect.value = getConfiguredFreeRunFrameRate().id;
  updateRetimeDialog();
  retimeDialog.showModal();
  retimeFrameRateSelect.focus();
}

function captureRetimeUndoState() {
  return {
    rateId: (localSessionFrameRate || getConfiguredFreeRunFrameRate()).id,
    configuredRateId: freeRunFrameRateSelect.value,
    sessionStartFrame,
    sessionStartTimecode,
    segments: [...manualTimecodeSegments.values()].map((segment) => ({
      markerId: segment.markerId,
      startFrame: segment.startFrame,
      startTimecode: segment.startTimecode,
      rateId: segment.rate?.id ?? null
    }))
  };
}

function applySessionRetime() {
  if (!hasStarted || isRecording || activeDawInput) return;
  const oldRate = localSessionFrameRate || getConfiguredFreeRunFrameRate();
  const newRate = FRAME_RATES[retimeFrameRateSelect.value];
  if (!newRate || newRate.id === oldRate.id) return;

  retimeUndo = captureRetimeUndoState();
  if (sessionStartFrame !== null) {
    sessionStartFrame = convertFrameIndex(sessionStartFrame, oldRate, newRate);
    sessionStartTimecode = frameIndexToTimecode(sessionStartFrame, newRate);
  }
  for (const segment of manualTimecodeSegments.values()) {
    if (segment.startFrame !== null) {
      segment.startFrame = convertFrameIndex(segment.startFrame, segment.rate || oldRate, newRate);
      segment.startTimecode = frameIndexToTimecode(segment.startFrame, newRate);
    }
    segment.rate = newRate;
  }
  localSessionFrameRate = newRate;
  freeRunFrameRateSelect.value = newRate.id;
  mainFreeRunFrameRateSelect.value = newRate.id;
  try { localStorage.setItem(FREE_RUN_FRAME_RATE_KEY, newRate.id); } catch { /* The session rate remains updated for this saved session. */ }

  recalculateManualTimecodes();
  logDiagnosticEvent("Retime", `Free-run session retimed from ${oldRate.label} to ${newRate.label}; elapsed time preserved.`);
  showToast(`Session retimed to ${newRate.label} · elapsed timing preserved`);
  updateRetimeDialog();
}

function undoSessionRetime() {
  if (!retimeUndo) return;
  const undo = retimeUndo;
  const restoredRate = rateById(undo.rateId) || getConfiguredFreeRunFrameRate();
  const savedSegments = new Map((Array.isArray(undo.segments) ? undo.segments : []).map((segment) => [segment.markerId, segment]));
  sessionStartFrame = Number.isFinite(undo.sessionStartFrame) ? undo.sessionStartFrame : null;
  sessionStartTimecode = typeof undo.sessionStartTimecode === "string" ? undo.sessionStartTimecode : "";
  for (const segment of manualTimecodeSegments.values()) {
    const savedSegment = savedSegments.get(segment.markerId);
    if (savedSegment) {
      segment.startFrame = Number.isFinite(savedSegment.startFrame) ? savedSegment.startFrame : null;
      segment.startTimecode = typeof savedSegment.startTimecode === "string" ? savedSegment.startTimecode : "";
      segment.rate = rateById(savedSegment.rateId) || restoredRate;
    } else {
      if (segment.startFrame !== null) {
        segment.startFrame = convertFrameIndex(segment.startFrame, segment.rate || localSessionFrameRate, restoredRate);
        segment.startTimecode = frameIndexToTimecode(segment.startFrame, restoredRate);
      }
      segment.rate = restoredRate;
    }
  }
  localSessionFrameRate = restoredRate;
  freeRunFrameRateSelect.value = FRAME_RATES[undo.configuredRateId] ? undo.configuredRateId : restoredRate.id;
  mainFreeRunFrameRateSelect.value = freeRunFrameRateSelect.value;
  try { localStorage.setItem(FREE_RUN_FRAME_RATE_KEY, freeRunFrameRateSelect.value); } catch { /* The saved session rate remains restored. */ }
  retimeUndo = null;
  recalculateManualTimecodes();
  logDiagnosticEvent("Retime", `Undid the last free-run session retime; restored ${restoredRate.label}.`);
  showToast(`Retime undone · restored ${restoredRate.label}`);
  updateRetimeDialog();
}

function applyManualSegmentTimecode(segment) {
  if (segment) recalculateManualTimecodes();
}

function shiftManualSegmentAnchors(deltaMilliseconds) {
  const shifts = [];
  for (const segment of manualTimecodeSegments.values()) {
    if (segment.startFrame === null) continue;
    const shiftFrames = Math.round(deltaMilliseconds * segment.rate.fps / 1000);
    if (segment.startFrame + shiftFrames < 0) return false;
    shifts.push({ segment, startFrame: segment.startFrame + shiftFrames });
  }
  for (const { segment, startFrame } of shifts) {
    segment.startFrame = startFrame;
    segment.startTimecode = frameIndexToTimecode(startFrame, segment.rate);
  }
  return true;
}

function saveSessionStartTimecode() {
  const rate = getLocalSessionFrameRate();
  try {
    sessionStartTimecodeInput.value = normalizeManualTimecode(sessionStartTimecodeInput.value, rate);
    const nextFrame = parseManualTimecode(sessionStartTimecodeInput.value, rate);
    const previousFrame = sessionStartFrame ?? 0;
    const deltaMilliseconds = (nextFrame - previousFrame) * 1000 / rate.fps;
    if (!shiftManualSegmentAnchors(deltaMilliseconds)) {
      throw new Error("This shift would move an intermission start before 00:00:00:00. Adjust that offset first.");
    }
    sessionStartFrame = nextFrame;
    sessionStartTimecode = frameIndexToTimecode(nextFrame, rate);
    retimeUndo = null;
    sessionStartTimecodeError.hidden = true;
    sessionStartTimecodeError.textContent = "";
    recalculateManualTimecodes();
    logDiagnosticEvent("Clock Anchor", `Session start set to ${sessionStartTimecode} (${rate.label}); intermission offsets shifted with it.`);
    showToast("Session start applied to free-run markers and intermission offsets");
  } catch (error) {
    sessionStartTimecodeError.textContent = error.message;
    sessionStartTimecodeError.hidden = false;
    sessionStartTimecodeInput.focus();
  }
}

function clearSessionStartTimecode() {
  if (sessionStartFrame === null) return;
  const rate = getLocalSessionFrameRate();
  const deltaMilliseconds = -sessionStartFrame * 1000 / rate.fps;
  if (!shiftManualSegmentAnchors(deltaMilliseconds)) {
    sessionStartTimecodeError.textContent = "This shift would move an intermission start before 00:00:00:00. Adjust that offset first.";
    sessionStartTimecodeError.hidden = false;
    return;
  }
  sessionStartFrame = null;
  sessionStartTimecode = "";
  retimeUndo = null;
  sessionStartTimecodeError.hidden = true;
  recalculateManualTimecodes();
  showToast("Session start cleared; all offsets shifted back");
  logDiagnosticEvent("Clock Anchor", "Session start offset cleared; intermission anchors shifted back.");
}

function updateSessionStartTimeEditor() {
  const visible = hasStarted && !isRecording && !activeDawInput;
  sessionStartEditor.hidden = !visible;
  if (!visible) return;
  const rate = getLocalSessionFrameRate();
  if (document.activeElement !== sessionStartTimecodeInput) sessionStartTimecodeInput.value = sessionStartTimecode;
  sessionStartTimecodeHint.textContent = sessionStartTimecode
    ? `Applied: ${sessionStartTimecode} · shifts free-run markers and intermission offsets · ${rate.label}`
    : `Optional · default 00:00:00:00 · shifts free-run markers and intermission offsets · ${rate.label}`;
  sessionStartApplyButton.textContent = sessionStartFrame === null ? "Set Start" : "Apply Shift";
  sessionStartClearButton.hidden = sessionStartFrame === null;
}

// Local free-run uses the same HH:MM:SS:FF shape as DAW and offset timecode.
function formatClockReadout(timecodeValue) {
  return String(timecodeValue).replace(/[:;]\d{2}$/, "");
}

function setClockReadout(value) {
  const displayValue = formatClockReadout(value);
  if (timecode.textContent !== displayValue) {
    timecode.textContent = displayValue;
    fitClockReadout();
  }
}

// Let long hour counts shrink to the timer card instead of clipping.
function fitClockReadout() {
  const width = timecode.clientWidth;
  const fitKey = `${timecode.textContent}|${width}`;
  if (!width || fitKey === lastTimecodeFitKey) return;
  lastTimecodeFitKey = fitKey;
  timecode.style.fontSize = "";
  const baseFontSize = Number.parseFloat(getComputedStyle(timecode).fontSize);
  const contentWidth = timecode.scrollWidth;
  if (contentWidth > width) {
    timecode.style.fontSize = `${Math.max(16, baseFontSize * width / contentWidth * 0.96)}px`;
  }
}

if (window.ResizeObserver) {
  const clockResizeObserver = new ResizeObserver(() => {
    lastTimecodeFitKey = "";
    fitClockReadout();
  });
  clockResizeObserver.observe(timerCard);
}

function formatTimecodeRate(rate) {
  const rateName = rate.dropFrame
    ? "29.97 DF FPS"
    : rate.id === "29.97ndf"
      ? "29.97 NDF FPS"
      : `${rate.label.split(" ")[0]} FPS`;
  return rateName;
}

function updateTimecodeRateLabel(rate) {
  const displayRate = rate || localSessionFrameRate || (activeDawInput ? selectedFrameRate() : getConfiguredFreeRunFrameRate()) || FRAME_RATES["30"];
  timecodeRate.textContent = formatTimecodeRate(displayRate);
  timecodeRate.title = `Marker timecode uses ${displayRate.label}${displayRate.dropFrame ? " drop-frame" : ""} frames per second.`;
  const hasLocalFreeRunSession = hasStarted && Boolean(localSessionFrameRate);
  const canChooseFreeRunRate = !isRecording && !activeDawInput && !hasLocalFreeRunSession;
  const canRetimeSession = !isRecording && !activeDawInput && hasLocalFreeRunSession;
  timecodeRate.hidden = canChooseFreeRunRate || canRetimeSession;
  mainFreeRunRateControl.hidden = !canChooseFreeRunRate;
  retimeSessionButton.hidden = !canRetimeSession;
  freeRunRateControl.hidden = isRecording || Boolean(activeDawInput);
  freeRunRateHint.hidden = isRecording || Boolean(activeDawInput);
  mainFreeRunFrameRateSelect.value = freeRunFrameRateSelect.value;
  freeRunRateHint.textContent = hasLocalFreeRunSession
    ? `Session locked at ${localSessionFrameRate.label} · use Retime to correct.`
    : "Match DAW FPS before Record.";
}

function selectedFrameRate() {
  const override = dawFrameRateOverride?.value;
  if (override && override !== "auto" && FRAME_RATES[override]) return FRAME_RATES[override];
  return detectedMtcRate;
}

function getDawPosition(at = performance.now()) {
  const rate = selectedFrameRate();
  if (!rate || latestDawPosition === null) return { milliseconds: 0, frameIndex: 0, timecode: "00:00:00:00", rate };
  const deltaMs = at - latestDawPositionAt;
  const frameDelta = deltaMs >= 0
    ? Math.floor(deltaMs * rate.fps / 1000)
    : Math.ceil(deltaMs * rate.fps / 1000);
  const runningFrames = dawTransportPlaying && !dawNeedsRelock ? dawPlaybackDirection * frameDelta : 0;
  const frameIndex = Math.max(0, latestDawPosition + runningFrames + dawMarkerOffsetFrames);
  const milliseconds = frameIndex * 1000 / rate.fps;
  return { milliseconds, frameIndex, timecode: frameIndexToTimecode(frameIndex, rate), rate };
}

function updateDawSyncDisplay() {
  if (latestDawPosition !== null && activeDawInput) {
    const position = getDawPosition();
    setClockReadout(position.timecode);
    updateTimecodeRateLabel(position.rate);
    dawFrameRate.textContent = detectedMtcRate?.label || "Waiting for MTC";
  }
}

function updateSyncConnectionIndicator() {
  const state = !activeDawInput
    ? "disconnected"
    : activeDawInput.state === "disconnected"
      ? "lost"
    : !lastDawSignalAt
      ? "waiting"
      : performance.now() - lastDawSignalAt > 2000
        ? "idle"
        : latestDawPosition === null
          ? "receiving"
          : "connected";
  if (state === lastSyncIndicatorState) return;
  lastSyncIndicatorState = state;
  syncConnectionIndicator.dataset.state = state;
  syncConnectionLabel.textContent = ({
    disconnected: "Disconnected · select a MIDI input",
    waiting: "Input selected · waiting for DAW MIDI",
    receiving: "MIDI received · waiting for complete timecode",
    connected: "Connected · receiving DAW timecode",
    idle: "Input available · waiting for DAW timecode",
    lost: "Signal lost · check the MIDI route"
  })[state];
  if (state === "connected" || state === "lost" || state === "disconnected") {
    const previous = diagnosticLastLogged.get("input-state");
    if (previous !== state) {
      diagnosticLastLogged.set("input-state", state);
      logDiagnosticEvent("DAW Input", ({ connected: "DAW MIDI timecode is arriving.", lost: "DAW MIDI signal became stale or disconnected.", disconnected: "DAW input is not selected." })[state]);
    }
  }
}

function updateSysexStatusIndicator() {
  let state = "unknown";
  let label = "Not checked · enable DAW MIDI";

  if (dawMidiAccessAttempted) {
    if (!midiAccess) {
      state = "blocked";
      label = "MIDI access unavailable · check permission";
    } else if (dawInputDisconnected || activeDawInput?.state === "disconnected") {
      state = "disconnected";
      label = "DAW MIDI input disconnected";
    } else if (!activeDawInput) {
      state = "waiting";
      label = "Permission ready · select DAW input";
    } else if (isReaperProfile() && !hasReceivedMmcTransport) {
      state = "warning";
      label = "REAPER MTC · transport inferred";
    } else if (!midiAccess.sysexEnabled) {
      state = "warning";
      label = "SysEx unavailable · MTC only";
    } else if (hasReceivedMmcTransport) {
      state = "connected";
      label = "MMC received · transport available";
    } else {
      state = "waiting";
      label = "Waiting for MMC · check DAW output";
    }
  }

  sysexStatusIndicator.dataset.state = state;
  sysexStatusLabel.textContent = label;
  updateDiagnostics();
}

function updateDawProfileUi() {
  const profile = dawSourceSelect.value;
  const isSequoia = profile === "sequoia-windows";
  sequoiaSetupNotes.hidden = !isSequoia;
  protoolsWindowsSetupNotes.hidden = profile !== "protools-windows";
  protoolsMacSetupNotes.hidden = profile !== "protools-mac";
  reaperWindowsSetupNotes.hidden = profile !== "reaper-windows";
  reaperMacSetupNotes.hidden = profile !== "reaper-mac";
  if (activeDawInput) {
    dawSyncStatus.textContent = latestDawPosition === null
      ? getDawListeningDescription()
      : `Receiving ${getDawProfileName()} timecode at ${detectedMtcRate?.label || "unknown rate"}${isReaperProfile() ? "; Play/Stop inferred from MTC movement." : "."}`;
  }
  const lastProfile = diagnosticLastLogged.get("profile");
  if (lastProfile !== profile) {
    diagnosticLastLogged.set("profile", profile);
    logDiagnosticEvent("DAW Profile", `${getDawProfileName()} compatibility guidance selected.`);
  }
  if (dawMidiAccessAttempted) updateSysexStatusIndicator();
  updateDiagnostics();
}

function getDawProfileName() {
  return ({
    "sequoia-windows": "Sequoia",
    "protools-windows": "Pro Tools (Windows)",
    "protools-mac": "Pro Tools (macOS)",
    "reaper-windows": "REAPER (Windows)",
    "reaper-mac": "REAPER (macOS)"
  })[dawSourceSelect.value] || "DAW";
}

function isReaperProfile() {
  return dawSourceSelect.value === "reaper-windows" || dawSourceSelect.value === "reaper-mac";
}

function getDawListeningDescription() {
  return isReaperProfile()
    ? `Listening for ${getDawProfileName()} MTC; Play/Stop is inferred from moving timecode.`
    : `Listening for ${getDawProfileName()} MTC timecode and MMC transport.`;
}

function resetMtcDriftRun() {
  mtcDriftRunId += 1;
  mtcDriftBaselineFrame = null;
  mtcDriftBaselineAt = 0;
  mtcDriftLastSampleAt = 0;
  mtcDriftRateId = null;
  mtcDriftSamples.length = 0;
}

// Compare continuous MTC frame progress against the browser's monotonic clock.
// The result is a long-window estimate; MIDI dispatch latency remains in it.
function sampleMtcClockDrift(frameIndex, at, rate) {
  if (!dawTransportPlaying || dawNeedsRelock) return;
  if (mtcDriftRateId && mtcDriftRateId !== rate.id) resetMtcDriftRun();
  mtcDriftRateId = rate.id;
  if (mtcDriftBaselineFrame === null) {
    mtcDriftBaselineFrame = frameIndex;
    mtcDriftBaselineAt = at;
    mtcDriftLastSampleAt = at;
    return;
  }

  const elapsedMs = at - mtcDriftBaselineAt;
  const elapsedSeconds = elapsedMs / 1000;
  const frameDelta = frameIndex - mtcDriftBaselineFrame;
  const expectedFrames = elapsedSeconds * rate.fps;
  if (elapsedMs <= 0 || frameDelta <= 0 || Math.abs(frameDelta - expectedFrames) > Math.max(6, expectedFrames * 0.01)) {
    resetMtcDriftRun();
    mtcDriftRateId = rate.id;
    mtcDriftBaselineFrame = frameIndex;
    mtcDriftBaselineAt = at;
    mtcDriftLastSampleAt = at;
    return;
  }
  if (at - mtcDriftLastSampleAt < 5000) return;

  mtcDriftSamples.push({ seconds: elapsedSeconds, frames: frameDelta });
  if (mtcDriftSamples.length > 2000) mtcDriftSamples.shift();
  mtcDriftLastSampleAt = at;
  if (elapsedMs < 15 * 60 * 1000 || mtcDriftSamples.length < 20) return;

  const count = mtcDriftSamples.length;
  const sumX = mtcDriftSamples.reduce((sum, sample) => sum + sample.seconds, 0);
  const sumY = mtcDriftSamples.reduce((sum, sample) => sum + sample.frames, 0);
  const sumXX = mtcDriftSamples.reduce((sum, sample) => sum + sample.seconds * sample.seconds, 0);
  const sumXY = mtcDriftSamples.reduce((sum, sample) => sum + sample.seconds * sample.frames, 0);
  const denominator = count * sumXX - sumX * sumX;
  if (denominator <= 0) return;
  const measuredFps = (count * sumXY - sumX * sumY) / denominator;
  const ppm = (measuredFps / rate.fps - 1) * 1_000_000;
  lastMtcDriftEstimate = {
    ppm,
    projectedFrames: (measuredFps - rate.fps) * 2 * 60 * 60,
    sampleMinutes: elapsedMs / 60000,
    rateId: rate.id,
    measuredAt: Date.now(),
    runId: mtcDriftRunId
  };
}

// A Screen Wake Lock keeps the display from idling; it is not background runtime.
function recordScreenWakeLockEvent(state, error = null, detail = "") {
  const issue = error ? {
    name: String(error.name || "Error"),
    message: String(error.message || error).slice(0, 300)
  } : null;
  const event = { at: Date.now(), state, ...(issue || {}), ...(detail ? { detail } : {}) };
  screenWakeLockEvents.push(event);
  if (screenWakeLockEvents.length > SCREEN_WAKE_EVENT_LIMIT) screenWakeLockEvents.shift();
  if (issue) screenWakeLockLastError = { ...issue, at: event.at };

  const description = issue
    ? `${state}: ${issue.name}${issue.message ? ` · ${issue.message}` : ""}`
    : `${state}${detail ? `: ${detail}` : ""}`;
  logDiagnosticEvent("Screen Sleep", description);
}

function renderMainWakeLockStatus() {
  if (!screenWakeIndicator || !screenWakeLabel || !screenWakeTooltip) return;
  const state = screenWakeLockState;
  const unavailableReason = screenWakeLockLastError
    ? `${screenWakeLockLastError.name}${screenWakeLockLastError.message ? ` · ${screenWakeLockLastError.message}` : ""}`
    : "Check device power and Auto-Lock settings.";
  const status = {
    idle: ["requesting", "CHECKING", "Checking whether this browser can prevent screen sleep while the tracker is visible."],
    requesting: ["requesting", "REQUESTING", "Requesting screen-sleep prevention while this page is visible."],
    active: ["active", "SLEEP PREVENTED", "The browser granted screen-sleep prevention. It releases when this page is hidden and cannot prevent background suspension."],
    suspended: ["warning", "BACKGROUND", "The browser releases screen-sleep prevention when this page is hidden. Return here to request it again."],
    "needs-gesture": ["warning", "TAP TO ENABLE", "On iPhone and iPad, the browser may require a user gesture. Tap or press a key to retry screen-sleep prevention."],
    unsupported: ["unavailable", "UNSUPPORTED", "This browser does not support screen-sleep prevention. Adjust the device Auto-Lock settings if needed."],
    unavailable: ["unavailable", "UNAVAILABLE", `The browser could not prevent screen sleep. ${unavailableReason}`],
    released: ["idle", "NOT ACTIVE", "Screen-sleep prevention is not active."]
  }[state] || ["idle", "NOT ACTIVE", "Screen-sleep prevention is not active."];
  const [visualState, label, explanation] = status;
  const helpText = `${explanation} Screen-sleep prevention asks the browser to keep the display on while this page is visible. It does not keep the app running in the background.`;
  // updateDisplay runs frequently; announce and touch the DOM only on changes.
  if (screenWakeIndicator.dataset.state === visualState
    && screenWakeLabel.textContent === label
    && screenWakeTooltip.textContent === helpText) return;
  screenWakeIndicator.dataset.state = visualState;
  screenWakeLabel.textContent = label;
  screenWakeIndicator.setAttribute("aria-label", `${label.replaceAll("_", " ")}. ${explanation}`);
  screenWakeTooltip.textContent = helpText;
}

function updateScreenWakeTooltip() {
  const visible = screenWakeHelpPinned || screenWakeHelpHovered || (screenWakeHelpFocused && !screenWakeHelpFocusDismissed);
  screenWakeTooltip.hidden = !visible;
  screenWakeIndicator.setAttribute("aria-expanded", String(visible));
}

screenWakeControl.addEventListener("pointerenter", (event) => {
  if (event.pointerType === "touch") return;
  screenWakeHelpHovered = true;
  updateScreenWakeTooltip();
});
screenWakeControl.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "touch") return;
  screenWakeHelpHovered = false;
  updateScreenWakeTooltip();
});
screenWakeIndicator.addEventListener("focus", () => {
  screenWakeHelpFocused = true;
  screenWakeHelpFocusDismissed = false;
  updateScreenWakeTooltip();
});
screenWakeIndicator.addEventListener("blur", () => {
  screenWakeHelpFocused = false;
  screenWakeHelpFocusDismissed = false;
  updateScreenWakeTooltip();
});
screenWakeIndicator.addEventListener("click", () => {
  screenWakeHelpPinned = !screenWakeHelpPinned;
  screenWakeHelpFocusDismissed = !screenWakeHelpPinned && screenWakeHelpFocused;
  updateScreenWakeTooltip();
});
screenWakeIndicator.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    screenWakeHelpPinned = false;
    screenWakeHelpFocusDismissed = true;
    updateScreenWakeTooltip();
  }
});
document.addEventListener("pointerdown", (event) => {
  if (screenWakeControl.contains(event.target)) return;
  screenWakeHelpPinned = false;
  updateScreenWakeTooltip();
});

async function syncScreenWakeLock({ userInitiated = false } = {}) {
  if (document.visibilityState !== "visible") {
    if (screenWakeLock) {
      const lock = screenWakeLock;
      screenWakeLock = null;
      screenWakeLockState = "suspended";
      renderClockRecoveryStatus();
      renderMainWakeLockStatus();
      try { await lock.release(); } catch { /* The browser may already have released it. */ }
      updateDiagnostics();
    } else if (screenWakeLockState !== "unsupported" && screenWakeLockState !== "unavailable") {
      screenWakeLockState = "suspended";
    }
    renderClockRecoveryStatus();
    renderMainWakeLockStatus();
    return;
  }
  if (!navigator.wakeLock?.request) {
    if (screenWakeLockState !== "unsupported") {
      screenWakeLockState = "unsupported";
      recordScreenWakeLockEvent("unsupported", { name: "NotSupportedError", message: "navigator.wakeLock.request is unavailable." });
      renderClockRecoveryStatus();
      renderMainWakeLockStatus();
      updateDiagnostics();
    }
    return;
  }
  if (screenWakeLock || screenWakeLockRequest || screenWakeLockState === "unsupported" || (screenWakeLockState === "unavailable" && !userInitiated)) return;

  screenWakeLockState = "requesting";
  renderMainWakeLockStatus();
  updateDiagnostics();
  try {
    screenWakeLockRequest = navigator.wakeLock.request("screen");
    const lock = await screenWakeLockRequest;
    if (document.visibilityState !== "visible") {
      await lock.release();
      screenWakeLockState = "suspended";
      renderMainWakeLockStatus();
      return;
    }
    screenWakeLock = lock;
    screenWakeLockState = "active";
    recordScreenWakeLockEvent("granted");
    lock.addEventListener("release", () => {
      if (screenWakeLock !== lock) return;
      screenWakeLock = null;
      screenWakeLockState = document.visibilityState === "visible" ? "unavailable" : "suspended";
      if (document.visibilityState === "visible") {
        recordScreenWakeLockEvent("released", null, "The browser or operating system released the active screen lock.");
      }
      renderClockRecoveryStatus();
      renderMainWakeLockStatus();
      updateDiagnostics();
    }, { once: true });
  } catch (error) {
    screenWakeLockState = !userInitiated && error?.name === "NotAllowedError" && isAppleMobilePlatform() ? "needs-gesture" : "unavailable";
    recordScreenWakeLockEvent(screenWakeLockState, error);
    renderClockRecoveryStatus();
    renderMainWakeLockStatus();
  } finally {
    screenWakeLockRequest = null;
    renderClockRecoveryStatus();
    renderMainWakeLockStatus();
    updateDiagnostics();
  }
}

function setDawTransport(playing, receivedAt = performance.now(), source = "MMC") {
  const wasPlaying = dawTransportPlaying;
  if (wasPlaying !== playing) resetMtcDriftRun();
  if (activeDawInput && playing && !wasPlaying) {
    dawNeedsRelock = true;
    lastMtcMovementAt = 0;
  }
  if (playing && !dawTransportPlaying) dawPlaybackDirection = 1;
  dawTransportPlaying = playing;
  dawTransportSource = source;
  lastDawSignalAt = receivedAt;
  updateSyncConnectionIndicator();
  if (wasPlaying !== playing) {
    logDiagnosticEvent("Transport", `${playing ? "Play" : "Stop"} received from ${source}.`);
  }
  updateDiagnostics();
  if (activeDawInput) {
    isRecording = playing;
    hasStarted = true;
    dawTransportState.textContent = playing ? dawNeedsRelock ? "Relocking to DAW timecode…" : "Playing · tracker active" : "Stopped · tracker paused";
    if (playing && dawNeedsRelock) dawSyncStatus.textContent = "DAW Play received. Waiting for a fresh MTC position before stamping markers.";
    updateDisplay();
  }
}

function acceptMtcTimecode(hours, minutes, seconds, frames, rateCode, receivedAt = performance.now()) {
  if (lastMtcReceiptAt > 0) {
    const intervalMs = receivedAt - lastMtcReceiptAt;
    if (intervalMs > 0 && intervalMs <= 10_000) {
      mtcReceiptIntervals.push(intervalMs);
      if (mtcReceiptIntervals.length > 2000) mtcReceiptIntervals.shift();
    }
  }
  lastMtcReceiptAt = receivedAt;
  const priorRateId = detectedMtcRate?.id || null;
  detectedMtcRate = rateFromCode(rateCode);
  const rate = selectedFrameRate();
  if (!rate) return;
  const rawFrame = timecodeToFrameIndex(hours, minutes, seconds, frames, rate);
  const completedRelock = dawNeedsRelock;
  const nominal = rate.nominal || Math.round(rate.fps);
  const framesPerDay = nominal * 24 * 60 * 60 - (rate.dropFrame ? 2 * (1440 - 144) : 0);
  if (lastRawDawFrame !== null) {
    const previousPosition = lastRawDawFrame + dawDayOffset;
    const rawDifference = rawFrame - lastRawDawFrame;
    if (rawDifference < -framesPerDay / 2) dawDayOffset += framesPerDay;
    else if (rawDifference > framesPerDay / 2) dawDayOffset -= framesPerDay;
    const continuousDifference = rawFrame + dawDayOffset - previousPosition;
    if (Math.abs(continuousDifference) > 0) {
      const intervalMs = receivedAt - latestDawPositionAt;
      if (intervalMs >= 100 && intervalMs <= 2000) {
        const expectedFrames = intervalMs * rate.fps / 1000 * Math.sign(continuousDifference);
        const discrepancyFrames = continuousDifference - expectedFrames;
        if (Math.abs(discrepancyFrames) > 2.5) {
          mtcDiscontinuities.push({
            at: Date.now(),
            intervalMs: Math.round(intervalMs),
            expectedFrames: Number(expectedFrames.toFixed(2)),
            receivedFrames: continuousDifference,
            discrepancyFrames: Number(discrepancyFrames.toFixed(2))
          });
          if (mtcDiscontinuities.length > 200) mtcDiscontinuities.shift();
          if (receivedAt - lastMtcDiscontinuityLogAt > 2000) {
            lastMtcDiscontinuityLogAt = receivedAt;
            logDiagnosticEvent("MTC Timing", `Received position differed from expected movement by ${discrepancyFrames.toFixed(1)} frames over ${Math.round(intervalMs)} ms.`);
          }
        }
      }
      dawPlaybackDirection = Math.sign(continuousDifference);
      lastMtcMovementAt = receivedAt;
      // If no MMC transport has arrived (for example, the app connected mid-play),
      // moving timecode is a useful fallback. Stationary MTC alone does not
      // count as running because a DAW may continue sending while stopped.
      if (activeDawInput && (!hasReceivedMmcTransport || mtcTransportStale)) {
        const wasStopped = !dawTransportPlaying;
        if (wasStopped) resetMtcDriftRun();
        dawTransportPlaying = true;
        dawTransportSource = "MTC";
        isRecording = true;
        hasStarted = true;
        dawNeedsRelock = false;
        if (mtcTransportStale) {
          mtcTransportStale = false;
          logDiagnosticEvent("Transport", "MTC movement resumed after a signal gap; tracker transport recovered without requiring another MMC Play.");
        } else if (wasStopped) {
          logDiagnosticEvent("Transport", "Play inferred from advancing MTC.");
        }
        dawTransportState.textContent = "MTC moving · tracker active";
      }
    }
  }
  lastRawDawFrame = rawFrame;
  latestDawPosition = rawFrame + dawDayOffset;
  dawNeedsRelock = false;
  latestDawPositionAt = receivedAt;
  sampleMtcClockDrift(latestDawPosition, latestDawPositionAt, rate);
  lastDawSignalAt = latestDawPositionAt;
  if (!hasLoggedFirstTimecode) {
    hasLoggedFirstTimecode = true;
    logDiagnosticEvent("Timecode", "Complete MTC timecode received.");
  }
  if (detectedMtcRate?.id && detectedMtcRate.id !== priorRateId) {
    logDiagnosticEvent("Timecode", `Detected ${detectedMtcRate.label}.`);
  }
  dawSyncStatus.textContent = `Receiving ${getDawProfileName()} timecode at ${detectedMtcRate?.label || "unknown rate"}${isReaperProfile() ? "; Play/Stop inferred from MTC movement." : "."}`;
  if (completedRelock && dawTransportPlaying) {
    dawTransportState.textContent = "Playing · tracker active";
    logDiagnosticEvent("Timecode", "DAW transport re-locked to fresh MTC after Play.");
  }
  updateSyncConnectionIndicator();
  updateDawSyncDisplay();
  updateDisplay();
}

function handleMtcQuarterFrame(data, receivedAt = performance.now()) {
  const piece = data[1] & 0x7f;
  const index = (piece >> 4) & 0x07;
  const previousIndex = lastMtcPiece;
  lastMtcPiece = index;
  if (previousIndex !== null && index !== (previousIndex + 1) % 8 && index !== (previousIndex + 7) % 8) {
    mtcReceivedMask = 0;
  }
  mtcNibbles[index] = piece & 0x0f;
  mtcReceivedMask |= 1 << index;
  const isForwardComplete = index === 7 && previousIndex === 6;
  const isReverseComplete = index === 0 && previousIndex === 1;
  if (!(isForwardComplete || isReverseComplete)) return;
  if (mtcReceivedMask !== 0xff || mtcNibbles.some((value) => value === null)) return;
  // A complete MTC message contains eight nibbles; piece 7 also contains rate bits.
  const frame = mtcNibbles[0] | ((mtcNibbles[1] & 0x01) << 4);
  const seconds = mtcNibbles[2] | ((mtcNibbles[3] & 0x03) << 4);
  const minutes = mtcNibbles[4] | ((mtcNibbles[5] & 0x03) << 4);
  const hours = mtcNibbles[6] | ((mtcNibbles[7] & 0x01) << 4);
  const rateCode = (mtcNibbles[7] >> 1) & 0x03;
  acceptMtcTimecode(hours, minutes, seconds, frame, rateCode, receivedAt);
  mtcReceivedMask = 0;
}

function handleMmc(data, receivedAt = performance.now()) {
  if (data.length < 6 || data[0] !== 0xf0 || data[1] !== 0x7f || data[3] !== 0x06) return;
  const command = data[4];
  if (command === 0x02 || command === 0x03) {
    mtcTransportStale = false;
    const firstMmc = !hasReceivedMmcTransport;
    hasReceivedMmcTransport = true;
    updateSysexStatusIndicator();
    if (firstMmc) logDiagnosticEvent("MMC / SysEx", "MMC transport messages received; explicit Play/Stop is available.");
    setDawTransport(true, receivedAt);
  } else if (command === 0x01) {
    mtcTransportStale = false;
    const firstMmc = !hasReceivedMmcTransport;
    hasReceivedMmcTransport = true;
    updateSysexStatusIndicator();
    if (firstMmc) logDiagnosticEvent("MMC / SysEx", "MMC transport messages received; explicit Play/Stop is available.");
    setDawTransport(false, receivedAt);
  }
}

// CSV timecodes include milliseconds for more precise marker placement.
function formatCsvTimecode(milliseconds) {
  const roundedMilliseconds = Math.max(0, Math.round(milliseconds));
  const wholeSeconds = Math.floor(roundedMilliseconds / 1000);
  const fraction = roundedMilliseconds % 1000;
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;
  return `${[hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":")}.${String(fraction).padStart(3, "0")}`;
}

// Update the time readout and the recording indicators in both panels.
function updateDisplay() {
  const manualPosition = getCurrentManualTimecodePosition();
  const activeTimecodePosition = activeDawInput && latestDawPosition !== null
    ? getDawPosition()
    : manualPosition;
  const displayRate = activeTimecodePosition?.rate || localSessionFrameRate || getConfiguredFreeRunFrameRate();
  setClockReadout(activeTimecodePosition?.timecode || formatElapsedTimecode(getElapsedTime(), displayRate));
  updateTimecodeRateLabel(displayRate);
  takeNumberDisplay.textContent = sessionMode === "concert"
    ? concertPieceNumber ? String(concertPieceNumber) : "—"
    : String(nextTakeNumber);
  takeSuffixDisplay.textContent = sessionMode === "concert"
    ? concertMovementNumber ? `· ${toRomanNumeral(concertMovementNumber)}` : ""
    : falseTakeCount ? lettersForFalseTake(falseTakeCount) : "";
  document.body.classList.toggle("is-recording", isRecording);
  document.body.classList.toggle("daw-sync-active", Boolean(activeDawInput));
  document.body.classList.toggle("manual-timecode-active", Boolean(manualPosition));
  timerCard.classList.toggle("is-recording", isRecording);
  historyPanel.classList.toggle("is-recording", isRecording);
  recordButton.setAttribute("aria-pressed", String(isRecording));
  renderMainWakeLockStatus();

  statusText.textContent = isRecording ? "RECORDING" : hasStarted ? "STOPPED" : "READY";
  liveLabel.textContent = isRecording ? "● REC" : hasStarted ? "PAUSED" : "STANDBY";
  historyState.textContent = isRecording ? "RECORDING" : hasStarted ? "SESSION PAUSED" : "WAITING FOR RECORD";
  updateSessionStartTimeEditor();
  void syncScreenWakeLock();
}

// R toggles the local clock; a queued second-half segment starts on resume.
function toggleRecording() {
  if (activeDawInput) {
    showToast(`Transport is controlled by ${getDawProfileName()} while sync is connected`);
    return;
  }
  const actionAt = getCurrentActionTimestamp();
  if (isRecording) {
    cancelStopHold();
    elapsedBeforeRun = getElapsedTimeAt(actionAt);
    isRecording = false;
    renderActiveMarkerLog();
  } else {
    if (!localSessionFrameRate) localSessionFrameRate = getConfiguredFreeRunFrameRate();
    startPendingManualSegment();
    hasStarted = true;
    runStartedAt = actionAt;
    isRecording = true;
    renderActiveMarkerLog();
  }
  updateDisplay();
  scheduleSessionBackup();
}

// Stop only after a continuous three-second hold; releasing early cancels it.
function stopRecording() {
  if (!isRecording) return;
  elapsedBeforeRun = getElapsedTime();
  isRecording = false;
  renderActiveMarkerLog();
  updateDisplay();
  scheduleSessionBackup();
}

function removeManualTimecodeSegment(markerId) {
  if (!manualTimecodeSegments.has(markerId)) return;
  for (const marker of [...markerLogs.concert, ...markerLogs.recording]) {
    if (marker.timeSegmentId !== markerId) continue;
    marker.timeSegmentId = null;
    setMarkerManualPosition(marker, getMarkerManualPosition(marker));
  }
  manualTimecodeSegments.delete(markerId);
  if (pendingManualSegmentId === markerId) pendingManualSegmentId = null;
  if (currentManualSegmentId === markerId) currentManualSegmentId = null;
}

function startPendingManualSegment() {
  if (activeDawInput || pendingManualSegmentId === null) return;
  const segment = manualTimecodeSegments.get(pendingManualSegmentId);
  if (!segment) {
    pendingManualSegmentId = null;
    return;
  }
  if (segment.startElapsedMs === null) segment.startElapsedMs = elapsedBeforeRun;
  currentManualSegmentId = segment.markerId;
  pendingManualSegmentId = null;
  if (segment.startFrame !== null) applyManualSegmentTimecode(segment);
}

function clearStopHold() {
  window.clearTimeout(stopHoldTimeout);
  window.clearInterval(stopHoldInterval);
  stopHoldTimeout = null;
  stopHoldInterval = null;
  stopHoldSource = null;
  stopHoldStartedAt = 0;
  stopButton.classList.remove("is-stop-holding");
  stopButton.removeAttribute("aria-label");
  stopCountdown.hidden = true;
  stopCountdown.textContent = "";
}

function finishStopHold(source) {
  if (stopHoldSource !== source) return;
  const heldFor = performance.now() - stopHoldStartedAt;
  clearStopHold();
  if (heldFor >= STOP_HOLD_DURATION_MS && isRecording) {
    stopRecording();
    showToast("Recording stopped");
  }
}

function updateStopCountdown() {
  if (!stopHoldSource) return;
  const remaining = STOP_HOLD_DURATION_MS - (performance.now() - stopHoldStartedAt);
  if (remaining <= 0) {
    finishStopHold(stopHoldSource);
    return;
  }

  const secondsLeft = Math.ceil(remaining / 1000);
  const countdownText = String(secondsLeft);
  const accessibleCountdown = `Hold to Stop. ${secondsLeft} seconds remaining.`;
  if (stopCountdown.textContent !== countdownText) stopCountdown.textContent = countdownText;
  if (stopButton.getAttribute("aria-label") !== accessibleCountdown) {
    stopButton.setAttribute("aria-label", accessibleCountdown);
  }
}

function beginStopHold(source) {
  if (activeDawInput) {
    showToast(`Transport is controlled by ${getDawProfileName()} while sync is connected`);
    return;
  }
  if (!isRecording || stopHoldSource) return;
  stopHoldSource = source;
  stopHoldStartedAt = performance.now();
  stopButton.classList.add("is-stop-holding");
  stopCountdown.hidden = false;
  updateStopCountdown();
  stopHoldInterval = window.setInterval(updateStopCountdown, 80);
  stopHoldTimeout = window.setTimeout(() => finishStopHold(source), STOP_HOLD_DURATION_MS);
}

function cancelStopHold() {
  if (stopHoldSource) clearStopHold();
}

function handleWindowBlur() {
  cancelStopHold();
  clearBetaChord();
  cancelDeveloperLogoHold();
  heldMidiButtons.clear();
  activeMidiStopKeys.clear();
  keyboardStopCodes.clear();
}

const DEVELOPER_LOGO_HOLD_MS = 3000;

function cancelDeveloperLogoHold() {
  if (developerLogoHoldFrame) window.cancelAnimationFrame(developerLogoHoldFrame);
  developerLogoHoldFrame = 0;
  developerLogoHoldStartedAt = 0;
  developerLogoHoldSource = null;
  developerLogoTrigger.classList.remove("is-developer-holding");
}

function updateDeveloperLogoHold() {
  if (!developerLogoHoldSource) return;
  const elapsed = performance.now() - developerLogoHoldStartedAt;
  const progress = Math.min(1, elapsed / DEVELOPER_LOGO_HOLD_MS);
  if (progress >= 1) {
    cancelDeveloperLogoHold();
    if (!betaPanel.open) betaPanel.showModal();
    return;
  }
  developerLogoHoldFrame = window.requestAnimationFrame(updateDeveloperLogoHold);
}

function startDeveloperLogoHold(source) {
  if (betaPanel.open || developerLogoHoldSource) return;
  developerLogoHoldSource = source;
  developerLogoHoldStartedAt = performance.now();
  developerLogoTrigger.classList.add("is-developer-holding");
  developerLogoHoldFrame = window.requestAnimationFrame(updateDeveloperLogoHold);
}

function finishDeveloperLogoHold(source) {
  if (developerLogoHoldSource !== source) return;
  cancelDeveloperLogoHold();
}

function clearBetaChord() {
  if (betaChordHoldTimer !== null) window.clearTimeout(betaChordHoldTimer);
  betaChordHoldTimer = null;
  betaChordActive = false;
  betaChordKeys.clear();
}

function releaseBetaChordKey(key) {
  betaChordKeys.delete(key);
  if (betaChordActive || betaChordHoldTimer !== null) {
    if (betaChordHoldTimer !== null) window.clearTimeout(betaChordHoldTimer);
    betaChordHoldTimer = null;
    betaChordActive = false;
  }
}

function closeBetaPanel() {
  if (betaPanel.open) betaPanel.close();
}

// Add a timestamped row. Markers are allowed before, during, or after recording.
function addMarker(type, symbol, takeLabel = getCurrentMarkerLabel(), actionAt = getCurrentActionTimestamp()) {
  if (!canAddMarkerNow()) return false;
  const dawPosition = activeDawInput && latestDawPosition !== null ? getDawPosition(actionAt) : null;
  const localElapsedMs = activeDawInput ? null : getElapsedTimeAt(actionAt);
  const activeSegment = !activeDawInput && currentManualSegmentId !== null
    ? manualTimecodeSegments.get(currentManualSegmentId)
    : null;
  const manualPosition = activeDawInput ? null : getCurrentManualTimecodePosition(localElapsedMs);
  const clockPosition = dawPosition || manualPosition;
  // Each mode owns a separate history, but both use the same timecode clock.
  const marker = {
    id: nextMarkerId++,
    type,
    symbol,
    reference: takeLabel,
    clockSource: activeDawInput ? "daw" : manualPosition ? "manual" : "local",
    timeSegmentId: activeSegment?.markerId ?? null,
    sessionElapsedMs: localElapsedMs,
    segmentElapsedMs: activeSegment?.startElapsedMs !== null && activeSegment ? Math.max(0, localElapsedMs - activeSegment.startElapsedMs) : null,
    elapsedMs: clockPosition?.milliseconds ?? getElapsedTimeAt(actionAt),
    timelineFrame: clockPosition?.frameIndex ?? null,
    timecode: clockPosition?.timecode ?? null,
    frameRate: clockPosition?.rate?.label ?? null,
    frameRateCode: clockPosition?.rate?.code ?? null,
    frameRateId: clockPosition?.rate?.id ?? null,
    dropFrame: clockPosition?.rate?.dropFrame ?? false,
    inputSource: activeInputTimestamp?.source ?? "programmatic",
    inputEventToHandlerMs: Number.isFinite(activeInputTimestamp?.handlingDelayMs) ? activeInputTimestamp.handlingDelayMs : null,
    noiseBackdateMs: type === "Noise" ? Math.max(0, getCurrentActionTimestamp() - actionAt) : 0
  };
  const activeMarkers = markerLogs[sessionMode];
  activeMarkers.unshift(marker);

  // Add only the new row during a session so frequent markers stay efficient.
  if (activeMarkers.length === 1) markerList.replaceChildren();
  markerList.prepend(createMarkerRow(marker));
  scheduleSessionBackup();
  if (!sharePanel.hidden) updateSequoiaSizeEstimate();
  return marker;
}

function canAddMarkerNow() {
  if (!activeDawInput || !dawNeedsRelock) return true;
  showToast("Waiting for fresh DAW timecode before adding a marker");
  return false;
}

function createMarkerRow(marker) {
  const row = document.createElement("li");
  row.className = "marker-row";
  row.dataset.type = marker.type;

  const name = document.createElement("span");
  name.className = "marker-name";
  const markerSymbol = document.createElement("span");
  markerSymbol.className = "marker-symbol";
  markerSymbol.setAttribute("aria-hidden", "true");
  markerSymbol.textContent = marker.symbol;
  const markerLabel = document.createElement("span");
  markerLabel.textContent = formatMarkerType(marker.type);
  name.append(markerSymbol, markerLabel);

  const take = document.createElement("span");
  take.className = "marker-take-number";
  take.textContent = marker.reference;

  const timeButton = document.createElement("button");
  timeButton.type = "button";
  timeButton.className = "marker-time-edit";
  const markerRate = rateById(marker.frameRateId) || localSessionFrameRate || getConfiguredFreeRunFrameRate();
  const markerTime = document.createElement("time");
  markerTime.className = "marker-time";
  markerTime.textContent = marker.timecode || formatElapsedTimecode(marker.elapsedMs, markerRate);
  markerTime.dateTime = markerTime.textContent;
  timeButton.append(markerTime);
  timeButton.title = isRecording ? "Stop to edit this marker time" : "Edit marker timecode";
  timeButton.setAttribute("aria-label", `Edit ${formatMarkerType(marker.type)} timecode, ${markerTime.textContent}`);
  timeButton.addEventListener("click", () => beginMarkerTimeEdit(marker, row));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "marker-delete-button";
  deleteButton.textContent = "×";
  deleteButton.title = "Delete marker";
  deleteButton.setAttribute(
    "aria-label",
    `Delete ${formatMarkerType(marker.type)} marker at ${markerTime.textContent}`
  );
  deleteButton.addEventListener("click", () => deleteMarker(marker.id));
  row.append(name, take, timeButton, deleteButton);

  if (marker.type === "Intermission" && sessionMode === "concert" && !activeDawInput && hasStarted && !isRecording) {
    const segment = manualTimecodeSegments.get(marker.id);
    if (segment) row.append(createSecondHalfStartEditor(segment));
  }
  return row;
}

function beginMarkerTimeEdit(marker, row) {
  if (isRecording) {
    showToast("Stop to edit marker timecodes");
    return;
  }
  if (row.querySelector(".marker-time-editor")) return;
  const rate = rateById(marker.frameRateId) || (activeDawInput ? selectedFrameRate() : getLocalSessionFrameRate());
  const editor = document.createElement("form");
  editor.className = "marker-time-editor";
  editor.setAttribute("aria-label", "Edit marker timecode");
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.value = marker.timecode || formatElapsedTimecode(marker.elapsedMs, rate);
  input.setAttribute("aria-label", `Timecode at ${rate.label}`);
  const error = document.createElement("span");
  error.className = "marker-time-edit-error";
  error.setAttribute("role", "alert");
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "✓";
  save.setAttribute("aria-label", "Save marker timecode");
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "×";
  cancel.setAttribute("aria-label", "Cancel marker timecode edit");
  cancel.addEventListener("click", () => editor.remove());
  input.addEventListener("input", () => {
    const cursor = input.selectionStart ?? input.value.length;
    const digitsBeforeCursor = countTimecodeDigits(input.value.slice(0, cursor));
    input.value = formatManualTimecodeWhileTyping(input.value, rate);
    const nextCursor = caretAfterTimecodeDigits(input.value, digitsBeforeCursor);
    input.setSelectionRange(nextCursor, nextCursor);
    error.textContent = "";
  });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const normalized = normalizeManualTimecode(input.value, rate);
      const frameIndex = parseManualTimecode(normalized, rate);
      if (marker.clockSource === "daw") {
        marker.timelineFrame = frameIndex;
        marker.elapsedMs = frameIndex * 1000 / rate.fps;
        marker.timecode = frameIndexToTimecode(frameIndex, rate);
        marker.frameRate = rate.label;
        marker.frameRateId = rate.id;
        marker.frameRateCode = rate.code;
        marker.dropFrame = rate.dropFrame;
      } else {
        const segment = marker.timeSegmentId === null ? null : manualTimecodeSegments.get(marker.timeSegmentId);
        let elapsedMs;
        if (segment?.startFrame !== null && segment?.startFrame !== undefined && segment.startElapsedMs !== null) {
          const frameDelta = frameIndex - segment.startFrame;
          if (frameDelta < 0) throw new Error(`Time must be at or after the second-half start (${segment.startTimecode}).`);
          elapsedMs = segment.startElapsedMs + frameDelta * 1000 / rate.fps + 0.01;
        } else if (sessionStartFrame !== null) {
          if (frameIndex < sessionStartFrame) throw new Error("Time must be at or after the session start timecode.");
          elapsedMs = (frameIndex - sessionStartFrame) * 1000 / rate.fps + 0.01;
        } else {
          elapsedMs = frameIndex * 1000 / rate.fps + 0.01;
        }
        marker.sessionElapsedMs = elapsedMs;
        marker.elapsedMs = elapsedMs;
        recalculateManualTimecodes();
      }
      recalculateRecordingMarkers();
      recalculateConcertMarkers();
      renderActiveMarkerLog();
      updateDisplay();
      scheduleSessionBackup();
      if (!sharePanel.hidden) updateSequoiaSizeEstimate();
      showToast("Marker timecode updated");
    } catch (validationError) {
      error.textContent = validationError.message;
      input.focus();
    }
  });
  editor.append(input, save, cancel, error);
  row.append(editor);
  input.focus();
  input.select();
}

function createSecondHalfStartEditor(segment) {
  const editor = document.createElement("div");
  editor.className = "second-half-start-editor";

  const copy = document.createElement("div");
  copy.className = "second-half-start-copy";
  const title = document.createElement("strong");
  title.textContent = "Second Half Start Timecode";
  const detail = document.createElement("span");
  detail.id = `second-half-start-hint-${segment.markerId}`;
  detail.textContent = segment.startTimecode
    ? `Offset applied at ${segment.startTimecode} · ${segment.rate.label} · short fields zero-pad`
    : segment.startElapsedMs === null
      ? `Enter HHMMSSFF · separators appear automatically · ${segment.rate.label}`
      : `Enter HHMMSSFF · separators appear automatically · short fields zero-pad`;
  copy.append(title, detail);

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "HHMMSSFF";
  input.value = segment.startTimecode;
  input.setAttribute("aria-label", `Second Half Start timecode at ${segment.rate.label}`);
  input.setAttribute("aria-describedby", detail.id);
  input.title = "Enter digits in HHMMSSFF order; separators appear automatically. Short fields are padded with leading zeroes.";
  input.addEventListener("input", () => {
    const cursor = input.selectionStart ?? input.value.length;
    const digitsBeforeCursor = countTimecodeDigits(input.value.slice(0, cursor));
    input.value = formatManualTimecodeWhileTyping(input.value, segment.rate);
    const nextCursor = caretAfterTimecodeDigits(input.value, digitsBeforeCursor);
    input.setSelectionRange(nextCursor, nextCursor);
  });
  input.addEventListener("blur", () => {
    if (!input.value.trim()) return;
    try {
      input.value = normalizeManualTimecode(input.value, segment.rate);
    } catch {
      // Leave invalid text in place so the Apply action can explain the issue.
    }
  });

  const error = document.createElement("span");
  error.className = "second-half-start-error";
  error.setAttribute("role", "status");
  error.hidden = true;

  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "second-half-start-apply";
  apply.textContent = segment.startFrame === null ? "Set Start" : "Apply Offset";
  apply.addEventListener("click", () => saveSecondHalfStartTimecode(segment.markerId, input, error));

  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "second-half-start-clear";
  clear.textContent = "Clear";
  clear.hidden = segment.startFrame === null;
  clear.addEventListener("click", () => clearSecondHalfStartTimecode(segment.markerId));

  editor.append(copy, input, apply, clear, error);
  return editor;
}

function saveSecondHalfStartTimecode(markerId, input, error) {
  const segment = manualTimecodeSegments.get(markerId);
  if (!segment) return;
  try {
    input.value = normalizeManualTimecode(input.value, segment.rate);
    segment.startFrame = parseManualTimecode(input.value, segment.rate);
    segment.startTimecode = frameIndexToTimecode(segment.startFrame, segment.rate);
    retimeUndo = null;
    error.hidden = true;
    error.textContent = "";
    if (segment.startElapsedMs !== null) applyManualSegmentTimecode(segment);
    else renderActiveMarkerLog();
    showToast(segment.startElapsedMs === null ? "Second-half timecode saved for the next Record start" : "Second-half marker offset updated");
    logDiagnosticEvent("Clock Anchor", `Second-half start set to ${segment.startTimecode} (${segment.rate.label}).`);
    scheduleSessionBackup();
  } catch (validationError) {
    error.textContent = validationError.message;
    error.hidden = false;
    input.focus();
  }
}

function clearSecondHalfStartTimecode(markerId) {
  const segment = manualTimecodeSegments.get(markerId);
  if (!segment) return;
  segment.startFrame = null;
  segment.startTimecode = "";
  retimeUndo = null;
  if (segment.startElapsedMs !== null) applyManualSegmentTimecode(segment);
  else renderActiveMarkerLog();
  showToast("Second-half offset cleared; local elapsed time restored");
  logDiagnosticEvent("Clock Anchor", "Second-half timecode offset cleared.");
  scheduleSessionBackup();
}

function renderActiveMarkerLog() {
  const markers = markerLogs[sessionMode];
  markerList.replaceChildren();
  if (markers.length === 0) {
    markerList.append(emptyState);
    return;
  }

  const rows = document.createDocumentFragment();
  for (const marker of markers) rows.append(createMarkerRow(marker));
  markerList.append(rows);
}

// A successful take closes the current take number and moves the counter on.
function markTake() {
  if (!canAddMarkerNow()) return;
  addMarker("Take", "+", getCurrentTakeLabel());
  nextTakeNumber += 1;
  falseTakeCount = 0;
  updateDisplay();
  scheduleSessionBackup();
}

// Each false take gets the next letter: 1a, 1b... then 1aa, 1ab...
function markFalseTake() {
  if (!canAddMarkerNow()) return;
  // False takes only advance the letter suffix; the whole take number stays put.
  falseTakeCount += 1;
  const label = getCurrentTakeLabel();
  addMarker("False take", "×", label);
  updateDisplay();
  scheduleSessionBackup();
}

// Concert actions use a piece number and a Roman numeral movement label.
function markNewPiece() {
  if (!canAddMarkerNow()) return;
  concertPieceNumber += 1;
  concertMovementNumber = 0;
  addMarker("New piece", "♬", String(concertPieceNumber));
  updateDisplay();
}

function markMovement() {
  if (!canAddMarkerNow()) return;
  if (concertPieceNumber === 0) concertPieceNumber = 1;
  concertMovementNumber += 1;
  addMarker("Movement", "↳", getConcertMarkerLabel());
  updateDisplay();
}

function skipConcertNumber(kind) {
  if (!canAddMarkerNow()) return;
  if (kind === "piece") {
    concertPieceNumber += 1;
    concertMovementNumber = 0;
  } else {
    if (concertPieceNumber === 0) concertPieceNumber = 1;
    concertMovementNumber += 1;
  }
  // Keep numbering skips as private sequence events so recalculation and
  // session recovery preserve the gap without creating a marker or export row.
  concertSkipEvents.push({ id: nextMarkerId++, kind });
  updateDisplay();
  scheduleSessionBackup();
  showToast(kind === "piece" ? `Skipped Piece ${concertPieceNumber} · no marker added` : "Skipped movement · no marker added");
}

function bindLongPressMarkerAction(button, action, skipAction) {
  let holdTimer = null;
  let longPressDidSkip = false;
  const clearHold = (cancelSkip = false) => {
    window.clearTimeout(holdTimer);
    holdTimer = null;
    button.classList.remove("long-pressing");
    if (cancelSkip) longPressDidSkip = false;
  };

  button.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    clearHold(true);
    button.classList.add("long-pressing");
    try { button.setPointerCapture(event.pointerId); } catch { /* Capture is optional. */ }
    holdTimer = window.setTimeout(() => {
      holdTimer = null;
      longPressDidSkip = true;
      button.classList.remove("long-pressing");
      button.classList.add("long-press-complete");
      window.setTimeout(() => button.classList.remove("long-press-complete"), 350);
      skipAction();
    }, 2000);
  });
  button.addEventListener("pointerup", () => clearHold());
  button.addEventListener("pointercancel", () => clearHold(true));
  button.addEventListener("lostpointercapture", () => clearHold());
  button.addEventListener("contextmenu", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    if (longPressDidSkip) {
      longPressDidSkip = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    runWithInputTimestamp(event, getUiInputSource(event), action);
  });
}

function markIntermission() {
  if (!canAddMarkerNow()) return;
  const marker = addMarker("Intermission", "Ⅱ", getConcertMarkerLabel());
  if (!marker || activeDawInput) return;
  const rate = getLocalSessionFrameRate();
  manualTimecodeSegments.set(marker.id, {
    markerId: marker.id,
    rate,
    startElapsedMs: null,
    startFrame: null,
    startTimecode: ""
  });
  pendingManualSegmentId = marker.id;
  renderActiveMarkerLog();
}

function markNoise() {
  if (!canAddMarkerNow()) return;
  const adjustedActionTime = getCurrentActionTimestamp() - getNoiseMarkerDelayMs();
  addMarker("Noise", "≈", getCurrentMarkerLabel(), adjustedActionTime);
}

// Change the visible controls, history heading, shortcut list, and controller learn rows.
function updateSessionModeUi() {
  const isConcertMode = sessionMode === "concert";

  modeToggleButton.textContent = isConcertMode ? "Live Concert" : "Recording Session";
  modeToggleButton.setAttribute("aria-label", `Switch to ${isConcertMode ? "Recording Session" : "Live Concert"} mode`);
  sessionModeLabel.textContent = isConcertMode ? "LIVE CONCERT" : "CLASSICAL RECORDING SESSION";
  sessionTitle.textContent = isConcertMode ? "Live Concert Tracker" : "Take Tracker";
  takeCounter.setAttribute("aria-label", isConcertMode ? "Current piece and movement" : "Current take number");
  counterLabel.textContent = isConcertMode ? "CURRENT PIECE" : "CURRENT TAKE";
  markerReferenceHeading.textContent = isConcertMode ? "PIECE / MOVEMENT" : "TAKE";
  document.querySelector("#take-button").hidden = isConcertMode;
  document.querySelector("#false-button").hidden = isConcertMode;
  document.querySelector("#piece-button").hidden = !isConcertMode;
  document.querySelector("#movement-button").hidden = !isConcertMode;
  document.querySelector("#intermission-button").hidden = !isConcertMode;
  document.body.classList.toggle("live-concert-mode", isConcertMode);
  document.querySelectorAll("[data-mode-action]").forEach((row) => {
    row.hidden = row.dataset.modeAction !== sessionMode;
  });

  if (learningMidiAction && !isControllerActionAvailable(learningMidiAction)) cancelMidiLearning();
  if (learningKeyboardAction && !isControllerActionAvailable(learningKeyboardAction)) cancelKeyboardLearning();
  shareModeNote.textContent = `${isConcertMode ? "Live Concert" : "Recording Session"} markers`;
  if (!sharePanel.hidden) {
    shareToggleButton.setAttribute("aria-expanded", "true");
  }
  renderActiveMarkerLog();
  updateDisplay();
}

function toggleSessionMode() {
  sessionMode = sessionMode === "recording" ? "concert" : "recording";
  updateSessionModeUi();
  scheduleSessionBackup();
  if (!sharePanel.hidden) updateSequoiaSizeEstimate();
}

function getSavedThemePreference() {
  let cookieTheme = null;
  try {
    const cookie = document.cookie.split("; ").find((entry) => entry.startsWith("takeTrackerTheme="));
    const value = cookie?.slice("takeTrackerTheme=".length);
    if (value === "light" || value === "dark") cookieTheme = value;
  } catch { /* Browser storage may be restricted. */ }
  let storedTheme = null;
  try {
    const value = localStorage.getItem("takeTrackerTheme");
    if (value === "light" || value === "dark") storedTheme = value;
  } catch { /* Use a legacy cookie if browser storage is restricted. */ }
  if (cookieTheme) {
    try {
      localStorage.setItem("takeTrackerTheme", cookieTheme);
      document.cookie = "takeTrackerTheme=; Max-Age=0; Path=/; SameSite=Lax";
    } catch { /* The legacy cookie still supplies the theme for this load. */ }
    return cookieTheme;
  }
  return storedTheme;
}

let sessionBackupTimeout = null;
let sessionSaveWarningShown = false;
const sessionStorageWriteSamples = [];
const sessionStorageAnomalies = [];
let slowSessionStorageWriteCount = 0;
let failedSessionStorageWriteCount = 0;
let latestSessionStorageAnomaly = null;
let lastSlowSaveLogAt = -Infinity;
const SESSION_SAVE_SAMPLE_LIMIT = 100;
const SESSION_SAVE_SLOW_THRESHOLD_MS = 50;

// Keep a small rolling window for performance stats and session-long anomaly counts.
function recordSessionStorageWrite(startedAt, succeeded) {
  const durationMs = Math.max(0, performance.now() - startedAt);
  sessionStorageWriteSamples.push({ durationMs, succeeded });
  if (sessionStorageWriteSamples.length > SESSION_SAVE_SAMPLE_LIMIT) sessionStorageWriteSamples.shift();

  const isSlow = durationMs >= SESSION_SAVE_SLOW_THRESHOLD_MS;
  if (isSlow) slowSessionStorageWriteCount += 1;
  if (!succeeded) failedSessionStorageWriteCount += 1;
  if (isSlow || !succeeded) {
    latestSessionStorageAnomaly = {
      at: Date.now(),
      durationMs,
      kind: !succeeded ? "failed save" : "slow save"
    };
    sessionStorageAnomalies.push({ ...latestSessionStorageAnomaly });
    if (sessionStorageAnomalies.length > 50) sessionStorageAnomalies.shift();
    // Avoid flooding the event log when repeated slow writes happen each second.
    if (isSlow && performance.now() - lastSlowSaveLogAt >= 30_000) {
      lastSlowSaveLogAt = performance.now();
      logDiagnosticEvent("Session Storage", `Slow save: ${Math.round(durationMs)} ms.`);
    }
  }
  if (betaPanel.open) updateDiagnostics();
}

function getSessionStorageWriteSummary() {
  if (!sessionStorageWriteSamples.length) return "No saves measured yet";
  const durations = sessionStorageWriteSamples.map((sample) => sample.durationMs).sort((a, b) => a - b);
  const average = durations.reduce((sum, value) => sum + value, 0) / durations.length;
  const p95 = durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)];
  const maximum = durations[durations.length - 1];
  return `${durations.length} saves · avg ${average.toFixed(1)} · p95/max ${p95.toFixed(1)}/${maximum.toFixed(1)} ms`;
}

function getSessionStorageAnomalySummary() {
  const latest = latestSessionStorageAnomaly;
  const counts = `${slowSessionStorageWriteCount} slow (≥${SESSION_SAVE_SLOW_THRESHOLD_MS} ms) · ${failedSessionStorageWriteCount} failed`;
  if (!latest) return `This page load: ${counts} · no anomalies recorded.`;
  const time = new Date(latest.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `This page load: ${counts} · latest ${latest.kind}, ${latest.durationMs.toFixed(1)} ms at ${time}. Counts stay until reload.`;
}

function scheduleSessionBackup() {
  window.clearTimeout(sessionBackupTimeout);
  sessionBackupTimeout = window.setTimeout(saveSessionBackup, 150);
}

function createSessionMemoryId() {
  return window.crypto?.randomUUID?.() || `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createSessionSnapshot(savedAt = Date.now(), includeRecoveryCheckpoint = true) {
  // Keep saved elapsed time and the sleep-recovery checkpoint on one sample.
  // Hidden-tab autosaves then cannot count elapsed time twice after a reload.
  const performanceAt = performance.now();
  const checkpointWallAt = Date.now();
  const isBackgroundFreeRun = isRecording && !activeDawInput;
  if (isBackgroundFreeRun && includeRecoveryCheckpoint) {
    backgroundClockCheckpoint = { performanceAt, wallAt: checkpointWallAt, wasRunning: true };
  }
  return {
    version: 2,
    savedAt,
    expiresAt: savedAt + SESSION_BACKUP_TTL_MS,
    sessionMode,
    sessionName: sessionNameInput.value.slice(0, 80),
    hasStarted,
    // Save the current reading, then always restore paused after a reload.
    elapsedMs: getElapsedTimeAt(performanceAt),
    markerLogs,
    concertSkipEvents,
    retimeUndo,
    nextMarkerId,
    lastBackgroundClockRecoveryMs,
    backgroundClockRecoveryCount,
    backgroundClockCheckpoint: isBackgroundFreeRun && includeRecoveryCheckpoint
      ? { wallAt: checkpointWallAt, wasRunning: true }
      : !includeRecoveryCheckpoint
        ? null
      : backgroundClockCheckpoint?.wasRunning
        ? { wallAt: backgroundClockCheckpoint.wallAt, wasRunning: true }
        : null,
    localSessionFrameRateId: localSessionFrameRate?.id ?? null,
    sessionStartFrame,
    sessionStartTimecode,
    manualSegments: [...manualTimecodeSegments.values()].map((segment) => ({
      ...segment,
      rateId: segment.rate?.id ?? null,
      rate: undefined
    })),
    currentManualSegmentId,
    pendingManualSegmentId
  };
}

function sessionMemoryLabel(memory, duplicateIndex = 0) {
  const name = String(memory.name ?? "").trim() || "Untitled Session";
  const date = new Date(memory.updatedAt || Date.now());
  const stamp = date.toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const suffix = ` · ${stamp}${duplicateIndex ? ` (${duplicateIndex + 1})` : ""}`;
  return `${name.slice(0, Math.max(1, 80 - suffix.length))}${suffix}`;
}

function updateSessionMemoryActionButton() {
  const hasSavedNamedSessionOpen = activeSessionIsCommitted && Boolean(sessionNameInput.value.trim());
  newSessionButton.textContent = hasSavedNamedSessionOpen ? "New Session" : "Save Session";
  newSessionButton.title = hasSavedNamedSessionOpen
    ? "Keep this named session and start a blank one"
    : "Save the current session on this device";
  newSessionButton.setAttribute("aria-label", newSessionButton.title);
}

// Editing a saved name creates a separate working copy instead of renaming over it.
function forkActiveSessionBeforeRename(nextName) {
  if (!activeSessionIsCommitted) return;
  const current = sessionMemories.find((memory) => memory.id === activeMemoryId);
  const currentName = String(current?.name ?? "").trim();
  const requestedName = String(nextName ?? "").trim();
  if (!current || !currentName || currentName === requestedName) return;

  const savedAt = Date.now();
  const preservedSnapshot = createSessionSnapshot(savedAt);
  preservedSnapshot.sessionName = current.name;
  sessionMemories = sessionMemories.map((memory) => memory.id === current.id
    ? { ...memory, name: current.name, updatedAt: savedAt, expiresAt: savedAt + SESSION_BACKUP_TTL_MS, snapshot: preservedSnapshot }
    : memory);
  forkedFromSessionId = current.id;
  activeMemoryId = createSessionMemoryId();
  activeMemoryBaseUpdatedAt = 0;
  activeSessionIsCommitted = false;
}

function renderSessionMemorySelector() {
  const fragment = document.createDocumentFragment();
  const memories = sessionMemories.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  const labelCounts = new Map();
  for (const memory of memories) {
    const option = document.createElement("option");
    const baseLabel = sessionMemoryLabel(memory);
    const duplicateIndex = labelCounts.get(baseLabel) || 0;
    labelCounts.set(baseLabel, duplicateIndex + 1);
    const label = duplicateIndex ? sessionMemoryLabel(memory, duplicateIndex) : baseLabel;
    option.value = label;
    option.label = label;
    option.dataset.memoryId = memory.id;
    if (memory.id === activeMemoryId) option.dataset.active = "true";
    fragment.append(option);
  }
  savedSessionsList.replaceChildren(fragment);
  updateSessionMemoryActionButton();
}

function saveSessionBackup() {
  const savedAt = Date.now();
  const storageWriteStartedAt = performance.now();
  if (!activeMemoryId) activeMemoryId = createSessionMemoryId();
  const snapshot = createSessionSnapshot(savedAt);
  const name = sessionNameInput.value.slice(0, 80);
  let diskSessions = [];
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_COLLECTION_KEY) || "null");
    diskSessions = Array.isArray(stored?.sessions)
      ? stored.sessions.filter((memory) => memory && typeof memory.id === "string" && Number.isFinite(memory.expiresAt) && memory.expiresAt > savedAt)
      : [];
  } catch { /* Browser storage can be unavailable; retain the in-memory list. */ }

  // A second tab can update the same saved session. Fork this tab's live state
  // so saving never silently replaces the other tab's newer snapshot.
  const newerRemoteCopy = diskSessions.find((memory) => memory.id === activeMemoryId && memory.updatedAt > activeMemoryBaseUpdatedAt);
  if (newerRemoteCopy) {
    activeMemoryId = createSessionMemoryId();
    activeMemoryBaseUpdatedAt = 0;
    activeSessionIsCommitted = false;
    forkedFromSessionId = null;
    logDiagnosticEvent("Session storage", "Another tab changed this session; this tab was saved as a separate copy.");
    showToast("Session changed in another tab · saved this copy separately");
  }
  const mergedById = new Map();
  for (const memory of [...diskSessions, ...sessionMemories]) {
    const previous = mergedById.get(memory.id);
    if (!previous || Number(memory.updatedAt) >= Number(previous.updatedAt)) mergedById.set(memory.id, memory);
  }
  sessionMemories = [...mergedById.values()].filter((memory) => memory.id !== activeMemoryId);
  sessionMemories.push({
    id: activeMemoryId,
    name,
    updatedAt: savedAt,
    expiresAt: savedAt + SESSION_BACKUP_TTL_MS,
    snapshot
  });

  try {
    localStorage.setItem(SESSION_COLLECTION_KEY, JSON.stringify({ version: 1, activeSessionId: activeMemoryId, sessions: sessionMemories }));
    recordSessionStorageWrite(storageWriteStartedAt, true);
    activeMemoryBaseUpdatedAt = savedAt;
    localStorage.removeItem(SESSION_BACKUP_KEY);
    sessionSaveWarningShown = false;
  } catch {
    recordSessionStorageWrite(storageWriteStartedAt, false);
    // Preserve the previous on-disk collection and tell the operator that the
    // latest changes are only in memory until browser storage is available.
    if (!sessionSaveWarningShown) {
      sessionSaveWarningShown = true;
      logDiagnosticEvent("Session storage", "Could not save session memories to browser storage. The latest changes are only in memory until storage is available.");
      showToast("Session save failed · browser storage may be full");
    }
  }
  renderSessionMemorySelector();
}

function applySessionSnapshot(backup) {
  if (!backup || ![1, 2].includes(backup.version)) return false;
  const restoreMarkers = (markers) => Array.isArray(markers)
    ? markers.filter((marker) => marker && Number.isFinite(marker.id) && typeof marker.type === "string")
      .map((marker) => ({
        ...marker,
        reference: String(marker.reference ?? "—"),
        elapsedMs: Number.isFinite(marker.elapsedMs) ? marker.elapsedMs : 0
      }))
    : [];

  markerLogs.recording = restoreMarkers(backup.markerLogs?.recording);
  markerLogs.concert = restoreMarkers(backup.markerLogs?.concert);
  concertSkipEvents.splice(0, concertSkipEvents.length, ...(Array.isArray(backup.concertSkipEvents)
    ? backup.concertSkipEvents.filter((event) => event && Number.isFinite(event.id) && ["piece", "movement"].includes(event.kind))
    : []));
  retimeUndo = backup.retimeUndo && typeof backup.retimeUndo === "object" && rateById(backup.retimeUndo.rateId)
    ? backup.retimeUndo
    : null;
  lastBackgroundClockRecoveryMs = Number.isFinite(backup.lastBackgroundClockRecoveryMs) ? Math.max(0, backup.lastBackgroundClockRecoveryMs) : 0;
  backgroundClockRecoveryCount = Number.isFinite(backup.backgroundClockRecoveryCount) ? Math.max(0, backup.backgroundClockRecoveryCount) : 0;
  renderClockRecoveryStatus();
  sessionMode = backup.sessionMode === "recording" ? "recording" : "concert";
  sessionNameInput.value = typeof backup.sessionName === "string" ? backup.sessionName.slice(0, 80) : "";
  hasStarted = Boolean(backup.hasStarted);
  isRecording = false;
  elapsedBeforeRun = Number.isFinite(backup.elapsedMs) ? Math.max(0, backup.elapsedMs) : 0;
  runStartedAt = 0;
  const savedBackgroundCheckpoint = backup.backgroundClockCheckpoint;
  if (savedBackgroundCheckpoint?.wasRunning && Number.isFinite(savedBackgroundCheckpoint.wallAt)) {
    const recoveredMs = Date.now() - savedBackgroundCheckpoint.wallAt;
    if (recoveredMs > 20 && recoveredMs <= SESSION_BACKUP_TTL_MS) {
      elapsedBeforeRun += recoveredMs;
      lastBackgroundClockRecoveryMs = recoveredMs;
      backgroundClockRecoveryCount += 1;
      logDiagnosticEvent("Clock Recovery", `Added about ${(recoveredMs / 1000).toFixed(2)} seconds from system time after restoring a backgrounded session; verify against the DAW.`);
      showToast("Clock recovered after background suspension · verify against DAW");
    } else if (recoveredMs < -20) {
      logDiagnosticEvent("Clock Recovery", "System wall time moved backward since the background checkpoint; no negative correction was applied.");
    }
  }
  renderClockRecoveryStatus();
  manualTimecodeSegments.clear();
  for (const savedSegment of Array.isArray(backup.manualSegments) ? backup.manualSegments : []) {
    if (!savedSegment || typeof savedSegment !== "object") continue;
    const rate = rateById(savedSegment.rateId);
    if (!rate || !Number.isFinite(savedSegment.markerId)) continue;
    manualTimecodeSegments.set(savedSegment.markerId, {
      markerId: savedSegment.markerId,
      rate,
      startElapsedMs: Number.isFinite(savedSegment.startElapsedMs) ? savedSegment.startElapsedMs : null,
      startFrame: Number.isFinite(savedSegment.startFrame) ? savedSegment.startFrame : null,
      startTimecode: typeof savedSegment.startTimecode === "string" ? savedSegment.startTimecode : ""
    });
  }
  localSessionFrameRate = rateById(backup.localSessionFrameRateId);
  sessionStartFrame = Number.isFinite(backup.sessionStartFrame) ? backup.sessionStartFrame : null;
  sessionStartTimecode = typeof backup.sessionStartTimecode === "string" ? backup.sessionStartTimecode : "";
  currentManualSegmentId = Number.isFinite(backup.currentManualSegmentId) ? backup.currentManualSegmentId : null;
  pendingManualSegmentId = Number.isFinite(backup.pendingManualSegmentId) ? backup.pendingManualSegmentId : null;
  const markerIds = [...markerLogs.recording, ...markerLogs.concert, ...concertSkipEvents].map((item) => item.id);
  nextMarkerId = Math.max(Number.isFinite(backup.nextMarkerId) ? backup.nextMarkerId : 1, ...markerIds.map((id) => id + 1));
  recalculateRecordingMarkers();
  recalculateConcertMarkers();
  return true;
}

function restoreSessionBackup() {
  const now = Date.now();
  let collection;
  try {
    collection = JSON.parse(localStorage.getItem(SESSION_COLLECTION_KEY) || "null");
  } catch {
    collection = null;
  }
  sessionMemories = Array.isArray(collection?.sessions)
    ? collection.sessions.filter((memory) => memory && typeof memory.id === "string" && Number.isFinite(memory.expiresAt) && memory.expiresAt > now && [1, 2].includes(memory.snapshot?.version))
    : [];

  if (!sessionMemories.length) {
    let legacyBackup;
    try { legacyBackup = JSON.parse(localStorage.getItem(SESSION_BACKUP_KEY) || "null"); } catch { legacyBackup = null; }
    if (legacyBackup && Number.isFinite(legacyBackup.expiresAt) && legacyBackup.expiresAt > now) {
      activeMemoryId = createSessionMemoryId();
      sessionMemories = [{
        id: activeMemoryId,
        name: typeof legacyBackup.sessionName === "string" ? legacyBackup.sessionName : "",
        updatedAt: legacyBackup.savedAt || now,
        expiresAt: now + SESSION_BACKUP_TTL_MS,
        snapshot: legacyBackup
      }];
    }
  }

  if (!sessionMemories.length) {
    activeMemoryId = createSessionMemoryId();
    activeMemoryBaseUpdatedAt = 0;
    activeSessionIsCommitted = false;
    forkedFromSessionId = null;
    sessionMemories = [{ id: activeMemoryId, name: "", updatedAt: now, expiresAt: now + SESSION_BACKUP_TTL_MS, snapshot: null }];
    renderSessionMemorySelector();
    return false;
  }

  activeMemoryId = sessionMemories.some((memory) => memory.id === collection?.activeSessionId)
    ? collection.activeSessionId
    : sessionMemories[0].id;
  const activeMemory = sessionMemories.find((memory) => memory.id === activeMemoryId);
  activeMemoryBaseUpdatedAt = Number(activeMemory?.updatedAt) || 0;
  activeSessionIsCommitted = Boolean(String(activeMemory?.name ?? "").trim());
  forkedFromSessionId = null;
  const restored = applySessionSnapshot(activeMemory.snapshot);
  renderSessionMemorySelector();
  return restored;
}

// Keep the saved-session picker current across tabs. A conflicting active
// session is forked by saveSessionBackup() before the next write.
window.addEventListener("storage", (event) => {
  if (event.key !== SESSION_COLLECTION_KEY || !event.newValue) return;
  try {
    const collection = JSON.parse(event.newValue);
    if (!Array.isArray(collection?.sessions)) return;
    const remoteActive = collection.sessions.find((memory) => memory.id === activeMemoryId);
    if (remoteActive && remoteActive.updatedAt > activeMemoryBaseUpdatedAt) {
      logDiagnosticEvent("Session storage", "Another open tab updated this session. The next save from this tab will be preserved as a separate copy.");
      showToast("Session updated in another tab · this tab will save a separate copy");
    }
    const merged = new Map();
    for (const memory of [...sessionMemories, ...collection.sessions]) {
      if (!memory || typeof memory.id !== "string") continue;
      const previous = merged.get(memory.id);
      if (!previous || Number(memory.updatedAt) >= Number(previous.updatedAt)) merged.set(memory.id, memory);
    }
    sessionMemories = [...merged.values()];
    renderSessionMemorySelector();
  } catch {
    logDiagnosticEvent("Session storage", "Another tab wrote session data that could not be read as a saved-session collection.");
  }
});

function createNewSessionMemory() {
  saveSessionBackup();
  activeMemoryId = createSessionMemoryId();
  activeMemoryBaseUpdatedAt = 0;
  activeSessionIsCommitted = false;
  forkedFromSessionId = null;
  resetSession();
  saveSessionBackup();
  renderSessionMemorySelector();
  sessionNameInput.focus();
  showToast("New session started · previous session saved");
}

function saveCurrentSessionMemory() {
  saveSessionBackup();
  if (sessionNameInput.value.trim()) activeSessionIsCommitted = true;
  forkedFromSessionId = null;
  renderSessionMemorySelector();
  showToast(sessionNameInput.value.trim()
    ? `Session saved · ${sessionNameInput.value.trim()}`
    : "Session saved on this device");
}

function switchSessionMemory(memoryId) {
  const target = sessionMemories.find((memory) => memory.id === memoryId);
  if (!target) return;
  if (target.id === activeMemoryId) {
    sessionNameInput.value = String(target.name ?? "");
    activeSessionIsCommitted = Boolean(String(target.name ?? "").trim());
    forkedFromSessionId = null;
    updateSessionMemoryActionButton();
    return;
  }
  saveSessionBackup();
  cancelStopHold();
  isRecording = false;
  void syncScreenWakeLock();
  activeMemoryId = target.id;
  activeMemoryBaseUpdatedAt = Number(target.updatedAt) || 0;
  activeSessionIsCommitted = Boolean(String(target.name ?? "").trim());
  forkedFromSessionId = null;
  if (!applySessionSnapshot(target.snapshot)) {
    resetSession();
    sessionNameInput.value = target.name;
    activeSessionIsCommitted = Boolean(String(target.name ?? "").trim());
  }
  // Session switching changes the local markers, but DAW transport is global.
  // Reflect its current state without waiting for another MMC Play message.
  isRecording = Boolean(activeDawInput && dawTransportPlaying);
  if (activeDawInput) {
    hasStarted = true;
    dawTransportState.textContent = isRecording ? "Playing · tracker active" : "Stopped · tracker paused";
  }
  updateSessionModeUi();
  renderSessionMemorySelector();
  scheduleSessionBackup();
  showToast(`Session loaded · ${sessionNameInput.value.trim() || "Untitled Session"}`);
}

window.addEventListener("pagehide", () => {
  if (backgroundClockCheckpoint) reconcileBackgroundClock();
  if (isRecording && !activeDawInput) {
    elapsedBeforeRun = getElapsedTime();
    isRecording = false;
    cancelStopHold();
  } else if (isRecording && activeDawInput && latestDawPosition !== null) {
    elapsedBeforeRun = getDawPosition().milliseconds;
    isRecording = false;
  }
  void syncScreenWakeLock();
  saveSessionBackup();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    reconcileBackgroundClock();
    if (!screenWakeLock && screenWakeLockState !== "unsupported") screenWakeLockState = "idle";
    updateDisplay();
  } else {
    backgroundClockCheckpoint = isRecording && !activeDawInput
      ? { performanceAt: performance.now(), wallAt: Date.now(), wasRunning: true }
      : null;
    if (isRecording && !activeDawInput) saveSessionBackup();
    void syncScreenWakeLock();
    updateDiagnostics();
  }
});

// Some iPad browsers require a user gesture before granting a wake lock.
function retryScreenWakeLockOnUserInput(event) {
  if (!event.isTrusted || document.visibilityState !== "visible" || !["needs-gesture", "unavailable"].includes(screenWakeLockState)) return;
  screenWakeLockState = "idle";
  renderMainWakeLockStatus();
  void syncScreenWakeLock({ userInitiated: true });
}
document.addEventListener("pointerdown", retryScreenWakeLockOnUserInput, { capture: true, passive: true });
document.addEventListener("keydown", retryScreenWakeLockOnUserInput, true);

function isAppleMobilePlatform() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function setColorTheme(theme, persist = true) {
  const isLight = theme === "light";
  document.documentElement.classList.toggle("light-theme", isLight);
  themeToggleButton.setAttribute("aria-pressed", String(isLight));
  themeToggleButton.setAttribute("aria-label", `Switch to ${isLight ? "dark" : "light"} mode`);
  themeToggleButton.querySelector(".theme-toggle-icon").textContent = isLight ? "☾" : "☼";
  themeToggleButton.querySelector(".theme-toggle-label").textContent = isLight ? "Dark Mode" : "Light Mode";
  document.querySelector('meta[name="theme-color"]').content = isLight ? "#eee8df" : "#141517";
  if (persist) {
    const savedTheme = isLight ? "light" : "dark";
    try {
      localStorage.setItem("takeTrackerTheme", savedTheme);
    } catch {
      showToast("Theme changed for this page, but this browser could not save it");
    }
  }
}

function isControllerActionAvailable(action) {
  return (sessionMode === "concert" ? concertControllerActions : recordingControllerActions).has(action);
}

// Hide the history panel to give the tracker more room, or expand it again.
function toggleHistory() {
  const isExpanded = logToggle.getAttribute("aria-expanded") === "true";
  historyPanel.hidden = isExpanded;
  logToggle.setAttribute("aria-expanded", String(!isExpanded));
  logToggleLabel.textContent = isExpanded ? "Show session log" : "Hide session log";
  document.querySelector(".workspace").classList.toggle("log-hidden", isExpanded);
}

// Small confirmations make keyboard actions visible without taking focus away.
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 1500);
}

function logDiagnosticEvent(category, message) {
  const at = Date.now();
  const event = { at, time: new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), category, message };
  diagnosticEventTotalCount += 1;
  diagnosticEvents.unshift(event);
  if (diagnosticEvents.length > 100) diagnosticEvents.length = 100;
  renderDiagnosticLog();
}

function recordRuntimeIssue(type, reason, source = "", line = 0, column = 0) {
  const error = reason instanceof Error ? reason : null;
  const message = String(error?.message || reason || "Unspecified runtime error").slice(0, 500);
  const filename = String(source || "").split(/[?#]/, 1)[0].split("/").pop();
  const issue = {
    at: Date.now(),
    type,
    name: error?.name || "Error",
    message,
    source: filename || null,
    line: Number.isFinite(line) && line > 0 ? line : null,
    column: Number.isFinite(column) && column > 0 ? column : null
  };
  runtimeIssues.push(issue);
  if (runtimeIssues.length > RUNTIME_ISSUE_LIMIT) runtimeIssues.shift();
  const location = issue.source ? ` · ${issue.source}${issue.line ? `:${issue.line}` : ""}` : "";
  logDiagnosticEvent("Runtime Error", `${type}: ${message}${location}`);
}

function renderDiagnosticLog() {
  diagnosticsLog.replaceChildren();
  if (diagnosticEvents.length === 0) {
    const empty = document.createElement("li");
    empty.className = "beta-event-empty";
    empty.textContent = "No diagnostic events yet. Connect a MIDI input or use an export to populate this log.";
    diagnosticsLog.append(empty);
  } else {
    for (const entry of diagnosticEvents) {
      const row = document.createElement("li");
      const time = document.createElement("time");
      const category = document.createElement("span");
      const message = document.createElement("span");
      time.textContent = entry.time;
      category.className = "beta-event-category";
      category.textContent = entry.category;
      message.textContent = entry.message;
      row.append(time, category, message);
      diagnosticsLog.append(row);
    }
  }
  diagnosticsLogCount.textContent = `${diagnosticEvents.length} ${diagnosticEvents.length === 1 ? "event" : "events"}`;
}

function setDiagnostic(id, state, label) {
  const light = document.querySelector(`#diag-${id}-light`);
  const text = document.querySelector(`#diag-${id}-label`);
  if (!light || !text) return;
  light.dataset.state = state;
  text.textContent = label;
}

function getScreenWakeLockDiagnostic() {
  if (document.visibilityState !== "visible") {
    return { state: "warning", label: "Page hidden · screen lock released; OS may suspend it" };
  }
  if (screenWakeLockState === "active") {
    return { state: "connected", label: "Sleep prevented · page visible" };
  }
  if (screenWakeLockState === "requesting") {
    return { state: "waiting", label: "Requesting screen-sleep prevention" };
  }
  if (screenWakeLockState === "needs-gesture") {
    return { state: "waiting", label: "Tap or press a key to retry screen-sleep prevention" };
  }
  if (screenWakeLockState === "suspended") {
    return { state: "warning", label: "Suspended in background · return to tracker" };
  }
  if (screenWakeLockState === "unsupported") {
    return { state: "blocked", label: "Unsupported · use device Auto-Lock settings" };
  }
  if (screenWakeLockState === "unavailable") {
    const reason = screenWakeLockLastError?.name;
    return { state: "blocked", label: reason ? `Unavailable · ${reason}` : "Unavailable or released · check Auto-Lock" };
  }
  return { state: "unknown", label: "Screen-sleep status not checked" };
}

function getBrowserCompatibilitySummary() {
  const agent = navigator.userAgent;
  const browserInfo = /EdgiOS\/([\d.]+)/.exec(agent) || /Edg\/([\d.]+)/.exec(agent) || /CriOS\/([\d.]+)/.exec(agent) || /Chrome\/([\d.]+)/.exec(agent) || /FxiOS\/([\d.]+)/.exec(agent) || /Firefox\/([\d.]+)/.exec(agent);
  const safariInfo = /Version\/([\d.]+)/.exec(agent);
  const browser = /EdgiOS\//.test(agent) || /Edg\//.test(agent) ? `Edge ${browserInfo?.[1] || ""}`.trim() : /CriOS\//.test(agent) || /Chrome\//.test(agent) ? `Chrome ${browserInfo?.[1] || ""}`.trim() : /FxiOS\//.test(agent) || /Firefox\//.test(agent) ? `Firefox ${browserInfo?.[1] || ""}`.trim() : /Safari\//.test(agent) ? `Safari ${safariInfo?.[1] || ""}`.trim() : "Unknown browser";
  const isTouchIPad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const platform = /Windows/i.test(agent) ? "Windows" : /iPad|iPhone|iPod/i.test(agent) || isTouchIPad ? "iPadOS/iOS" : /Android/i.test(agent) ? "Android" : /Mac OS|Macintosh/i.test(agent) ? "macOS" : navigator.platform || "Unknown platform";
  const midi = Boolean(navigator.requestMIDIAccess);
  return { browser, platform, midi, secure: Boolean(window.isSecureContext) };
}

// Summaries keep the report compact while preserving spikes that matter for QA.
function summarizeSamples(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return { count: 0, average: null, p95: null, maximum: null };
  return {
    count: sorted.length,
    average: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    p95: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    maximum: sorted[sorted.length - 1]
  };
}

function getInputDelayMetrics() {
  const now = performance.now();
  return ["touch", "pointer", "pen", "keyboard", "midi"].map((source) => {
    const values = inputEventDelays
      .filter((sample) => sample.source === source && now - sample.handledAt <= 5 * 60 * 1000)
      .map((sample) => sample.delayMs);
    return { source, windowMs: 5 * 60 * 1000, ...summarizeSamples(values) };
  }).filter((source) => source.count > 0);
}

function getMarkerReportSnapshot(markers) {
  return getMarkersChronologically(markers).map((marker) => ({
    type: marker.type,
    timecode: marker.timecode ?? null,
    frameRate: marker.frameRate ?? null,
    timelineFrame: Number.isFinite(marker.timelineFrame) ? marker.timelineFrame : null,
    elapsedMs: Number.isFinite(marker.elapsedMs) ? marker.elapsedMs : null,
    sessionElapsedMs: Number.isFinite(marker.sessionElapsedMs) ? marker.sessionElapsedMs : null,
    segmentElapsedMs: Number.isFinite(marker.segmentElapsedMs) ? marker.segmentElapsedMs : null,
    clockSource: marker.clockSource ?? null,
    inputSource: marker.inputSource ?? null,
    inputEventToHandlerMs: Number.isFinite(marker.inputEventToHandlerMs) ? marker.inputEventToHandlerMs : null,
    noiseBackdateMs: Number.isFinite(marker.noiseBackdateMs) ? marker.noiseBackdateMs : null
  }));
}

function buildReliabilityReport(includeMarkerTimeline = true) {
  const generatedAt = new Date().toISOString();
  const environment = getBrowserCompatibilitySummary();
  const selectedRate = activeDawInput
    ? selectedFrameRate()
    : localSessionFrameRate || (currentManualSegmentId !== null ? manualTimecodeSegments.get(currentManualSegmentId)?.rate : null) || getConfiguredFreeRunFrameRate();
  const modeMarkers = {
    recording: getMarkerReportSnapshot(markerLogs.recording),
    concert: getMarkerReportSnapshot(markerLogs.concert)
  };
  const markerCounts = Object.fromEntries(Object.entries(modeMarkers).map(([mode, markers]) => [mode, markers.length]));
  const clockSamples = clockRefreshGaps.slice();
  const inputMetrics = getInputDelayMetrics();
  const mtcPosition = activeDawInput && latestDawPosition !== null ? getDawPosition() : null;
  const markerTimeline = includeMarkerTimeline ? modeMarkers : null;
  const driftElapsedMs = mtcDriftBaselineAt ? Math.max(0, performance.now() - mtcDriftBaselineAt) : 0;

  return {
    schema: REPORT_SCHEMA,
    schemaVersion: REPORT_SCHEMA_VERSION,
    app: {
      name: "dB Labs Take Tracker",
      version: APP_VERSION,
      versionDate: APP_VERSION_DATE,
      latestChange: APP_CHANGE_NOTE
    },
    generatedAt,
    environment: {
      browser: environment.browser,
      platform: environment.platform,
      secureContext: environment.secure,
      webMidiAvailable: environment.midi,
      screenWakeLockAvailable: Boolean(navigator.wakeLock?.request),
      pageVisibility: document.visibilityState
    },
    session: {
      mode: sessionMode,
      started: hasStarted,
      recording: isRecording,
      elapsedMs: Math.round(getElapsedTime()),
      frameRate: selectedRate?.label || "unknown",
      noiseMarkerDelayMs: Math.round(getNoiseMarkerDelayMs()),
      clockSource: activeDawInput ? "DAW MTC" : "Browser free-run",
      markerCounts,
      markerTimelineIncluded: includeMarkerTimeline
    },
    dawSync: {
      profile: activeDawInput ? getDawProfileName() : null,
      inputSelected: Boolean(activeDawInput),
      inputConnected: Boolean(activeDawInput && activeDawInput.state !== "disconnected" && !dawInputDisconnected),
      inputSignalAgeMs: lastDawSignalAt ? Math.max(0, Math.round(performance.now() - lastDawSignalAt)) : null,
      timecode: mtcPosition ? { ...mtcPosition, ageMs: Math.max(0, Math.round(performance.now() - latestDawPositionAt)) } : null,
      detectedFrameRate: detectedMtcRate?.label || null,
      transportPlaying: activeDawInput ? dawTransportPlaying : null,
      transportSource: activeDawInput ? dawTransportSource : null,
      mmcReceived: hasReceivedMmcTransport,
      markerOffsetFrames: activeDawInput ? dawMarkerOffsetFrames : null,
      mtcReceiptIntervalsMs: summarizeSamples(mtcReceiptIntervals),
      mtcPositionDiscontinuities: {
        retainedCount: mtcDiscontinuities.length,
        thresholdFrames: 2.5,
        events: mtcDiscontinuities.map((event) => ({ ...event, at: new Date(event.at).toISOString() }))
      },
      mtcRateComparison: {
        baselineMs: Math.round(driftElapsedMs),
        sampleCount: mtcDriftSamples.length,
        estimate: lastMtcDriftEstimate ? {
          ppm: lastMtcDriftEstimate.ppm,
          projectedFramesPerTwoHours: lastMtcDriftEstimate.projectedFrames,
          sampleMinutes: lastMtcDriftEstimate.sampleMinutes,
          frameRate: rateById(lastMtcDriftEstimate.rateId)?.label || null,
          belongsToCurrentRun: lastMtcDriftEstimate.runId === mtcDriftRunId
        } : null
      }
    },
    timingHealth: {
      clockRefreshGapsMs: {
        recentWindow: summarizeSamples(clockSamples),
        recentWindowSize: 20,
        pageLoad: {
          count: clockRefreshGapCount,
          average: clockRefreshGapCount ? clockRefreshGapTotalMs / clockRefreshGapCount : null,
          maximum: clockRefreshGapCount ? clockRefreshGapMaxMs : null
        }
      },
      inputEventToHandlerDelay: {
        recentBySource: inputMetrics,
        retainedSampleCount: inputEventDelays.length,
        note: "Recent five-minute window, up to 120 events; excludes hardware and human reaction delay."
      },
      backgroundRecovery: {
        correctionCount: backgroundClockRecoveryCount,
        latestCorrectionMs: lastBackgroundClockRecoveryMs || null,
        recentRecoveryEvents: diagnosticEvents
          .filter((event) => event.category === "Clock Recovery")
          .map((event) => ({ at: new Date(event.at).toISOString(), message: event.message }))
      },
      screenWakeLock: {
        state: screenWakeLockState,
        pageVisible: document.visibilityState === "visible",
        requestAttempts: screenWakeLockEvents.filter((event) => ["granted", "rejected", "needs-gesture", "unsupported"].includes(event.state)).length,
        lastError: screenWakeLockLastError ? { ...screenWakeLockLastError, at: new Date(screenWakeLockLastError.at).toISOString() } : null,
        recentEvents: screenWakeLockEvents.map((event) => ({ ...event, at: new Date(event.at).toISOString() })),
        note: "Includes browser request errors and release events. On iPhone/iPad, an automatic NotAllowedError is treated as gesture-required; trusted input retries rejected requests on any platform. Screen-on prevention does not guarantee background execution."
      },
      sessionSave: {
        windowSize: SESSION_SAVE_SAMPLE_LIMIT,
        samples: sessionStorageWriteSamples.length,
        writeDurationMs: summarizeSamples(sessionStorageWriteSamples.map((sample) => sample.durationMs)),
        slowSaveThresholdMs: SESSION_SAVE_SLOW_THRESHOLD_MS,
        slowSaveCountThisPageLoad: slowSessionStorageWriteCount,
        failedSaveCountThisPageLoad: failedSessionStorageWriteCount,
        retainedAnomalies: sessionStorageAnomalies.map((anomaly) => ({
          at: new Date(anomaly.at).toISOString(),
          durationMs: anomaly.durationMs,
          kind: anomaly.kind
        }))
      }
    },
    logs: {
      pageLoadStartedAt: new Date(appStartedAt).toISOString(),
      totalEventsThisPageLoad: diagnosticEventTotalCount,
      retainedEvents: diagnosticEvents.length,
      events: diagnosticEvents.slice().reverse().map((event) => ({
        at: new Date(event.at).toISOString(),
        category: event.category,
        message: event.message
      })),
      runtimeIssueLimit: RUNTIME_ISSUE_LIMIT,
      runtimeIssues: runtimeIssues.map((issue) => ({ ...issue, at: new Date(issue.at).toISOString() }))
    },
    markerTimeline,
    privacy: {
      sessionNameIncluded: false,
      midiDeviceNamesOrIdsIncluded: false,
      markerReferenceOrDisplayLabelsIncluded: false,
      markerTypesAndTimesIncluded: includeMarkerTimeline
    }
  };
}

async function shareReliabilityReport() {
  const includeMarkerTimeline = document.querySelector("#report-include-markers").checked;
  const report = buildReliabilityReport(includeMarkerTimeline);
  const now = new Date();
  const reportDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const file = new File([JSON.stringify(report, null, 2)], `take-tracker-reliability-${reportDate}.json`, {
    type: "application/json;charset=utf-8"
  });

  if (isMobileDevice()) {
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: "Take Tracker Reliability Report", files: [file] });
        logDiagnosticEvent("Reliability Report", "Session report shared from the device share sheet.");
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      logDiagnosticEvent("Reliability Report", `System share unavailable (${error.name || "Error"}); downloading report instead.`);
    }
  }

  downloadExportFile(file);
  logDiagnosticEvent("Reliability Report", "Session report downloaded as JSON.");
  showToast("Reliability report downloaded");
}

function getDiagnosticSnapshot() {
  const environment = getBrowserCompatibilitySummary();
  const dawState = activeDawInput
    ? activeDawInput.state === "disconnected" ? "Disconnected" : "Selected"
    : "Not selected";
  const timecodeState = dawNeedsRelock ? "Waiting for fresh MTC after Play" : latestDawPosition === null ? "No complete MTC timecode received" : `${detectedMtcRate?.label || "Rate unknown"} · ${timecode.textContent}`;
  const sysexState = midiAccess?.sysexEnabled ? (hasReceivedMmcTransport ? "Allowed · MMC received" : "Allowed · waiting for MMC") : dawMidiAccessAttempted ? "Unavailable or denied" : "Not requested";
  const activeSegment = !activeDawInput && currentManualSegmentId !== null ? manualTimecodeSegments.get(currentManualSegmentId) : null;
  const driftReport = lastMtcDriftEstimate
    ? `${lastMtcDriftEstimate.ppm >= 0 ? "+" : ""}${lastMtcDriftEstimate.ppm.toFixed(1)} ppm · ${lastMtcDriftEstimate.projectedFrames >= 0 ? "+" : ""}${lastMtcDriftEstimate.projectedFrames.toFixed(1)} frames per 2 h · ${lastMtcDriftEstimate.sampleMinutes.toFixed(0)} min sample`
    : "no 15-minute MTC baseline yet";
  const clockState = activeDawInput
    ? latestDawPosition === null ? "DAW selected · waiting for timecode" : `DAW MTC · ${detectedMtcRate?.label || "rate unknown"} · ${driftReport}`
    : `${activeSegment?.startFrame != null ? `Manual anchor · ${activeSegment.rate.label}` : "Free-run"} · performance.now monotonic · external DAW drift unmeasured · screen wake lock ${screenWakeLockState}`;
  return [
    `Take Tracker · ${APP_VERSION} · Diagnostics`,
    `Browser: ${environment.browser}`,
    `Platform: ${environment.platform}`,
    `Secure context: ${environment.secure ? "yes" : "no"}`,
    `Web MIDI API: ${environment.midi ? "available" : "unavailable"}`,
    `MIDI permission: ${midiAccess ? "granted" : midiAccessDenied ? "denied" : midiAccessAttempted ? "not granted" : "not requested"}`,
    `DAW profile: ${getDawProfileName()}`,
    `DAW input: ${dawState}`,
    `Timecode: ${timecodeState}`,
    `Noise marker delay: ${getNoiseMarkerDelayMs()} ms (Noise markers only)`,
    `Transport: ${activeDawInput ? dawNeedsRelock ? "playing (waiting for fresh MTC after MMC Play)" : dawTransportPlaying ? `playing (${dawTransportSource})` : `${dawTransportSource === "unknown" ? "unknown" : "stopped"} (${dawTransportSource})` : "not connected"}`,
    `MMC / SysEx: ${sysexState}`,
    `Marker clock: ${clockState}`,
    `Screen wake lock: ${getScreenWakeLockDiagnostic().label}${screenWakeLockLastError ? ` · ${screenWakeLockLastError.name}: ${screenWakeLockLastError.message}` : ""}`,
    `Background recovery: ${backgroundClockRecoveryCount ? `${backgroundClockRecoveryCount} correction(s); latest +${Math.round(lastBackgroundClockRecoveryMs)} ms from system wall time. Verify against the DAW.` : "none this session"}`,
    `Input event handling: ${getInputDelaySummary()} (event timestamp to handler only; excludes physical and human response latency)`,
    `Session save: ${getSessionStorageWriteSummary()} · ${getSessionStorageAnomalySummary()} (synchronous localStorage writes)`,
    `Runtime issues: ${runtimeIssues.length} retained · ${diagnosticEventTotalCount} total diagnostic events this page load`,
    `Largest recent display refresh gap: ${clockRefreshGaps.length ? `${Math.round(Math.max(...clockRefreshGaps))} ms` : "not sampled"} (display responsiveness only; not clock drift)`,
    `Frame-rate setting: ${activeSegment?.rate.label || localSessionFrameRate?.label || (activeDawInput ? selectedFrameRate()?.label : getConfiguredFreeRunFrameRate().label) || "30 fps default"}`,
    "Privacy: marker names, marker history, MIDI device names, and device identifiers are excluded.",
    "Recent technical events:",
    ...(diagnosticEvents.length ? diagnosticEvents.slice(0, 30).slice().reverse().map((event) => `${event.time} [${event.category}] ${event.message}`) : ["None"])
  ].join("\n");
}

async function copyDiagnostics() {
  const report = getDiagnosticSnapshot();
  try {
    await navigator.clipboard.writeText(report);
    showToast("Diagnostics copied");
  } catch {
    const field = document.createElement("textarea");
    field.value = report;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    showToast(copied ? "Diagnostics copied" : "Copy is unavailable in this browser");
  }
}

function updateDiagnostics() {
  const activeSegment = !activeDawInput && currentManualSegmentId !== null ? manualTimecodeSegments.get(currentManualSegmentId) : null;
  const environment = getBrowserCompatibilitySummary();
  setDiagnostic("secure", environment.secure ? "ready" : "blocked", environment.secure ? "HTTPS or localhost" : "HTTPS required for MIDI");
  const midiState = !environment.midi || !environment.secure || midiAccessDenied ? "blocked" : midiAccess ? "connected" : "waiting";
  const midiLabel = !environment.midi ? "Web MIDI unavailable" : !environment.secure ? "HTTPS required for MIDI" : midiAccessDenied ? "Permission denied · check browser settings" : midiAccess ? "Permission granted" : "Supported · permission not requested";
  setDiagnostic("midi", midiState, midiLabel);

  const dawSignalAge = lastDawSignalAt ? performance.now() - lastDawSignalAt : Infinity;
  const dawState = !activeDawInput ? "waiting" : activeDawInput.state === "disconnected" || dawInputDisconnected ? "lost" : !lastDawSignalAt ? "waiting" : dawSignalAge > 2000 ? "idle" : "connected";
  const dawLabel = !activeDawInput ? "No DAW input selected" : dawState === "lost" ? "Input disconnected" : dawState === "waiting" ? "Port selected · awaiting signal" : dawState === "idle" ? "Port available · signal idle" : "Receiving DAW MIDI";
  setDiagnostic("daw", dawState, dawLabel);

  const timecodeAge = latestDawPositionAt ? performance.now() - latestDawPositionAt : Infinity;
  const timecodeState = !activeDawInput ? "unknown" : latestDawPosition === null || dawNeedsRelock ? "waiting" : timecodeAge > 2000 ? "lost" : "connected";
  const rateLabel = detectedMtcRate?.label || "rate not detected";
  const timecodeAgeLabel = Number.isFinite(timecodeAge) ? `${(timecodeAge / 1000).toFixed(1)}s ago` : "—";
  setDiagnostic("timecode", timecodeState, !activeDawInput ? "No DAW input" : dawNeedsRelock ? "Relocking after Play · waiting for fresh MTC" : latestDawPosition === null ? "Waiting for complete MTC" : timecodeState === "lost" ? `Stale · ${rateLabel} · ${timecodeAgeLabel}` : `${rateLabel} · ${timecode.textContent} · ${timecodeAgeLabel}`);

  const transportLabel = !activeDawInput ? "No DAW input" : dawNeedsRelock ? "Relocking · waiting for fresh MTC" : dawTransportPlaying ? `Playing · ${dawTransportSource}` : latestDawPosition === null ? "Waiting for DAW timecode" : `Stopped · ${dawTransportSource}`;
  setDiagnostic("transport", !activeDawInput ? "unknown" : dawTransportPlaying ? "playing" : hasReceivedMmcTransport ? "connected" : "waiting", transportLabel);

  const sysexState = sysexStatusIndicator.dataset.state;
  const sysexLabel = sysexStatusLabel.textContent;
  setDiagnostic("sysex", sysexState === "connected" ? "connected" : sysexState === "blocked" || sysexState === "disconnected" ? "blocked" : sysexState === "warning" || sysexState === "waiting" ? "warning" : "unknown", sysexLabel);

  const wakeLock = getScreenWakeLockDiagnostic();
  setDiagnostic("wake", wakeLock.state, wakeLock.label);

  const refreshGap = clockRefreshGaps.length ? Math.round(Math.max(...clockRefreshGaps)) : 0;
  const recentInputSamples = inputEventDelays.filter((sample) => performance.now() - sample.handledAt <= 5 * 60 * 1000);
  const worstInputDelay = recentInputSamples.length ? Math.max(...recentInputSamples.map((sample) => sample.delayMs)) : 0;
  const inputDelayState = !recentInputSamples.length ? "waiting" : worstInputDelay >= 50 ? "warning" : "connected";
  const inputDelayLabel = `${getInputDelaySummary()} · event-to-handler only`;
  setDiagnostic("input", inputDelayState, inputDelayLabel);
  const storageHasAnomalies = slowSessionStorageWriteCount > 0 || failedSessionStorageWriteCount > 0;
  const storageState = sessionStorageWriteSamples.length === 0 ? "waiting" : storageHasAnomalies ? "warning" : "connected";
  setDiagnostic("storage", storageState, getSessionStorageWriteSummary());
  const storageDetail = document.querySelector("#diag-storage-detail");
  const storageDetailText = getSessionStorageAnomalySummary();
  if (storageDetail && storageDetail.textContent !== storageDetailText) storageDetail.textContent = storageDetailText;
  const wakeLabel = document.visibilityState !== "visible" ? "page hidden · lock released" : screenWakeLockState === "active" ? "sleep prevented" : screenWakeLockState === "requesting" || screenWakeLockState === "idle" ? "requesting screen-sleep prevention" : screenWakeLockState === "suspended" ? "backgrounded · lock released" : screenWakeLockState === "needs-gesture" ? "tap or key needed to retry" : screenWakeLockState === "unsupported" ? "screen-sleep prevention unsupported" : "screen-sleep prevention unavailable";
  const localClockState = isRecording && (document.visibilityState !== "visible" || screenWakeLockState !== "active" || backgroundClockRecoveryCount > 0) ? "warning" : "ready";
  const driftElapsedMinutes = mtcDriftBaselineAt ? (performance.now() - mtcDriftBaselineAt) / 60000 : 0;
  const currentRateId = selectedFrameRate()?.id || detectedMtcRate?.id;
  const driftEstimateText = lastMtcDriftEstimate && lastMtcDriftEstimate.rateId === currentRateId
    ? `${lastMtcDriftEstimate.ppm >= 0 ? "+" : ""}${lastMtcDriftEstimate.ppm.toFixed(1)} ppm · ${lastMtcDriftEstimate.projectedFrames >= 0 ? "+" : ""}${lastMtcDriftEstimate.projectedFrames.toFixed(1)} frames/2 h (${lastMtcDriftEstimate.sampleMinutes.toFixed(0)} min; latency included)`
    : "no estimate";
  const currentDriftReport = lastMtcDriftEstimate?.runId === mtcDriftRunId && lastMtcDriftEstimate?.rateId === currentRateId
    ? `drift ${driftEstimateText}`
    : lastMtcDriftEstimate?.rateId === currentRateId
      ? `last run ${driftEstimateText} · new baseline ${Math.min(15, driftElapsedMinutes).toFixed(0)}/15 min`
      : `drift baseline ${Math.min(15, driftElapsedMinutes).toFixed(0)}/15 min`;
  const clockLabel = activeDawInput
    ? latestDawPosition === null ? "DAW selected · awaiting MTC" : dawNeedsRelock ? "DAW Play · awaiting fresh MTC" : `${currentDriftReport} · MTC update ${Math.round(performance.now() - latestDawPositionAt)} ms ago`
    : `${activeSegment?.startFrame != null ? "Manual anchor" : "Free-run"} · monotonic · UI gap ${refreshGap} ms · ${wakeLabel}${backgroundClockRecoveryCount ? ` · recovered +${Math.round(lastBackgroundClockRecoveryMs)} ms from system clock` : ""} · DAW drift unmeasured`;
  const driftWarning = lastMtcDriftEstimate?.runId === mtcDriftRunId && lastMtcDriftEstimate?.rateId === currentRateId && Math.abs(lastMtcDriftEstimate.projectedFrames) > 1.5;
  setDiagnostic("clock", activeDawInput ? latestDawPosition === null || dawNeedsRelock ? "waiting" : timecodeState === "lost" ? "lost" : driftWarning ? "warning" : "connected" : localClockState, clockLabel);
  const exportRate = activeSegment?.rate.label || localSessionFrameRate?.label || (activeDawInput ? selectedFrameRate()?.label : getConfiguredFreeRunFrameRate().label) || "30 fps default";
  setDiagnostic("export", "ready", `Pro Tools SMPTE ${exportRate} · REAPER MIDI 120 BPM / 960 PPQ · REAPER CSV ${exportRate}`);

  const browserSummary = document.querySelector("#diag-browser-compat");
  browserSummary.textContent = `${environment.browser} on ${environment.platform}. ${environment.midi ? "Web MIDI API detected." : "Web MIDI is unavailable; keyboard and on-screen controls remain available."} ${environment.secure ? "Secure context is active." : "Use HTTPS or localhost to request MIDI access."}`;
  const dawSummary = document.querySelector("#diag-daw-compat");
  dawSummary.textContent = `${getDawProfileName()} selected. ${dawSourceSelect.value === "sequoia-windows" ? "Sequoia requires Windows." : dawSourceSelect.value === "protools-mac" ? "Pro Tools macOS uses an IAC MIDI route." : dawSourceSelect.value === "protools-windows" ? "Pro Tools Windows requires a virtual MIDI loopback." : isReaperProfile() ? "REAPER sends MTC from a generator item through a Windows loopMIDI loopback or macOS IAC bus; transport is inferred from moving MTC." : "Choose a DAW profile for MTC setup steps."} Profile selection only changes guidance; the browser listens to the chosen MIDI input.`;
}

// Keep only one diagnostic explanation open so help does not crowd the dashboard.
document.querySelectorAll(".diag-help").forEach((help) => {
  help.addEventListener("toggle", () => {
    if (!help.open) return;
    document.querySelectorAll(".diag-help[open]").forEach((otherHelp) => {
      if (otherHelp !== help) otherHelp.open = false;
    });
  });
});

document.querySelector("#diagnostics-copy").addEventListener("click", copyDiagnostics);
document.querySelector("#reliability-report-share").addEventListener("click", () => {
  shareReliabilityReport().catch((error) => {
    recordRuntimeIssue("Reliability report export failed", error);
    showToast("Could not create the reliability report");
  });
});
window.addEventListener("error", (event) => {
  if (!event.error && !event.message) return;
  recordRuntimeIssue("Unhandled script/resource error", event.error || event.message, event.filename, event.lineno, event.colno);
}, true);
window.addEventListener("unhandledrejection", (event) => {
  recordRuntimeIssue("Unhandled promise rejection", event.reason);
});
document.querySelector("#diagnostics-clear").addEventListener("click", () => {
  diagnosticEvents.length = 0;
  runtimeIssues.length = 0;
  diagnosticEventTotalCount = 0;
  renderDiagnosticLog();
  showToast("Diagnostic and runtime error logs cleared");
});

// Clear the current take list and return the clock to zero.
function resetSession() {
  cancelStopHold();
  sessionNameInput.value = "";
  activeSessionIsCommitted = false;
  forkedFromSessionId = null;
  isRecording = Boolean(activeDawInput && dawTransportPlaying);
  hasStarted = Boolean(activeDawInput && latestDawPosition !== null);
  elapsedBeforeRun = 0;
  runStartedAt = 0;
  nextTakeNumber = 1;
  falseTakeCount = 0;
  concertPieceNumber = 0;
  concertMovementNumber = 0;
  manualTimecodeSegments.clear();
  sessionStartFrame = null;
  sessionStartTimecode = "";
  localSessionFrameRate = null;
  retimeUndo = null;
  lastBackgroundClockRecoveryMs = 0;
  backgroundClockRecoveryCount = 0;
  renderClockRecoveryStatus();
  currentManualSegmentId = null;
  pendingManualSegmentId = null;
  nextMarkerId = 1;
  markerLogs.recording = [];
  markerLogs.concert = [];
  concertSkipEvents.length = 0;
  renderActiveMarkerLog();
  updateDisplay();
  scheduleSessionBackup();
}

function getMarkersChronologically(markers) {
  return [...markers].sort((a, b) => a.elapsedMs - b.elapsedMs || a.id - b.id);
}

function recalculateRecordingMarkers() {
  let takeNumber = 1;
  let currentFalseTakeCount = 0;

  for (const marker of getMarkersChronologically(markerLogs.recording)) {
    if (marker.type === "Take") {
      marker.reference = `${takeNumber}${currentFalseTakeCount ? lettersForFalseTake(currentFalseTakeCount) : ""}`;
      takeNumber += 1;
      currentFalseTakeCount = 0;
    } else if (marker.type === "False take") {
      currentFalseTakeCount += 1;
      marker.reference = `${takeNumber}${lettersForFalseTake(currentFalseTakeCount)}`;
    } else if (marker.type === "Noise") {
      marker.reference = `${takeNumber}${currentFalseTakeCount ? lettersForFalseTake(currentFalseTakeCount) : ""}`;
    }
  }

  nextTakeNumber = takeNumber;
  falseTakeCount = currentFalseTakeCount;
}

function recalculateConcertMarkers() {
  let pieceNumber = 0;
  let movementNumber = 0;

  const numberingEvents = [
    ...markerLogs.concert.map((marker) => ({ id: marker.id, marker })),
    ...concertSkipEvents.map((event) => ({ id: event.id, skip: event }))
  ].sort((left, right) => left.id - right.id);

  for (const event of numberingEvents) {
    if (event.skip) {
      if (event.skip.kind === "piece") {
        pieceNumber += 1;
        movementNumber = 0;
      } else {
        if (pieceNumber === 0) pieceNumber = 1;
        movementNumber += 1;
      }
      continue;
    }

    const marker = event.marker;
    if (marker.type === "New piece") {
      pieceNumber += 1;
      movementNumber = 0;
      marker.reference = String(pieceNumber);
    } else if (marker.type === "Movement") {
      if (pieceNumber === 0) pieceNumber = 1;
      movementNumber += 1;
      marker.reference = `${pieceNumber} · ${toRomanNumeral(movementNumber)}`;
    } else {
      marker.reference = pieceNumber === 0
        ? "—"
        : movementNumber
          ? `${pieceNumber} · ${toRomanNumeral(movementNumber)}`
          : String(pieceNumber);
    }
  }

  concertPieceNumber = pieceNumber;
  concertMovementNumber = movementNumber;
}

function deleteMarker(markerId) {
  const activeMarkers = markerLogs[sessionMode];
  const markerIndex = activeMarkers.findIndex((marker) => marker.id === markerId);
  if (markerIndex === -1) return;

  removeManualTimecodeSegment(markerId);
  activeMarkers.splice(markerIndex, 1);
  if (sessionMode === "concert") recalculateConcertMarkers();
  else recalculateRecordingMarkers();

  renderActiveMarkerLog();
  updateDisplay();
  scheduleSessionBackup();
  if (!sharePanel.hidden) updateSequoiaSizeEstimate();
  showToast("Marker deleted");
}

function getMarkersInTimeOrder() {
  return getMarkersChronologically(markerLogs[sessionMode]);
}

function getExportDate() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

function getExportFilenameStem(exportType) {
  const sessionName = sessionNameInput.value
    .normalize("NFKC")
    .trim()
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 72)
    .replace(/[. -]+$/g, "");
  const date = getExportDate();
  const base = sessionName ? `${sessionName}-${date}` : date;
  return `${base}-${exportType}`;
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function getPieceReferenceParts(reference) {
  const match = /^(\d+)(?:\s*·\s*([IVXLCDM]+))?$/.exec(String(reference ?? ""));
  return { pieceNumber: match?.[1] || "", movementRoman: match?.[2] || "" };
}

function romanNumeralToNumber(roman) {
  const values = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  let previous = 0;
  for (const numeral of roman) {
    const value = values[numeral] || 0;
    total += value < previous ? -value : value;
    previous = value;
  }
  return total;
}

function formatConcertPieceExportName(marker) {
  const { pieceNumber, movementRoman } = getPieceReferenceParts(marker.reference);
  if (!pieceNumber) return "Piece";

  if (marker.type === "Movement") {
    const movementNumber = romanNumeralToNumber(movementRoman) + 1;
    return `Piece ${pieceNumber} - ${toRomanNumeral(movementNumber)}`;
  }

  const hasMovements = markerLogs.concert.some((candidate) => {
    if (candidate.type !== "Movement") return false;
    return getPieceReferenceParts(candidate.reference).pieceNumber === pieceNumber;
  });
  return `Piece ${pieceNumber}${hasMovements ? " - I" : ""}`;
}

// Use mode-specific columns and preserve millisecond timecode in each row.
function buildMarkerCsv() {
  const recordingHeaders = [
    "Timecode", "Marker type", "Take number",
    "Take marker", "False take marker"
  ];
  const concertHeaders = [
    "Timecode", "Marker type", "Piece number"
  ];
  const headers = sessionMode === "concert" ? concertHeaders : recordingHeaders;
  const rows = [headers];

  for (const marker of getMarkersInTimeOrder()) {
    const timecode = marker.clockSource === "manual"
      ? formatCsvTimecode(marker.elapsedMs)
      : marker.timecode || formatCsvTimecode(marker.elapsedMs);
    if (sessionMode === "recording") {
      rows.push([
        timecode,
        formatMarkerType(marker.type),
        marker.type === "Noise" ? "" : marker.reference,
        marker.type === "Take" ? `Take ${marker.reference}` : "",
        marker.type === "False take" ? `False Take ${marker.reference}` : ""
      ]);
      continue;
    }

    const pieceLabel = marker.type === "New piece" || marker.type === "Movement"
      ? formatConcertPieceExportName(marker).replace(/^Piece\s*/, "")
      : marker.type === "Noise" || marker.type === "Intermission"
        ? ""
        : getPieceReferenceParts(marker.reference).pieceNumber;
    rows.push([
      timecode,
      marker.type === "New piece" ? "Piece" : formatMarkerType(marker.type),
      pieceLabel
    ]);
  }

  return new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8"
  });
}

function formatMidiMarkerName(marker) {
  if (marker.type === "Noise") return "Noise";

  if (sessionMode === "recording") {
    if (marker.type === "Take") return `Take ${marker.reference}`;
    if (marker.type === "False take") return `False Take ${marker.reference}`;
    return formatMarkerType(marker.type);
  }

  if (marker.type === "New piece" || marker.type === "Movement") return formatConcertPieceExportName(marker);
  if (marker.type === "Intermission") return "Intermission";
  return formatMarkerType(marker.type);
}

// Standard MIDI file variable-length quantity for event delta times and text sizes.
function midiVariableLength(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new RangeError("MIDI delta exceeds the Standard MIDI File limit.");
  }
  const bytes = [value % 128];
  value = Math.floor(value / 128);
  while (value > 0) {
    bytes.unshift((value % 128) | 0x80);
    value = Math.floor(value / 128);
  }
  return bytes;
}

function midiUint32(value) {
  return [
    Math.floor(value / 0x1000000) & 0xff,
    Math.floor(value / 0x10000) & 0xff,
    Math.floor(value / 0x100) & 0xff,
    value & 0xff
  ];
}

function midiUint16(value) {
  return [(value >> 8) & 0xff, value & 0xff];
}

function getMarkerSeconds(marker, fallbackRate) {
  const rate = rateById(marker.frameRateId) || rateFromCode(marker.frameRateCode) || fallbackRate;
  return Math.max(0, Number.isFinite(marker.timelineFrame)
    ? marker.timelineFrame / rate.fps
    : marker.elapsedMs / 1000);
}

function getExportTimeline(rate) {
  return getMarkersInTimeOrder().map((marker) => ({
    marker,
    seconds: getMarkerSeconds(marker, rate)
  })).sort((a, b) => a.seconds - b.seconds);
}

function getExportFrameRate() {
  const hasFreeRunMarkers = markerLogs[sessionMode].some((marker) => marker.clockSource !== "daw");
  if (hasFreeRunMarkers && localSessionFrameRate) return localSessionFrameRate;
  const savedMarker = markerLogs[sessionMode].find((marker) => marker.frameRateId || marker.frameRateCode != null);
  const savedMarkerRate = rateById(savedMarker?.frameRateId) || rateFromCode(savedMarker?.frameRateCode);
  return savedMarkerRate || localSessionFrameRate || (activeDawInput ? selectedFrameRate() : getConfiguredFreeRunFrameRate()) || FRAME_RATES["30"];
}

function midiTrackChunk(trackBytes) {
  return [0x4d, 0x54, 0x72, 0x6b, ...midiUint32(trackBytes.length), ...trackBytes];
}

function midiTextMetaEvent(type, text) {
  const encodedText = new TextEncoder().encode(text);
  return [0x00, 0xff, type, ...midiVariableLength(encodedText.length), ...encodedText];
}

function midiTempoMetaEvent(microsecondsPerQuarterNote) {
  return [
    0x00, 0xff, 0x51, 0x03,
    (microsecondsPerQuarterNote >>> 16) & 0xff,
    (microsecondsPerQuarterNote >>> 8) & 0xff,
    microsecondsPerQuarterNote & 0xff
  ];
}

function buildSmpteMidi() {
  const rate = getExportFrameRate();
  const smpteCode = rate.code === 0 ? 0xe8 : rate.code === 1 ? 0xe7 : rate.code === 2 ? 0xe3 : 0xe2;
  const midiFramesPerSecond = rate.code === 0 ? 24 : rate.code === 1 ? 25 : rate.code === 2 ? 30000 / 1001 : 30;
  const markerTrack = midiTextMetaEvent(0x03, "Take Tracker Markers");
  let previousTick = 0;

  for (const { marker, seconds } of getExportTimeline(rate)) {
    // Convert through elapsed seconds so seeks and non-integer frame rates
    // remain aligned to the standard SMPTE division used by the MIDI file.
    const tick = Math.max(previousTick, Math.round(seconds * midiFramesPerSecond * 40));
    const delta = tick - previousTick;
    const markerText = new TextEncoder().encode(formatMidiMarkerName(marker));
    markerTrack.push(
      ...midiVariableLength(delta),
      0xff, 0x06,
      ...midiVariableLength(markerText.length),
      ...markerText
    );
    previousTick = tick;
  }

  markerTrack.push(0x00, 0xff, 0x2f, 0x00);
  const conductorTrack = [
    ...midiTextMetaEvent(0x03, "Take Tracker Conductor"),
    0x00, 0xff, 0x2f, 0x00
  ];
  const header = [
    0x4d, 0x54, 0x68, 0x64, ...midiUint32(6),
    ...midiUint16(1), ...midiUint16(2),
    smpteCode, 40
  ];
  return new Blob([new Uint8Array([
    ...header,
    ...midiTrackChunk(markerTrack),
    ...midiTrackChunk(conductorTrack)
  ])], { type: "audio/midi" });
}

// REAPER marker MIDI uses a fixed 120 BPM tempo and a standard 960 PPQ grid.
function buildReaperMidi() {
  const rate = getExportFrameRate();
  const pulsesPerQuarter = 960;
  const microsecondsPerQuarter = 500000;
  const ticksPerSecond = pulsesPerQuarter * 1000000 / microsecondsPerQuarter;
  const markerTrack = midiTextMetaEvent(0x03, "Take Tracker Markers");
  let previousTick = 0;

  for (const { marker, seconds } of getExportTimeline(rate)) {
    // Ceiling prevents REAPER from displaying the previous frame when a
    // frame boundary falls between PPQ ticks. The shift is less than 1 tick.
    const tick = Math.max(previousTick, Math.ceil(seconds * ticksPerSecond));
    const markerName = new TextEncoder().encode(formatMidiMarkerName(marker));
    markerTrack.push(
      ...midiVariableLength(tick - previousTick),
      0xff, 0x06,
      ...midiVariableLength(markerName.length),
      ...markerName
    );
    previousTick = tick;
  }
  markerTrack.push(0x00, 0xff, 0x2f, 0x00);

  const conductorTrack = [
    ...midiTextMetaEvent(0x03, "Take Tracker Conductor"),
    ...midiTempoMetaEvent(microsecondsPerQuarter),
    0x00, 0xff, 0x2f, 0x00
  ];
  const header = [
    0x4d, 0x54, 0x68, 0x64, ...midiUint32(6),
    ...midiUint16(1), ...midiUint16(2),
    ...midiUint16(pulsesPerQuarter)
  ];
  return new Blob([new Uint8Array([
    ...header,
    ...midiTrackChunk(markerTrack),
    ...midiTrackChunk(conductorTrack)
  ])], { type: "audio/midi" });
}

function buildReaperMarkerCsv() {
  const rate = getExportFrameRate();
  const rows = [["Name", "Start", "End"]];
  for (const { marker, seconds } of getExportTimeline(rate)) {
    const frame = Math.round(seconds * rate.fps);
    rows.push([formatMidiMarkerName(marker), frameIndexToTimecode(frame, rate), ""]);
  }
  return new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8"
  });
}

function riffText(value) {
  return Array.from(new TextEncoder().encode(value));
}

function riffUint32(value) {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

function riffChunk(name, payload) {
  return [...riffText(name), ...riffUint32(payload.length), ...payload, ...(payload.length % 2 ? [0] : [])];
}

function getSequoiaAudioSettings() {
  const sampleRate = Number(sequoiaSampleRateSelect.value);
  const bitDepth = Number(sequoiaBitDepthSelect.value);
  if (![44100, 48000, 88200, 96000, 176400, 192000].includes(sampleRate) || ![16, 24, 32].includes(bitDepth)) {
    throw new Error("Choose a supported Sequoia sample rate and PCM bit depth.");
  }
  return { sampleRate, bitDepth, bytesPerSample: bitDepth / 8 };
}

function updateSequoiaSizeEstimate() {
  try {
    const { sampleRate, bytesPerSample } = getSequoiaAudioSettings();
    const dataBytes = getSequoiaEstimatedDataBytes(sampleRate, bytesPerSample);
    const sizeLabel = dataBytes >= 1e9 ? `${(dataBytes / 1e9).toFixed(2)} GB` : dataBytes >= 1e6 ? `${(dataBytes / 1e6).toFixed(1)} MB` : `${(dataBytes / 1e3).toFixed(0)} kB`;
    const mobileNote = isMobileDevice() && dataBytes >= 256 * 1024 * 1024
      ? " · large iPad/iPhone file; use lower audio settings if memory is limited"
      : "";
    sequoiaSizeEstimate.textContent = dataBytes + 64 > 0xffffffff
      ? `Estimated ${sizeLabel} · exceeds the standard WAV size limit`
      : `Mono PCM · approximately ${sizeLabel}${mobileNote}`;
  } catch (error) {
    sequoiaSizeEstimate.textContent = error.message;
  }
}

function getSequoiaEstimatedDataBytes(sampleRate, bytesPerSample) {
  const lastMarkerSample = getExportTimeline(getExportFrameRate()).reduce(
    (last, { seconds }) => Math.max(last, Math.round(seconds * sampleRate)), 0
  );
  return Math.max(sampleRate, lastMarkerSample + sampleRate) * bytesPerSample;
}

// Sequoia markers live in WAV cue points. Build a silent PCM carrier from the
// marker timeline, so export never reads, copies, or changes a session recording.
function buildSequoiaAudioMarkerWav() {
  const rate = getExportFrameRate();
  const { sampleRate, bitDepth, bytesPerSample } = getSequoiaAudioSettings();
  const blockAlign = bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const markerSamples = getExportTimeline(rate).map(({ marker, seconds }, index) => ({
    marker,
    cueId: index + 1,
    sampleOffset: Math.round(seconds * sampleRate)
  }));
  const totalSamples = markerSamples.reduce((end, { sampleOffset }) => Math.max(end, sampleOffset + sampleRate), sampleRate);
  const cuePayload = [...riffUint32(markerSamples.length)];
  const labelChunks = [];

  markerSamples.forEach(({ marker, cueId, sampleOffset }) => {
    cuePayload.push(...riffUint32(cueId), ...riffUint32(sampleOffset), ...riffText("data"), ...riffUint32(0), ...riffUint32(0), ...riffUint32(sampleOffset));
    labelChunks.push(...riffChunk("labl", [...riffUint32(cueId), ...riffText(formatMidiMarkerName(marker)), 0]));
  });

  const formatChunk = riffChunk("fmt ", [1, 0, 1, 0, ...riffUint32(sampleRate), ...riffUint32(byteRate), blockAlign, 0, bitDepth & 0xff, (bitDepth >> 8) & 0xff]);
  const dataSize = totalSamples * blockAlign;
  const dataHeader = [...riffText("data"), ...riffUint32(dataSize)];
  const dataPadding = dataSize % 2 ? [0] : [];
  const cueChunk = riffChunk("cue ", cuePayload);
  const labelListChunk = riffChunk("LIST", [...riffText("adtl"), ...labelChunks]);
  const riffSize = 4 + formatChunk.length + dataHeader.length + dataSize + dataPadding.length + cueChunk.length + labelListChunk.length;
  if (riffSize > 0xffffffff) throw new Error("The silent marker WAV exceeds the standard WAV size limit.");

  const header = [...riffText("RIFF"), ...riffUint32(riffSize), ...riffText("WAVE")];
  // Reuse a modest zero block instead of allocating a single gigabyte-scale
  // typed array. Blob parts can reference the same immutable silence bytes.
  const zeroBlock = new Uint8Array(16 * 1024 * 1024);
  const silenceParts = [];
  for (let remaining = dataSize; remaining > 0; remaining -= zeroBlock.length) {
    silenceParts.push(zeroBlock.subarray(0, Math.min(remaining, zeroBlock.length)));
  }
  return new Blob([new Uint8Array(header), new Uint8Array(formatChunk), new Uint8Array(dataHeader), ...silenceParts, new Uint8Array(dataPadding), new Uint8Array(cueChunk), new Uint8Array(labelListChunk)], { type: "audio/wav" });
}

function escapeReaperText(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"').replace(/[\r\n]+/g, " ");
}

function getReaperTimeMode(rate) {
  const frameRateSettings = {
    "23.976": [0, 24, 2],
    "24": [1, 24, 0],
    "25": [2, 25, 0],
    "29.97df": [3, 30, 1],
    "29.97ndf": [4, 30, 2],
    "30": [5, 30, 0]
  };
  const [preset, nominal, rateFlag] = frameRateSettings[rate.id] || [2, 25, 0];
  return `  TIMEMODE 5 ${preset} 0 ${nominal} ${rateFlag} -1 0 0`;
}

function buildReaperMarkerProject() {
  const rate = getExportFrameRate();
  const markerLines = getExportTimeline(rate).map(({ marker, seconds }, index) =>
    `  MARKER ${index + 1} ${seconds.toFixed(9)} "${escapeReaperText(formatMidiMarkerName(marker))}" 0`
  );
  const projectLines = [
    '<REAPER_PROJECT 0.1 "7.0" 0 0',
    "  RIPPLE 0",
    "  GROUPOVERRIDE 0 0 0",
    "  AUTOXFADE 1",
    "  TEMPO 120 4 4",
    getReaperTimeMode(rate),
    "  PLAYRATE 1 0 0.25 4",
    ...markerLines,
    ">"
  ];
  return new Blob([projectLines.join("\r\n")], { type: "text/plain;charset=utf-8" });
}

async function makeExportFile(kind) {
  if (kind === "csv") return new File([buildMarkerCsv()], `${getExportFilenameStem("marker-list")}.csv`, { type: "text/csv;charset=utf-8" });
  if (kind === "reaper-csv") return new File([buildReaperMarkerCsv()], `${getExportFilenameStem("reaper-markers")}.csv`, { type: "text/csv;charset=utf-8" });
  if (kind === "reaper-midi") return new File([buildReaperMidi()], `${getExportFilenameStem("reaper-midi")}.mid`, { type: "audio/midi" });
  if (kind === "reaper") return new File([buildReaperMarkerProject()], `${getExportFilenameStem("reaper-project")}.rpp`, { type: "text/plain;charset=utf-8" });
  if (kind === "sequoia-audio") {
    return new File([buildSequoiaAudioMarkerWav()], `${getExportFilenameStem("sequoia-markers")}.wav`, { type: "audio/wav" });
  }
  return new File([buildSmpteMidi()], `${getExportFilenameStem("pro-tools-midi")}.mid`, { type: "audio/midi" });
}

function downloadExportFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Leave the object URL alive long enough for slower mobile download handlers.
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// iPads may identify themselves as Mac computers, so include touch-enabled iPads.
function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// Desktop saves directly; mobile uses the device share sheet when file sharing exists.
async function shareExport(kind) {
  if (kind === "sequoia-audio" && isMobileDevice()) {
    try {
      const { sampleRate, bytesPerSample } = getSequoiaAudioSettings();
      const bytes = getSequoiaEstimatedDataBytes(sampleRate, bytesPerSample);
      if (bytes >= 256 * 1024 * 1024) {
        const label = bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(0)} MB`;
        if (!window.confirm(`This silent marker WAV is about ${label}. Large files may exceed available memory on iPad or iPhone. Continue, or choose a lower sample rate/bit depth?`)) return;
      }
    } catch (error) {
      showToast(error.message || "Choose valid Sequoia audio settings.");
      return;
    }
  }
  let file;
  try {
    file = await makeExportFile(kind);
  } catch (error) {
    logDiagnosticEvent("Export", `${kind} export creation failed (${error.name || "Error"}).`);
    showToast(error.message || "Could not create the export file.");
    return;
  }
  logDiagnosticEvent("Export", `${kind} export file created successfully.`);
  if (!isMobileDevice()) {
    downloadExportFile(file);
    showToast("File downloaded");
    return;
  }

  const shareData = { title: file.name, files: [file] };
  try {
    const canShareFile = navigator.share &&
      (!navigator.canShare || navigator.canShare({ files: [file] }));
    if (canShareFile) {
      await navigator.share(shareData);
      return;
    }
  } catch (error) {
    if (error.name === "AbortError") return;
    logDiagnosticEvent("Export", `System share failed (${error.name || "Error"}); download fallback offered.`);
    showToast("Sharing is unavailable here; downloading the file instead.");
  }
  downloadExportFile(file);
}

function closeSharePanel() {
  sharePanel.hidden = true;
  shareToggleButton.setAttribute("aria-expanded", "false");
}

function closeSessionBackupPanel() {
  sessionBackupPanel.hidden = true;
  sessionBackupOpenButton.setAttribute("aria-expanded", "false");
}

async function exportActiveSessionBackup() {
  try {
    // A portable file is a frozen snapshot; importing it must not add time
    // between export and import as if the browser kept running in the background.
    const backup = makeSessionBackup(sessionNameInput.value, createSessionSnapshot(Date.now(), false));
    const file = new File([JSON.stringify(backup, null, 2)], sessionBackupFilename(sessionNameInput.value), {
      type: "application/json"
    });
    if (isMobileDevice() && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({ title: file.name, files: [file] });
      sessionBackupStatus.textContent = "Session backup shared.";
      return;
    }
    downloadExportFile(file);
    sessionBackupStatus.textContent = `Saved ${file.name}`;
  } catch (error) {
    if (error.name === "AbortError") return;
    sessionBackupStatus.textContent = error.message || "Could not create the session backup.";
  }
}

async function importSessionBackup(file) {
  if (!file) return;
  if ((isRecording || markerLogs.recording.length || markerLogs.concert.length) &&
      !window.confirm("Importing switches the current view to a new saved session. The current session will be saved first. Continue?")) {
    sessionBackupFileInput.value = "";
    return;
  }
  try {
    const imported = parseSessionBackup(await file.text());
    saveSessionBackup();
    isRecording = false;
    cancelStopHold();
    void syncScreenWakeLock();

    const importedName = imported.sessionName || String(imported.snapshot.sessionName || "").slice(0, 80);
    imported.snapshot.sessionName = importedName;
    const savedAt = Date.now();
    imported.snapshot.savedAt = savedAt;
    imported.snapshot.expiresAt = savedAt + SESSION_BACKUP_TTL_MS;
    const memoryId = createSessionMemoryId();
    activeMemoryId = memoryId;
    activeMemoryBaseUpdatedAt = 0;
    activeSessionIsCommitted = Boolean(importedName.trim());
    forkedFromSessionId = null;
    if (!applySessionSnapshot(imported.snapshot)) throw new TypeError("The imported session could not be restored.");
    isRecording = Boolean(activeDawInput && dawTransportPlaying);
    if (activeDawInput) {
      hasStarted = true;
      dawTransportState.textContent = isRecording ? "Playing · tracker active" : "Stopped · tracker paused";
    }
    updateSessionModeUi();
    saveSessionBackup();
    renderSessionMemorySelector();
    updateDisplay();
    sessionBackupStatus.textContent = `Imported “${importedName || "Untitled Session"}” as a new saved session. Existing sessions were kept.`;
    showToast("Session backup imported · existing sessions kept");
  } catch (error) {
    sessionBackupStatus.textContent = error.message || "Could not import this session backup.";
  } finally {
    sessionBackupFileInput.value = "";
  }
}

// Open the browser's permission prompt from the user's Map MIDI action.
async function connectMidi(requireSysex = false, isDawSync = false) {
  midiAccessAttempted = true;
  midiAccessDenied = false;
  if (isDawSync) dawMidiAccessAttempted = true;
  logDiagnosticEvent("MIDI Access", isDawSync ? requireSysex ? "DAW MIDI access requested, including MMC/SysEx." : "DAW MTC MIDI access requested without SysEx." : "Controller MIDI access requested.");
  if (requireSysex) {
    dawMidiAccessAttempted = true;
    updateSysexStatusIndicator();
  } else if (isDawSync) {
    updateSysexStatusIndicator();
  }
  if (!window.isSecureContext) {
    (isDawSync ? dawSyncStatus : midiStatus).textContent = "MIDI requires a secure HTTPS page.";
    if (isDawSync) {
      sysexStatusIndicator.dataset.state = "blocked";
      sysexStatusLabel.textContent = "Secure page required · use HTTPS";
    }
    logDiagnosticEvent("Compatibility", "MIDI access unavailable because this page is not a secure context.");
    updateDiagnostics();
    return;
  }
  if (!navigator.requestMIDIAccess) {
    (isDawSync ? dawSyncStatus : midiStatus).textContent = "Web MIDI is unavailable in this browser. Use the on-screen controls or keyboard shortcuts.";
    if (isDawSync) {
      sysexStatusIndicator.dataset.state = "blocked";
      sysexStatusLabel.textContent = "Web MIDI unavailable in this browser";
    }
    logDiagnosticEvent("Compatibility", "Web MIDI API is unavailable in this browser.");
    updateDiagnostics();
    return;
  }
  if (requireSysex && !midiAccess?.sysexEnabled) {
    try {
      midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      midiAccess.addEventListener("statechange", refreshMidiInputs);
      refreshMidiInputs();
      logDiagnosticEvent("MIDI Access", "MIDI permission granted with SysEx access.");
      updateDiagnostics();
      return;
    } catch (error) {
      try {
        // MTC is ordinary MIDI data. Keep position sync available even when
        // the browser declines SysEx access, which is required for MMC.
        midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        midiAccess.addEventListener("statechange", refreshMidiInputs);
        refreshMidiInputs();
        dawSyncStatus.textContent = `MIDI access granted without SysEx (${error.message}). Select the DAW input for MTC position; MMC Play/Stop is unavailable, so playback is inferred from advancing timecode.`;
        updateSysexStatusIndicator();
        logDiagnosticEvent("MIDI Access", "MIDI permission granted without SysEx; MTC may work but MMC transport is unavailable.");
        return;
      } catch (fallbackError) {
        midiAccessDenied = true;
        dawSyncStatus.textContent = `MIDI access was not granted: ${fallbackError.message}`;
        sysexStatusIndicator.dataset.state = "blocked";
        sysexStatusLabel.textContent = "MIDI permission denied · allow MIDI access";
        logDiagnosticEvent("MIDI Access", "Browser did not grant MIDI permission.");
        updateDiagnostics();
        return;
      }
    }
  }
  if (midiAccess) {
    refreshMidiInputs();
    if (isDawSync) updateSysexStatusIndicator();
    updateDiagnostics();
    return;
  }

  try {
    // Controller mapping only needs standard messages. DAW sync requests
    // System Exclusive access as well so it can read MMC transport commands.
    midiAccess = await navigator.requestMIDIAccess({ sysex: false });
    midiAccess.addEventListener("statechange", refreshMidiInputs);
    refreshMidiInputs();
    if (isDawSync) updateSysexStatusIndicator();
    logDiagnosticEvent("MIDI Access", isDawSync ? "DAW MTC MIDI permission granted." : "Controller MIDI permission granted.");
    updateDiagnostics();
  } catch (error) {
    midiAccessDenied = true;
    (isDawSync ? dawSyncStatus : midiStatus).textContent = `MIDI access was not granted: ${error.message}`;
    if (isDawSync) {
      sysexStatusIndicator.dataset.state = "blocked";
      sysexStatusLabel.textContent = "MIDI permission denied · allow MIDI access";
    }
    logDiagnosticEvent("MIDI Access", `MIDI permission request failed (${error.name || "Error"}).`);
    updateDiagnostics();
  }
}

// Fill the device menu and keep the current selection when possible.
function refreshMidiInputs() {
  const previousId = midiInputSelect.value;
  const previousSequoiaId = dawMidiInputSelect.value;
  const inputs = [...midiAccess.inputs.values()];
  if (previousSequoiaId && !inputs.some((input) => input.id === previousSequoiaId)) {
    dawInputDisconnected = true;
  }
  midiInputSelect.replaceChildren(new Option("Select a MIDI input", ""));
  dawMidiInputSelect.replaceChildren(new Option("Select DAW MIDI input", ""));

  for (const input of inputs) {
    const name = [input.manufacturer, input.name].filter(Boolean).join(" ");
    midiInputSelect.add(new Option(name || "MIDI input", input.id));
    dawMidiInputSelect.add(new Option(name || "MIDI input", input.id));
  }

  if (inputs.some((input) => input.id === previousId)) {
    midiInputSelect.value = previousId;
  } else if (inputs.length === 1) {
    midiInputSelect.value = inputs[0].id;
  }
  if (inputs.some((input) => input.id === previousSequoiaId)) {
    dawMidiInputSelect.value = previousSequoiaId;
  }

  rebindMidiMappingsToAvailableInputs(inputs);
  connectSelectedMidiInput();
  connectSelectedDawInput();
  if (inputs.length === 0) midiStatus.textContent = "No MIDI inputs found. Connect a controller and try again.";
}

// Listen to one selected controller at a time.
function connectSelectedMidiInput() {
  const previousInput = activeMidiInput;
  if (stopHoldSource === "midi") cancelStopHold();
  activeMidiStopKeys.clear();
  activeMidiInput = midiAccess?.inputs.get(midiInputSelect.value) || null;
  heldMidiButtons.clear();
  bindMidiInputs();
  if (activeMidiInput) {
    midiStatus.textContent = `Listening to ${activeMidiInput.name || "MIDI input"}. Choose Learn, then press a controller button.`;
    if (activeMidiInput !== previousInput) logDiagnosticEvent("Controller MIDI", "A controller MIDI input was selected. Device identity is omitted.");
  } else if (midiAccess?.inputs.size) {
    midiStatus.textContent = "Choose the MIDI input connected to your controller.";
  }
}

function connectSelectedDawInput() {
  const previousInput = activeDawInput;
  const selectedInput = midiAccess?.inputs.get(dawMidiInputSelect.value) || null;
  resetMtcDriftRun();
  if (selectedInput && selectedInput === previousInput) {
    dawInputDisconnected = false;
    bindMidiInputs();
    updateSysexStatusIndicator();
    return;
  }
  if (selectedInput && !previousInput) {
    dawInputDisconnected = false;
    elapsedBeforeRun = getElapsedTime();
    isRecording = false;
    dawTransportPlaying = false;
  }
  if (previousInput && previousInput.id !== dawMidiInputSelect.value) {
    elapsedBeforeRun = getDawPosition().milliseconds;
    isRecording = false;
    dawTransportPlaying = false;
  }
  activeDawInput = selectedInput;
  if (activeDawInput) {
    pendingManualSegmentId = null;
    currentManualSegmentId = null;
  }
  latestDawPosition = null;
  lastDawSignalAt = 0;
  lastMtcMovementAt = 0;
  hasReceivedMmcTransport = false;
  dawTransportSource = "unknown";
  mtcTransportStale = false;
  dawNeedsRelock = false;
  hasLoggedFirstTimecode = false;
  diagnosticLastLogged.delete("input-state");
  lastRawDawFrame = null;
  dawDayOffset = 0;
  dawPlaybackDirection = 1;
  detectedMtcRate = null;
  mtcNibbles.fill(null);
  mtcReceivedMask = 0;
  lastMtcPiece = null;
  dawMarkerOffsetFrames = Number(dawFrameOffset.value) || 0;
  if (activeDawInput) {
    logDiagnosticEvent("DAW Input", "A DAW MIDI input was selected. Device identity is omitted.");
    dawTransportState.textContent = "Waiting for DAW";
    dawSyncStatus.textContent = `Listening to ${activeDawInput.name || "MIDI input"} for MTC${isReaperProfile() ? "; Play/Stop inferred from moving MTC" : " and MMC"}.`;
  } else {
    dawTransportState.textContent = "Not connected";
    dawSyncStatus.textContent = "Enable MIDI access, then select the DAW’s virtual MIDI input.";
    dawFrameRate.textContent = "—";
    logDiagnosticEvent("DAW Input", "DAW MIDI input selection cleared.");
  }
  updateSyncConnectionIndicator();
  updateSysexStatusIndicator();
  bindMidiInputs();
  updateDisplay();
  updateDiagnostics();
}

function handleDawInputSelectionChange() {
  dawInputDisconnected = false;
  connectSelectedDawInput();
}

function bindMidiInputs() {
  for (const input of midiBoundInputs) input.onmidimessage = null;
  midiBoundInputs.clear();
  for (const input of [activeMidiInput, activeDawInput]) {
    if (!input || midiBoundInputs.has(input)) continue;
    input.onmidimessage = (event) => {
      if (event.target === activeMidiInput) handleMidiMessage(event);
      if (event.target === activeDawInput) handleDawMidiMessage(event);
    };
    midiBoundInputs.add(input);
  }
}

function handleDawMidiMessage(event) {
  const data = event.data;
  const receivedAt = getInputEventTimestamp(event);
  if (data[0] === 0xf1 && data.length >= 2) {
    lastDawSignalAt = receivedAt;
    updateSyncConnectionIndicator();
    handleMtcQuarterFrame(data, receivedAt);
  } else if (data[0] === 0xf0) {
    lastDawSignalAt = receivedAt;
    updateSyncConnectionIndicator();
    handleMmc(data, receivedAt);
  }
}

function showMidiMappings() {
  document.querySelectorAll("[data-midi-assignment]").forEach((label) => {
    const mapping = midiMappings[label.dataset.midiAssignment];
    if (!mapping) {
      label.textContent = "Not mapped";
      return;
    }
    const control = mapping.kind === "cc" ? `CC ${mapping.number}` : `Note ${mapping.number}`;
    label.textContent = `${control} · Ch ${mapping.channel + 1}`;
  });
}

function getMidiDeviceName(input) {
  return [input?.manufacturer, input?.name].filter(Boolean).join(" ");
}

function rebindMidiMappingsToAvailableInputs(inputs) {
  let changed = false;
  for (const mapping of Object.values(midiMappings)) {
    if (!mapping?.deviceName || inputs.some((input) => input.id === mapping.inputId)) continue;
    const matchingInput = inputs.find((input) => getMidiDeviceName(input) === mapping.deviceName);
    if (matchingInput) {
      mapping.inputId = matchingInput.id;
      changed = true;
    }
  }
  if (changed) saveMidiMappings();
}

function exportMidiPreset() {
  const exportedMappings = Object.fromEntries(
    Object.entries(midiMappings).map(([action, mapping]) => {
      const deviceName = getMidiDeviceName(midiAccess?.inputs.get(mapping.inputId));
      return [action, { ...mapping, deviceName }];
    })
  );
  const preset = {
    format: "take-tracker-midi-preset",
    version: 1,
    exportedAt: new Date().toISOString(),
    mappings: exportedMappings
  };
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = new File(
    [JSON.stringify(preset, null, 2)],
    `take-tracker-midi-preset-${timestamp}.json`,
    { type: "application/json;charset=utf-8" }
  );
  downloadExportFile(file);
  midiStatus.textContent = `Exported ${Object.keys(exportedMappings).length} MIDI mapping(s).`;
}

function validateMidiPreset(preset) {
  if (!preset || typeof preset !== "object" || Array.isArray(preset)) {
    throw new Error("The file must contain a JSON preset object.");
  }
  if (preset.format !== "take-tracker-midi-preset" || preset.version !== 1) {
    throw new Error("This file is not a supported Take Tracker MIDI preset.");
  }
  if (!preset.mappings || typeof preset.mappings !== "object" || Array.isArray(preset.mappings)) {
    throw new Error("The preset is missing its mappings object.");
  }

  const knownActions = new Set(Object.keys(midiActionNames));
  const presetEntries = Object.entries(preset.mappings);
  const importedMappings = {};
  const availableInputs = midiAccess ? [...midiAccess.inputs.values()] : [];

  for (const [action, mapping] of presetEntries) {
    if (!knownActions.has(action)) continue;
    if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) {
      throw new Error(`The ${midiActionNames[action]} mapping is invalid.`);
    }
    if (mapping.kind !== "note" && mapping.kind !== "cc") {
      throw new Error(`The ${midiActionNames[action]} mapping has an invalid control type.`);
    }
    if (!Number.isInteger(mapping.channel) || mapping.channel < 0 || mapping.channel > 15) {
      throw new Error(`The ${midiActionNames[action]} mapping has an invalid channel.`);
    }
    if (!Number.isInteger(mapping.number) || mapping.number < 0 || mapping.number > 127) {
      throw new Error(`The ${midiActionNames[action]} mapping has an invalid note or CC number.`);
    }
    if (typeof mapping.inputId !== "string" || !mapping.inputId) {
      throw new Error(`The ${midiActionNames[action]} mapping is missing its device.`);
    }

    const deviceName = typeof mapping.deviceName === "string" ? mapping.deviceName : "";
    const matchingInput = availableInputs.find((input) => input.id === mapping.inputId) ||
      availableInputs.find((input) => deviceName && getMidiDeviceName(input) === deviceName) ||
      activeMidiInput;
    importedMappings[action] = {
      inputId: matchingInput?.id || mapping.inputId,
      kind: mapping.kind,
      channel: mapping.channel,
      number: mapping.number,
      deviceName
    };
  }

  if (presetEntries.length > 0 && Object.keys(importedMappings).length === 0) {
    throw new Error("The preset contains no supported MIDI actions.");
  }
  return importedMappings;
}

async function importMidiPresetFile(file) {
  if (!file) return;
  try {
    const preset = JSON.parse(await file.text());
    const importedMappings = validateMidiPreset(preset);
    cancelMidiLearning();
    midiMappings = importedMappings;
    const saved = saveMidiMappings();
    showMidiMappings();
    const count = Object.keys(midiMappings).length;
    midiStatus.textContent = `Imported ${count} MIDI mapping(s).${saved ? "" : " Active until this page closes; browser storage is unavailable."}`;
  } catch (error) {
    midiStatus.textContent = `Could not import preset: ${error.message}`;
  } finally {
    midiPresetFileInput.value = "";
  }
}

function persistControllerProfiles() {
  try {
    localStorage.setItem(CONTROLLER_PROFILES_STORAGE_KEY, JSON.stringify(controllerProfiles));
    return true;
  } catch {
    return false;
  }
}

function getControllerProfileSnapshot(name) {
  const profileMappings = Object.fromEntries(Object.entries(midiMappings).map(([action, mapping]) => {
    const deviceName = mapping.deviceName || getMidiDeviceName(midiAccess?.inputs.get(mapping.inputId));
    return [action, { ...mapping, deviceName }];
  }));
  return {
    format: CONTROLLER_PROFILE_FORMAT,
    version: 1,
    name,
    updatedAt: new Date().toISOString(),
    midiMappings: profileMappings,
    keyboardMappings: JSON.parse(JSON.stringify(keyboardMappings))
  };
}

function validateControllerProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile) ||
      profile.format !== CONTROLLER_PROFILE_FORMAT || profile.version !== 1) {
    throw new Error("This file is not a supported Take Tracker controller profile.");
  }
  const name = typeof profile.name === "string" ? profile.name.trim().slice(0, 80) : "";
  if (!name) throw new Error("The profile needs a name.");
  const sourceMidi = profile.midiMappings || {};
  if (typeof sourceMidi !== "object" || Array.isArray(sourceMidi)) throw new Error("The MIDI mapping list is invalid.");
  const midiPreset = Object.fromEntries(Object.entries(sourceMidi).map(([action, mapping]) => [action, mapping]));
  const importedMidi = validateMidiPreset({ format: "take-tracker-midi-preset", version: 1, mappings: midiPreset });
  const sourceKeyboard = profile.keyboardMappings || {};
  if (typeof sourceKeyboard !== "object" || Array.isArray(sourceKeyboard)) throw new Error("The keyboard mapping list is invalid.");
  const importedKeyboard = { ...DEFAULT_KEYBOARD_MAPPINGS };
  for (const [action, mapping] of Object.entries(sourceKeyboard)) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_KEYBOARD_MAPPINGS, action)) continue;
    if (!mapping || typeof mapping.code !== "string" || !mapping.code || mapping.code.length > 40) {
      throw new Error(`The ${midiActionNames[action]} keyboard mapping is invalid.`);
    }
    importedKeyboard[action] = { code: mapping.code, label: typeof mapping.label === "string" ? mapping.label.slice(0, 40) : mapping.code };
  }
  return { format: CONTROLLER_PROFILE_FORMAT, version: 1, name, midiMappings: importedMidi, keyboardMappings: importedKeyboard };
}

function renderControllerProfiles() {
  document.querySelectorAll("[data-profile-select]").forEach((select) => {
    const selectedName = select.value;
    select.replaceChildren(new Option("Choose a saved profile", ""));
    [...controllerProfiles].sort((a, b) => a.name.localeCompare(b.name)).forEach((profile) => {
      select.add(new Option(profile.name, profile.name));
    });
    if (controllerProfiles.some((profile) => profile.name === selectedName)) select.value = selectedName;
  });
}

function setControllerProfileStatus(manager, message) {
  const status = manager.querySelector("[data-profile-status]");
  if (status) status.textContent = message;
}

function saveCurrentControllerProfile(manager) {
  const name = manager.querySelector("[data-profile-name]").value.trim().slice(0, 80);
  if (!name) {
    setControllerProfileStatus(manager, "Enter a profile name first.");
    return;
  }
  const profile = getControllerProfileSnapshot(name);
  const existingIndex = controllerProfiles.findIndex((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (existingIndex >= 0) controllerProfiles[existingIndex] = profile;
  else controllerProfiles.push(profile);
  const saved = persistControllerProfiles();
  renderControllerProfiles();
  manager.querySelector("[data-profile-select]").value = name;
  setControllerProfileStatus(manager, saved
    ? `Saved “${name}” with MIDI and keyboard mappings on this device.`
    : "Could not save. This browser may be out of storage space or have storage disabled.");
}

function loadControllerProfile(manager) {
  const name = manager.querySelector("[data-profile-select]").value;
  const profile = controllerProfiles.find((item) => item.name === name);
  if (!profile) {
    setControllerProfileStatus(manager, "Choose a saved profile to load.");
    return;
  }
  try {
    const validated = validateControllerProfile(profile);
    midiMappings = validated.midiMappings;
    keyboardMappings = validated.keyboardMappings;
    saveMidiMappings();
    saveKeyboardMappings();
    showMidiMappings();
    showKeyboardMappings();
    manager.querySelector("[data-profile-name]").value = validated.name;
    setControllerProfileStatus(manager, `Loaded “${validated.name}”. MIDI devices may need to be reselected on another browser or device.`);
  } catch (error) {
    setControllerProfileStatus(manager, `Could not load profile: ${error.message}`);
  }
}

function deleteControllerProfile(manager) {
  const name = manager.querySelector("[data-profile-select]").value;
  if (!name) {
    setControllerProfileStatus(manager, "Choose a saved profile to delete.");
    return;
  }
  if (!window.confirm(`Delete the saved “${name}” mapping profile? Current mappings will stay active.`)) return;
  controllerProfiles = controllerProfiles.filter((profile) => profile.name !== name);
  const saved = persistControllerProfiles();
  renderControllerProfiles();
  manager.querySelector("[data-profile-name]").value = "";
  setControllerProfileStatus(manager, saved ? `Deleted “${name}”. Current mappings are unchanged.` : "Could not update the saved profile list.");
}

async function exportControllerProfile(manager) {
  const name = manager.querySelector("[data-profile-select]").value;
  const profile = controllerProfiles.find((item) => item.name === name);
  if (!profile) {
    setControllerProfileStatus(manager, "Choose and save a profile before exporting it.");
    return;
  }
  const safeName = profile.name.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "controller-profile";
  const file = new File([JSON.stringify(profile, null, 2)], `take-tracker-${safeName}.json`, { type: "application/json;charset=utf-8" });
  if (isMobileDevice() && navigator.share) {
    try {
      const canShareFile = !navigator.canShare || navigator.canShare({ files: [file] });
      if (canShareFile) {
        await navigator.share({ title: file.name, files: [file] });
        setControllerProfileStatus(manager, `Shared “${profile.name}” as a JSON file.`);
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      setControllerProfileStatus(manager, "Sharing is unavailable; the profile was downloaded instead.");
    }
  }
  downloadExportFile(file);
  setControllerProfileStatus(manager, `Exported “${profile.name}” as a JSON file.`);
}

async function importControllerProfile(file, manager) {
  if (!file) return;
  try {
    const imported = validateControllerProfile(JSON.parse(await file.text()));
    const existingIndex = controllerProfiles.findIndex((item) => item.name.toLocaleLowerCase() === imported.name.toLocaleLowerCase());
    if (existingIndex >= 0) controllerProfiles[existingIndex] = { ...imported, updatedAt: new Date().toISOString() };
    else controllerProfiles.push({ ...imported, updatedAt: new Date().toISOString() });
    const saved = persistControllerProfiles();
    renderControllerProfiles();
    manager.querySelector("[data-profile-select]").value = imported.name;
    manager.querySelector("[data-profile-name]").value = imported.name;
    setControllerProfileStatus(manager, saved
      ? `Imported “${imported.name}”. Select Load to apply it.`
      : "The profile was read but could not be saved in this browser.");
  } catch (error) {
    setControllerProfileStatus(manager, `Could not import profile: ${error.message}`);
  } finally {
    manager.querySelector("[data-profile-file]").value = "";
  }
}

document.querySelectorAll("[data-profile-manager]").forEach((manager) => {
  manager.querySelector("[data-profile-select]").addEventListener("change", (event) => {
    const selected = controllerProfiles.find((profile) => profile.name === event.target.value);
    if (selected) manager.querySelector("[data-profile-name]").value = selected.name;
  });
  manager.addEventListener("click", (event) => {
    const action = event.target.closest("[data-profile-action]")?.dataset.profileAction;
    if (action === "save") saveCurrentControllerProfile(manager);
    if (action === "load") loadControllerProfile(manager);
    if (action === "delete") deleteControllerProfile(manager);
    if (action === "export") exportControllerProfile(manager);
    if (action === "import") manager.querySelector("[data-profile-file]").click();
  });
  manager.querySelector("[data-profile-file]").addEventListener("change", (event) => {
    importControllerProfile(event.target.files[0], manager);
  });
});

function cancelMidiLearning() {
  learningMidiAction = null;
  document.querySelectorAll("[data-midi-learn]").forEach((button) => {
    button.textContent = "Learn";
    button.classList.remove("is-learning");
  });
}

// MIDI status bytes identify note and controller messages; data1 is the
// note/controller number and data2 is the press/value (0–127).
function handleMidiMessage(event) {
  const [status, number, value = 0] = event.data;
  const command = status & 0xf0;
  const channel = status & 0x0f;
  const kind = command === 0xb0
    ? "cc"
    : command === 0x80 || command === 0x90
      ? "note"
      : null;

  if (!kind) return;

  const isPress = kind === "cc"
    ? value > 0
    : command === 0x90 && value > 0;
  const isRelease = kind === "cc"
    ? value === 0
    : command === 0x80 || (command === 0x90 && value === 0);
  const pressKey = `${event.target.id}:${kind}:${channel}:${number}`;

  if (isRelease) {
    heldMidiButtons.delete(pressKey);
    if (activeMidiStopKeys.delete(pressKey) && activeMidiStopKeys.size === 0) {
      finishStopHold("midi");
    }
    return;
  }
  if (!isPress) return;

  // Learn the first pressed note or CC from the currently selected device.
  if (learningMidiAction) {
    midiMappings[learningMidiAction] = {
      inputId: event.target.id,
      deviceName: getMidiDeviceName(event.target),
      kind,
      channel,
      number
    };
    // Do not fire the action from the same press used to learn it.
    heldMidiButtons.add(pressKey);
    const saved = saveMidiMappings();
    midiStatus.textContent = `${midiActionNames[learningMidiAction]} mapped to ${kind === "cc" ? "CC" : "Note"} ${number}, channel ${channel + 1}.${saved ? "" : " It will not be remembered after this page closes."}`;
    learningMidiAction = null;
    document.querySelectorAll("[data-midi-learn]").forEach((button) => {
      button.textContent = "Learn";
      button.classList.remove("is-learning");
    });
    showMidiMappings();
    return;
  }

  if (heldMidiButtons.has(pressKey)) return;
  const matchedAction = Object.entries(midiMappings).find(([action, mapping]) =>
    isControllerActionAvailable(action) &&
    mapping.inputId === event.target.id &&
    mapping.kind === kind &&
    mapping.channel === channel &&
    mapping.number === number
  )?.[0];

  if (matchedAction && midiActions[matchedAction]) {
    heldMidiButtons.add(pressKey);
    runWithInputTimestamp(event, "midi", () => midiActions[matchedAction]());
  } else if (matchedAction === "stop") {
    heldMidiButtons.add(pressKey);
    activeMidiStopKeys.add(pressKey);
    runWithInputTimestamp(event, "midi", () => beginStopHold("midi"));
  }
}

document.querySelector("#midi-connect").addEventListener("click", () => connectMidi(false));
midiInputSelect.addEventListener("change", connectSelectedMidiInput);
document.querySelector("#daw-midi-connect").addEventListener("click", () => connectMidi(!isReaperProfile(), true));
dawMidiInputSelect.addEventListener("change", handleDawInputSelectionChange);
dawSourceSelect.addEventListener("change", updateDawProfileUi);
dawFrameRateOverride.addEventListener("change", () => {
  if (latestDawPosition !== null) {
    updateDisplay();
    renderActiveMarkerLog();
  }
});
function setConfiguredFreeRunFrameRate(value) {
  if (!FRAME_RATES[value]) return;
  const clearedRetimeUndo = Boolean(retimeUndo);
  retimeUndo = null;
  freeRunFrameRateSelect.value = value;
  mainFreeRunFrameRateSelect.value = value;
  const rate = FRAME_RATES[value];
  try { localStorage.setItem(FREE_RUN_FRAME_RATE_KEY, rate.id); } catch { /* The current selection remains usable until the page closes. */ }
  if (localSessionFrameRate) {
    showToast(`Rate locked at ${localSessionFrameRate.label}; reset to use ${rate.label}`);
  } else {
    updateDisplay();
    showToast(`Free-run frame rate set to ${rate.label}`);
  }
  closeToolsMenu();
  updateDiagnostics();
  if (clearedRetimeUndo) scheduleSessionBackup();
}
freeRunFrameRateSelect.addEventListener("change", () => setConfiguredFreeRunFrameRate(freeRunFrameRateSelect.value));
noiseDelayModeSelect.addEventListener("change", saveNoiseMarkerDelaySetting);
noiseDelaySecondsInput.addEventListener("change", saveNoiseMarkerDelaySetting);
mainFreeRunFrameRateSelect.addEventListener("change", () => setConfiguredFreeRunFrameRate(mainFreeRunFrameRateSelect.value));
retimeSessionButton.addEventListener("click", openRetimeDialog);
retimeFrameRateSelect.addEventListener("change", updateRetimeDialog);
retimeApplyButton.addEventListener("click", applySessionRetime);
retimeUndoButton.addEventListener("click", undoSessionRetime);
retimeCancelButton.addEventListener("click", () => retimeDialog.close());
retimeCloseButton.addEventListener("click", () => retimeDialog.close());
retimeDialog.addEventListener("click", (event) => {
  if (event.target === retimeDialog) retimeDialog.close();
});
dawFrameOffset.addEventListener("input", () => {
  dawMarkerOffsetFrames = Math.max(-100, Math.min(100, Math.trunc(Number(dawFrameOffset.value) || 0)));
  if (latestDawPosition !== null) updateDisplay();
});
document.querySelector("#midi-preset-export").addEventListener("click", exportMidiPreset);
document.querySelector("#midi-preset-import").addEventListener("click", () => midiPresetFileInput.click());
midiPresetFileInput.addEventListener("change", () => importMidiPresetFile(midiPresetFileInput.files[0]));

document.querySelectorAll("[data-midi-learn]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!activeMidiInput) {
      midiStatus.textContent = "Connect MIDI and select an input before learning a control.";
      return;
    }
    learningMidiAction = button.dataset.midiLearn;
    document.querySelectorAll("[data-midi-learn]").forEach((learnButton) => {
      learnButton.textContent = "Learn";
      learnButton.classList.remove("is-learning");
    });
    button.textContent = "Press control…";
    button.classList.add("is-learning");
    midiStatus.textContent = `Press the controller button for ${midiActionNames[learningMidiAction]}.`;
  });
});

function closeToolsMenu() {
  toolsMenu.hidden = true;
  toolsMenuButton.setAttribute("aria-expanded", "false");
}

toolsMenuButton.addEventListener("click", () => {
  const open = toolsMenu.hidden;
  toolsMenu.hidden = !open;
  toolsMenuButton.setAttribute("aria-expanded", String(open));
});

midiMapButton.addEventListener("click", () => {
  closeToolsMenu();
  closeSessionBackupPanel();
  const isOpen = !midiMapPanel.hidden;
  midiMapPanel.hidden = isOpen;
  midiMapButton.setAttribute("aria-expanded", String(!isOpen));
  keyboardControllerPanel.hidden = true;
  keyboardControllerButton.setAttribute("aria-expanded", "false");
  if (!isOpen) {
    dawSyncPanel.hidden = true;
    dawSyncButton.setAttribute("aria-expanded", "false");
  }
  if (isOpen) cancelMidiLearning();
});

keyboardControllerButton.addEventListener("click", () => {
  closeToolsMenu();
  closeSessionBackupPanel();
  const isOpen = !keyboardControllerPanel.hidden;
  keyboardControllerPanel.hidden = isOpen;
  keyboardControllerButton.setAttribute("aria-expanded", String(!isOpen));
  midiMapPanel.hidden = true;
  dawSyncPanel.hidden = true;
  midiMapButton.setAttribute("aria-expanded", "false");
  dawSyncButton.setAttribute("aria-expanded", "false");
  cancelMidiLearning();
  if (isOpen) cancelKeyboardLearning();
  else {
    showKeyboardMappings();
    setKeyboardControllerStatus("Waiting for keyboard input. The browser cannot detect whether a keyboard is connected until it sends a key.");
  }
});

document.querySelectorAll("[data-keyboard-learn]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.keyboardLearn;
    if (learningKeyboardAction === action) {
      cancelKeyboardLearning();
      setKeyboardControllerStatus("Key learning canceled.");
    } else {
      beginKeyboardLearning(action);
    }
  });
});

dawSyncButton.addEventListener("click", () => {
  closeToolsMenu();
  const isOpen = !dawSyncPanel.hidden;
  dawSyncPanel.hidden = isOpen;
  dawSyncButton.setAttribute("aria-expanded", String(!isOpen));
  midiMapPanel.hidden = true;
  keyboardControllerPanel.hidden = true;
  closeSessionBackupPanel();
  midiMapButton.setAttribute("aria-expanded", "false");
  keyboardControllerButton.setAttribute("aria-expanded", "false");
  cancelMidiLearning();
  cancelKeyboardLearning();
});

document.querySelector("#daw-sync-close").addEventListener("click", () => {
  dawSyncPanel.hidden = true;
  dawSyncButton.setAttribute("aria-expanded", "false");
});

sessionBackupOpenButton.addEventListener("click", () => {
  closeToolsMenu();
  midiMapPanel.hidden = true;
  keyboardControllerPanel.hidden = true;
  dawSyncPanel.hidden = true;
  midiMapButton.setAttribute("aria-expanded", "false");
  keyboardControllerButton.setAttribute("aria-expanded", "false");
  dawSyncButton.setAttribute("aria-expanded", "false");
  cancelMidiLearning();
  cancelKeyboardLearning();
  const isOpen = !sessionBackupPanel.hidden;
  sessionBackupPanel.hidden = isOpen;
  sessionBackupOpenButton.setAttribute("aria-expanded", String(!isOpen));
});
sessionBackupCloseButton.addEventListener("click", closeSessionBackupPanel);
sessionBackupExportButton.addEventListener("click", exportActiveSessionBackup);
sessionBackupImportButton.addEventListener("click", () => sessionBackupFileInput.click());
sessionBackupFileInput.addEventListener("change", () => importSessionBackup(sessionBackupFileInput.files?.[0]));

document.querySelector("#midi-map-close").addEventListener("click", () => {
  midiMapPanel.hidden = true;
  midiMapButton.setAttribute("aria-expanded", "false");
  cancelMidiLearning();
});

document.querySelector("#keyboard-controller-close").addEventListener("click", () => {
  keyboardControllerPanel.hidden = true;
  keyboardControllerButton.setAttribute("aria-expanded", "false");
  cancelKeyboardLearning();
});

document.querySelector("#keyboard-controller-clear").addEventListener("click", () => {
  keyboardMappings = { ...DEFAULT_KEYBOARD_MAPPINGS };
  saveKeyboardMappings();
  showKeyboardMappings();
  cancelKeyboardLearning();
  setKeyboardControllerStatus("Default shortcuts restored: R, S, T, F, P, M, I, N.");
});

document.querySelector("#midi-clear-mappings").addEventListener("click", () => {
  midiMappings = {};
  try {
    localStorage.removeItem("takeManagerMidiMappings");
  } catch {
    // The in-memory mappings are still cleared if browser storage is blocked.
  }
  showMidiMappings();
  midiStatus.textContent = "All MIDI mappings cleared.";
});

shareToggleButton.addEventListener("click", () => {
  closeSessionBackupPanel();
  sharePanel.hidden = !sharePanel.hidden;
  shareToggleButton.setAttribute("aria-expanded", String(!sharePanel.hidden));
  shareModeNote.textContent = `${sessionMode === "concert" ? "Live Concert" : "Recording Session"} markers`;
  if (!sharePanel.hidden) updateSequoiaSizeEstimate();
});
sequoiaSampleRateSelect.addEventListener("change", updateSequoiaSizeEstimate);
sequoiaBitDepthSelect.addEventListener("change", updateSequoiaSizeEstimate);
document.querySelector("#share-close").addEventListener("click", closeSharePanel);
document.querySelector("#share-csv-button").addEventListener("click", () => shareExport("csv"));
document.querySelector("#share-midi-button").addEventListener("click", () => shareExport("midi"));
document.querySelector("#share-reaper-csv-button").addEventListener("click", () => shareExport("reaper-csv"));
document.querySelector("#share-reaper-midi-button").addEventListener("click", () => shareExport("reaper-midi"));
document.querySelector("#share-sequoia-button").addEventListener("click", () => shareExport("sequoia-audio"));
document.querySelector("#share-reaper-button").addEventListener("click", () => shareExport("reaper"));
modeToggleButton.addEventListener("click", toggleSessionMode);
themeToggleButton.addEventListener("click", () => {
  setColorTheme(themeToggleButton.getAttribute("aria-pressed") === "true" ? "dark" : "light");
});
document.querySelector("#record-button").addEventListener("click", (event) => runWithInputTimestamp(event, getUiInputSource(event), toggleRecording));
stopButton.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  if (stopButton.setPointerCapture) {
    try {
      stopButton.setPointerCapture(event.pointerId);
    } catch {
      // The hold still works when pointer capture is unavailable.
    }
  }
  runWithInputTimestamp(event, getUiInputSource(event), () => beginStopHold("pointer"));
});
stopButton.addEventListener("pointerup", () => finishStopHold("pointer"));
stopButton.addEventListener("pointercancel", () => finishStopHold("pointer"));
stopButton.addEventListener("lostpointercapture", () => finishStopHold("pointer"));
stopButton.addEventListener("keydown", (event) => {
  if ((event.key === " " || event.key === "Enter") && !event.repeat) {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", () => beginStopHold("button-keyboard"));
  }
});
stopButton.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "Enter") finishStopHold("button-keyboard");
});
stopButton.addEventListener("blur", () => {
  if (stopHoldSource === "button-keyboard") cancelStopHold();
});
window.addEventListener("blur", handleWindowBlur);
document.querySelector("#take-button").addEventListener("click", (event) => runWithInputTimestamp(event, getUiInputSource(event), markTake));
document.querySelector("#false-button").addEventListener("click", (event) => runWithInputTimestamp(event, getUiInputSource(event), markFalseTake));
bindLongPressMarkerAction(document.querySelector("#piece-button"), markNewPiece, () => skipConcertNumber("piece"));
bindLongPressMarkerAction(document.querySelector("#movement-button"), markMovement, () => skipConcertNumber("movement"));
document.querySelector("#intermission-button").addEventListener("click", (event) => runWithInputTimestamp(event, getUiInputSource(event), markIntermission));
document.querySelector("#noise-button").addEventListener("click", (event) => runWithInputTimestamp(event, getUiInputSource(event), markNoise));
sessionStartTimecodeInput.addEventListener("input", () => {
  const cursor = sessionStartTimecodeInput.selectionStart ?? sessionStartTimecodeInput.value.length;
  const digitsBeforeCursor = countTimecodeDigits(sessionStartTimecodeInput.value.slice(0, cursor));
  sessionStartTimecodeInput.value = formatManualTimecodeWhileTyping(sessionStartTimecodeInput.value, getLocalSessionFrameRate());
  const nextCursor = caretAfterTimecodeDigits(sessionStartTimecodeInput.value, digitsBeforeCursor);
  sessionStartTimecodeInput.setSelectionRange(nextCursor, nextCursor);
});
sessionStartApplyButton.addEventListener("click", saveSessionStartTimecode);
sessionStartClearButton.addEventListener("click", clearSessionStartTimecode);
logToggle.addEventListener("click", toggleHistory);

document.querySelector("#reset-button").addEventListener("click", () => {
  const hasSessionName = Boolean(sessionNameInput.value.trim() || activeSessionIsCommitted);
  if (hasSessionName) {
    if (window.confirm("This session has a name. Keep it in Saved Sessions and start a blank session?")) createNewSessionMemory();
    return;
  }
  if (window.confirm("Reset this unnamed session and clear its marker histories, counters, and offsets? Named saved sessions will remain available.")) resetSession();
});
sessionNameInput.addEventListener("input", () => {
  const selectedMemory = [...savedSessionsList.options].find((option) => option.value === sessionNameInput.value);
  if (selectedMemory?.dataset.memoryId) {
    switchSessionMemory(selectedMemory.dataset.memoryId);
    return;
  }
  if (forkedFromSessionId && sessionNameInput.value.trim() === String(sessionMemories.find((memory) => memory.id === forkedFromSessionId)?.name ?? "").trim()) {
    const draftId = activeMemoryId;
    sessionMemories = sessionMemories.filter((memory) => memory.id !== draftId);
    activeMemoryId = forkedFromSessionId;
    activeMemoryBaseUpdatedAt = Number(sessionMemories.find((memory) => memory.id === activeMemoryId)?.updatedAt) || 0;
    forkedFromSessionId = null;
    activeSessionIsCommitted = true;
  } else {
    forkActiveSessionBeforeRename(sessionNameInput.value);
  }
  updateSessionMemoryActionButton();
  scheduleSessionBackup();
});
newSessionButton.addEventListener("click", () => {
  if (activeSessionIsCommitted && sessionNameInput.value.trim()) createNewSessionMemory();
  else saveCurrentSessionMemory();
});

betaPanelCloseButton.addEventListener("click", closeBetaPanel);
betaPanelFooterCloseButton.addEventListener("click", closeBetaPanel);
document.querySelectorAll("[data-start-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    const requestedMode = button.dataset.startMode;
    const shouldBeConcert = requestedMode === "concert";
    if ((sessionMode === "concert") !== shouldBeConcert) toggleSessionMode();
    try {
      if (welcomeDontShowCheckbox.checked) localStorage.setItem("takeTrackerWelcomeDismissed", "1");
      sessionStorage.setItem("takeTrackerWelcomeSeen", "1");
    } catch { /* The mode choice still works when browser storage is unavailable. */ }
    scheduleSessionBackup();
    welcomeDialog.close();
  });
});
betaPanel.addEventListener("click", (event) => {
  if (event.target === betaPanel) closeBetaPanel();
});

developerLogoTrigger.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  if (developerLogoTrigger.setPointerCapture) {
    try {
      developerLogoTrigger.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional; release and cancel events still handle a normal hold.
    }
  }
  startDeveloperLogoHold(`pointer-${event.pointerId}`);
});
developerLogoTrigger.addEventListener("pointerup", (event) => finishDeveloperLogoHold(`pointer-${event.pointerId}`));
developerLogoTrigger.addEventListener("pointercancel", (event) => finishDeveloperLogoHold(`pointer-${event.pointerId}`));
developerLogoTrigger.addEventListener("lostpointercapture", (event) => finishDeveloperLogoHold(`pointer-${event.pointerId}`));
developerLogoTrigger.addEventListener("keydown", (event) => {
  if ((event.key === " " || event.key === "Enter") && !event.repeat) {
    event.preventDefault();
    startDeveloperLogoHold("keyboard");
  }
});
developerLogoTrigger.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "Enter") finishDeveloperLogoHold("keyboard");
});
developerLogoTrigger.addEventListener("blur", () => {
  if (developerLogoHoldSource === "keyboard") cancelDeveloperLogoHold();
});

// Keyboard shortcuts mirror the labels on the controls. Ignore typing contexts
// so shortcuts do not interfere if you later add a notes field to this page.
document.addEventListener("keydown", (event) => {
  const typing = event.target.matches("input, textarea, select, [contenteditable='true']");
  const key = event.key.toLowerCase();
  const hasModifier = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
  if (!typing) noteKeyboardInput(event);

  // Hidden developer overview: hold D and B together for three seconds.
  // Typing fields and modified shortcuts are deliberately excluded.
  if (betaPanel.open || welcomeDialog.open) return;
  if ((key === "d" || key === "b") && !typing && !hasModifier) {
    betaChordKeys.add(key);
    if (betaChordKeys.has("d") && betaChordKeys.has("b") && !betaChordActive) {
      betaChordActive = true;
      event.preventDefault();
      betaChordHoldTimer = window.setTimeout(() => {
        betaChordHoldTimer = null;
        if (betaChordActive && betaChordKeys.has("d") && betaChordKeys.has("b") && !betaPanel.open) {
          betaPanel.showModal();
        }
      }, 3000);
    }
    return;
  }
  if (betaChordActive) {
    event.preventDefault();
    return;
  }
  if (learningKeyboardAction && !event.repeat) {
    if (typing) return;
    event.preventDefault();
    learnKeyboardMapping(event);
    return;
  }
  if (typing || event.repeat || hasModifier) return;

  const mappedKeyboardAction = Object.entries(keyboardMappings).find(([action, mapping]) =>
    mapping?.code === event.code && isControllerActionAvailable(action)
  )?.[0];
  if (mappedKeyboardAction) {
    event.preventDefault();
    event.stopImmediatePropagation();
    runKeyboardControllerAction(mappedKeyboardAction, event.code, event);
    return;
  }

  if (key === "r") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", toggleRecording);
  } else if (key === "s") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", () => beginStopHold("keyboard"));
  } else if (key === "t" && sessionMode === "recording") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markTake);
    showToast("Take marker added");
  } else if (key === "f" && sessionMode === "recording") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markFalseTake);
    showToast("False Take marker added");
  } else if (key === "p" && sessionMode === "concert") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markNewPiece);
    showToast("New Piece marker added");
  } else if (key === "m" && sessionMode === "concert") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markMovement);
    showToast("Movement marker added");
  } else if (key === "i" && sessionMode === "concert") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markIntermission);
    showToast("Intermission marker added");
  } else if (key === "n") {
    event.preventDefault();
    runWithInputTimestamp(event, "keyboard", markNoise);
    showToast("Noise marker added");
  }
});

document.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  if (keyboardStopCodes.delete(event.code)) finishStopHold("keyboard-controller");
  if (key === "d" || key === "b") {
    releaseBetaChordKey(key);
    return;
  }
  if (!betaPanel.open && key === "s") finishStopHold("keyboard");
});

// Refresh the local clock and interpolate between DAW timecode updates.
window.setInterval(() => {
  const clockNow = performance.now();
  const refreshGap = clockNow - clockRefreshLastAt;
  clockRefreshGaps.push(refreshGap);
  if (clockRefreshGaps.length > 20) clockRefreshGaps.shift();
  clockRefreshGapCount += 1;
  clockRefreshGapTotalMs += refreshGap;
  clockRefreshGapMaxMs = Math.max(clockRefreshGapMaxMs, refreshGap);
  clockRefreshLastAt = clockNow;
  if (activeDawInput && (activeDawInput.state === "disconnected" || (lastDawSignalAt && performance.now() - lastDawSignalAt > 2000))) {
    updateSyncConnectionIndicator();
  }
  if (activeDawInput && dawTransportPlaying) {
    const signalStalled = hasReceivedMmcTransport
      ? !lastDawSignalAt || performance.now() - lastDawSignalAt > 1500
      : lastMtcMovementAt
        ? performance.now() - lastMtcMovementAt > 750
        : lastDawSignalAt && performance.now() - lastDawSignalAt > 1500;
    if (signalStalled) {
      const hadExplicitMmcPlay = hasReceivedMmcTransport && dawTransportPlaying;
      setDawTransport(false, undefined, "MTC timeout");
      mtcTransportStale = hadExplicitMmcPlay;
      lastDawSignalAt = performance.now() - 2500;
      updateSyncConnectionIndicator();
      dawTransportState.textContent = "MTC stopped · tracker paused";
      dawSyncStatus.textContent = "MTC stopped advancing, so the tracker paused. Check the route and enable Send MMC for explicit transport state.";
    } else {
      updateDawSyncDisplay();
      updateDisplay();
    }
  } else if (isRecording) {
    updateDisplay();
  }
}, 50);

window.setInterval(() => {
  if (betaPanel.open) updateDiagnostics();
}, 500);

window.setInterval(() => {
  if (isRecording) saveSessionBackup();
}, 1000);

const restoredSession = restoreSessionBackup();
updateSessionModeUi();
if (restoredSession && (markerLogs.concert.length || markerLogs.recording.length)) {
  showToast("Saved markers restored · clock paused");
}
if (restoredSession) scheduleSessionBackup();
updateBrowserControllerOptions();
const initialTheme = getSavedThemePreference() || "dark";
setColorTheme(initialTheme, false);
updateDisplay();
updateDawProfileUi();
showMidiMappings();
showKeyboardMappings();
renderControllerProfiles();
renderDiagnosticLog();
updateDiagnostics();
logDiagnosticEvent("Diagnostics", "Developer diagnostics initialized. No marker or device identity data is collected.");
const welcomeCookies = document.cookie.split("; ");
let hasDismissedWelcome = false;
let hasSeenWelcomeThisSession = false;
try {
  hasDismissedWelcome = localStorage.getItem("takeTrackerWelcomeDismissed") === "1";
  hasSeenWelcomeThisSession = sessionStorage.getItem("takeTrackerWelcomeSeen") === "1";
} catch { /* Existing cookies can still preserve the welcome choice below. */ }
const hadDismissedWelcomeCookie = welcomeCookies.some((entry) => entry.startsWith("takeTrackerWelcomeDismissed=1"));
const hadSeenWelcomeCookie = welcomeCookies.some((entry) => entry.startsWith("takeTrackerWelcomeSeen=1"));
const hadSessionBackupCookie = welcomeCookies.some((entry) => entry.startsWith("takeTrackerSessionBackup="));
if (hadDismissedWelcomeCookie || hadSeenWelcomeCookie) {
  try {
    if (hadDismissedWelcomeCookie) {
      localStorage.setItem("takeTrackerWelcomeDismissed", "1");
      hasDismissedWelcome = true;
    }
    if (hadSeenWelcomeCookie) {
      sessionStorage.setItem("takeTrackerWelcomeSeen", "1");
      hasSeenWelcomeThisSession = true;
    }
    document.cookie = "takeTrackerWelcomeDismissed=; Max-Age=0; Path=/; SameSite=Lax";
    document.cookie = "takeTrackerWelcomeSeen=; Max-Age=0; Path=/; SameSite=Lax";
  } catch { /* The legacy cookie values still prevent an unexpected welcome below. */ }
  hasDismissedWelcome ||= hadDismissedWelcomeCookie;
  hasSeenWelcomeThisSession ||= hadSeenWelcomeCookie;
}
if (hadSessionBackupCookie) {
  try { document.cookie = "takeTrackerSessionBackup=; Max-Age=0; Path=/; SameSite=Lax"; } catch { /* The redundant legacy marker expires on its own. */ }
}
if (!hasDismissedWelcome && !hasSeenWelcomeThisSession) {
  welcomeDialog.showModal();
}
