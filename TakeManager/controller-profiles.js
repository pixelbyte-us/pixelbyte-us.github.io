/* Pure validation and serialization for portable controller presets. */
export const CONTROLLER_PROFILE_FORMAT = "take-tracker-controller-profile";
export const MIDI_PRESET_FORMAT = "take-tracker-midi-preset";

function actionName(action, actionNames) {
  return actionNames[action] || action;
}

export function validateMidiPreset(preset, {
  actionNames,
  availableInputs = [],
  activeInput = null,
  getDeviceName = () => ""
}) {
  if (!preset || typeof preset !== "object" || Array.isArray(preset)) {
    throw new Error("The file must contain a JSON preset object.");
  }
  if (preset.format !== MIDI_PRESET_FORMAT || preset.version !== 1) {
    throw new Error("This file is not a supported Take Tracker MIDI preset.");
  }
  if (!preset.mappings || typeof preset.mappings !== "object" || Array.isArray(preset.mappings)) {
    throw new Error("The preset is missing its mappings object.");
  }

  const knownActions = new Set(Object.keys(actionNames));
  const presetEntries = Object.entries(preset.mappings);
  const importedMappings = {};
  for (const [action, mapping] of presetEntries) {
    if (!knownActions.has(action)) continue;
    if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) {
      throw new Error(`The ${actionName(action, actionNames)} mapping is invalid.`);
    }
    if (mapping.kind !== "note" && mapping.kind !== "cc") {
      throw new Error(`The ${actionName(action, actionNames)} mapping has an invalid control type.`);
    }
    if (!Number.isInteger(mapping.channel) || mapping.channel < 0 || mapping.channel > 15) {
      throw new Error(`The ${actionName(action, actionNames)} mapping has an invalid channel.`);
    }
    if (!Number.isInteger(mapping.number) || mapping.number < 0 || mapping.number > 127) {
      throw new Error(`The ${actionName(action, actionNames)} mapping has an invalid note or CC number.`);
    }
    if (typeof mapping.inputId !== "string" || !mapping.inputId) {
      throw new Error(`The ${actionName(action, actionNames)} mapping is missing its device.`);
    }

    const deviceName = typeof mapping.deviceName === "string" ? mapping.deviceName : "";
    const matchingInput = availableInputs.find((input) => input.id === mapping.inputId) ||
      availableInputs.find((input) => deviceName && getDeviceName(input) === deviceName) ||
      activeInput;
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

export function validateControllerProfile(profile, {
  actionNames,
  defaultKeyboardMappings,
  availableInputs = [],
  activeInput = null,
  getDeviceName = () => ""
}) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile) ||
      profile.format !== CONTROLLER_PROFILE_FORMAT || profile.version !== 1) {
    throw new Error("This file is not a supported Take Tracker controller profile.");
  }
  const name = typeof profile.name === "string" ? profile.name.trim().slice(0, 80) : "";
  if (!name) throw new Error("The profile needs a name.");
  const sourceMidi = profile.midiMappings || {};
  if (typeof sourceMidi !== "object" || Array.isArray(sourceMidi)) throw new Error("The MIDI mapping list is invalid.");
  const importedMidi = validateMidiPreset({ format: MIDI_PRESET_FORMAT, version: 1, mappings: { ...sourceMidi } }, {
    actionNames, availableInputs, activeInput, getDeviceName
  });
  const sourceKeyboard = profile.keyboardMappings || {};
  if (typeof sourceKeyboard !== "object" || Array.isArray(sourceKeyboard)) throw new Error("The keyboard mapping list is invalid.");
  const importedKeyboard = { ...defaultKeyboardMappings };
  for (const [action, mapping] of Object.entries(sourceKeyboard)) {
    if (!Object.prototype.hasOwnProperty.call(defaultKeyboardMappings, action)) continue;
    if (!mapping || typeof mapping.code !== "string" || !mapping.code || mapping.code.length > 40) {
      throw new Error(`The ${actionName(action, actionNames)} keyboard mapping is invalid.`);
    }
    importedKeyboard[action] = {
      code: mapping.code,
      label: typeof mapping.label === "string" ? mapping.label.slice(0, 40) : mapping.code
    };
  }
  return {
    format: CONTROLLER_PROFILE_FORMAT,
    version: 1,
    name,
    midiMappings: importedMidi,
    keyboardMappings: importedKeyboard
  };
}

export function createControllerProfileSnapshot(name, midiMappings, keyboardMappings, getDeviceName, updatedAt = new Date().toISOString()) {
  const profileMappings = Object.fromEntries(Object.entries(midiMappings).map(([action, mapping]) => {
    const deviceName = mapping.deviceName || getDeviceName(mapping.inputId);
    return [action, { ...mapping, deviceName }];
  }));
  return {
    format: CONTROLLER_PROFILE_FORMAT,
    version: 1,
    name,
    updatedAt,
    midiMappings: profileMappings,
    keyboardMappings: JSON.parse(JSON.stringify(keyboardMappings))
  };
}
