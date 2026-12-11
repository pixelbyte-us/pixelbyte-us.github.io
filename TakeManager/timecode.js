/*
 * Pure timecode helpers shared by live tracking, editing, and export code.
 * No browser state or DOM access belongs in this module.
 */
export const FRAME_RATES = Object.freeze({
  "23.976": { id: "23.976", code: 0, fps: 24000 / 1001, nominal: 24, dropFrame: false, label: "23.976 fps" },
  "24": { id: "24", code: 0, fps: 24, nominal: 24, dropFrame: false, label: "24 fps" },
  "25": { id: "25", code: 1, fps: 25, nominal: 25, dropFrame: false, label: "25 fps" },
  "29.97ndf": { id: "29.97ndf", code: 3, fps: 30000 / 1001, nominal: 30, dropFrame: false, label: "29.97 fps non-drop" },
  "29.97df": { id: "29.97df", code: 2, fps: 30000 / 1001, nominal: 30, dropFrame: true, label: "29.97 fps drop-frame" },
  "30": { id: "30", code: 3, fps: 30, nominal: 30, dropFrame: false, label: "30 fps non-drop" }
});

export const MTC_FRAME_RATES = [FRAME_RATES["24"], FRAME_RATES["25"], FRAME_RATES["29.97df"], FRAME_RATES["30"]];

export function convertFrameIndex(frameIndex, fromRate, toRate) {
  if (!Number.isFinite(frameIndex) || !fromRate?.fps || !toRate?.fps) return null;
  return Math.max(0, Math.round(frameIndex * toRate.fps / fromRate.fps));
}

export function formatElapsedTimecode(milliseconds, rate) {
  const frameIndex = Math.floor(Math.max(0, milliseconds) * rate.fps / 1000);
  return frameIndexToTimecode(frameIndex, rate, false);
}

export function rateFromCode(code) {
  return MTC_FRAME_RATES[code] || null;
}

export function rateById(rateId) {
  return rateId ? FRAME_RATES[rateId] || null : null;
}

export function timecodeToFrameIndex(hours, minutes, seconds, frames, rate) {
  const nominal = rate.nominal || Math.round(rate.fps);
  const nominalFrames = ((hours * 3600 + minutes * 60 + seconds) * nominal) + frames;
  if (!rate.dropFrame) return nominalFrames;
  const totalMinutes = hours * 60 + minutes;
  return nominalFrames - 2 * (totalMinutes - Math.floor(totalMinutes / 10));
}

export function normalizeManualTimecode(value, rate) {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Enter a starting timecode.");
  let fields;
  if (/[:;]/.test(trimmed)) {
    fields = trimmed.split(/[:;]/);
    if (fields.length > 4 || fields.some((field) => !/^\d{0,2}$/.test(field))) {
      throw new Error("Use up to four timecode fields, with no more than two digits each.");
    }
    fields = fields.map((field) => field.padStart(2, "0"));
    while (fields.length < 4) fields.push("00");
  } else {
    if (!/^\d{0,8}$/.test(trimmed)) throw new Error("Enter up to eight digits for HHMMSSFF.");
    const digits = trimmed.padStart(8, "0");
    fields = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6), digits.slice(6, 8)];
  }
  const separator = rate.dropFrame ? ";" : ":";
  return `${fields[0]}:${fields[1]}:${fields[2]}${separator}${fields[3]}`;
}

export function formatManualTimecodeWhileTyping(value, rate) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  if (digits.length <= 6) return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4)}`;
  const frameSeparator = rate.dropFrame ? ";" : ":";
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4, 6)}${frameSeparator}${digits.slice(6)}`;
}

export function countTimecodeDigits(value) {
  return value.replace(/\D/g, "").length;
}

export function caretAfterTimecodeDigits(value, digitCount) {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) seen += 1;
    if (seen === digitCount) return index + 1;
  }
  return value.length;
}

export function parseManualTimecode(value, rate) {
  const normalized = normalizeManualTimecode(value, rate);
  const match = /^(\d{2}):([0-5]\d):([0-5]\d)([:;])(\d{2})$/.exec(normalized);
  if (!match) throw new Error("Enter timecode as HH:MM:SS:FF.");
  const [, hoursText, minutesText, secondsText, , framesText] = match;
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  const seconds = Number(secondsText);
  const frames = Number(framesText);
  if (hours > 23) throw new Error("Hours must be between 00 and 23.");
  if (frames >= rate.nominal) throw new Error(`Frames must be between 00 and ${String(rate.nominal - 1).padStart(2, "0")} at this rate.`);
  if (rate.dropFrame && minutes % 10 !== 0 && seconds === 0 && frames < 2) {
    throw new Error("That frame number is skipped in 29.97 drop-frame timecode.");
  }
  return timecodeToFrameIndex(hours, minutes, seconds, frames, rate);
}

export function frameIndexToTimecode(frameIndex, rate, wrapHours = true) {
  const nominal = rate.nominal || Math.round(rate.fps);
  let labelFrames = Math.max(0, Math.floor(frameIndex));
  if (rate.dropFrame) {
    const framesPerTenMinutes = 17982;
    const block = Math.floor(labelFrames / framesPerTenMinutes);
    const remainder = labelFrames % framesPerTenMinutes;
    const droppedMinutes = remainder < 1800 ? 0 : Math.min(9, Math.floor((remainder - 1800) / 1798) + 1);
    labelFrames += block * 18 + droppedMinutes * 2;
  }
  const frame = labelFrames % nominal;
  const wholeSeconds = Math.floor(labelFrames / nominal);
  const seconds = wholeSeconds % 60;
  const minutes = Math.floor(wholeSeconds / 60) % 60;
  const totalHours = Math.floor(wholeSeconds / 3600);
  const hours = wrapHours ? totalHours % 24 : totalHours;
  const separator = rate.dropFrame ? ";" : ":";
  return `${[hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":")}${separator}${String(frame).padStart(2, "0")}`;
}
