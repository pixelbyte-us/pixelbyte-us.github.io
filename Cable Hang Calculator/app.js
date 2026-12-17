import { drawHang } from './diagram.js';
import { DEFAULT_SAG, solveCableHang, solveCableSag, validSagInput } from './cable-math.js';
import { DEFAULT_CABLE, cableGroups, cablePresets } from './cable-presets.js';
import { createMeasurementDisplay } from './calculation-display.js';
import { METERS_PER_FOOT, METERS_PER_INCH, METERS_PER_MILLIMETER } from './measurement-units.js';
import { micGroups } from './microphones.js';

const find = (id) => document.getElementById(id);
const storageKey = 'cable-hang:measurements';
const fieldNames = ['anchorHeight', 'capsuleHeight', 'horizontal', 'mountAllowance'];
const presets = new Map(micGroups.flatMap(({ mics }) => mics.map((mic) => [mic.id, mic])));
const display = createMeasurementDisplay();
const sagDefaults = { angle: DEFAULT_SAG.angle, cableMass: DEFAULT_SAG.cableMass };

function readState() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
  const initial = { anchorHeight: null, capsuleHeight: null, horizontal: 0, mountAllowance: null };
  for (const name of fieldNames) {
    const value = saved?.[name];
    if (value === null || Number.isFinite(value) && value >= 0) initial[name] = value;
  }
  const sag = { ...sagDefaults };
  for (const key of Object.keys(sag)) {
    if (validSagInput(key, saved?.sag?.[key])) sag[key] = saved.sag[key];
  }
  const mic = saved?.microphone;
  // Preserve previously saved custom setups without adding a measurement to new ones.
  const micOffset = Number.isFinite(saved?.micOffset) && saved.micOffset >= 0 ? saved.micOffset : null;
  const savedCable = saved?.sagCable;
  const sagCable = cablePresets.has(savedCable) || savedCable === 'custom'
    ? savedCable
    : sag.cableMass === DEFAULT_SAG.cableMass ? DEFAULT_CABLE : 'custom';
  const { 'tie-rise': rise, 'tie-run': run } = saved?.appliedTieOff ?? {};
  const appliedTieOff = Number.isFinite(rise) && rise >= 0 && Number.isFinite(run) && run > 0
    ? { 'tie-rise': rise, 'tie-run': run }
    : null;
  return {
    ...initial,
    units: saved?.units === 'us' ? 'us' : 'metric',
    direction: saved?.direction === 'backward' ? 'backward' : 'forward',
    microphone: presets.has(mic) || (mic === 'custom' && micOffset !== null) ? mic : 'none',
    micOffset,
    sagEnabled: saved?.sagEnabled !== false,
    sagCable,
    sag,
    appliedTieOff,
  };
}

const state = readState();
const microphone = find('microphone');
const sagToggle = find('sag-enabled');
const sagCable = find('sag-cable');
const sagFields = Object.keys(sagDefaults).map((key) => [key, find(`sag-${key}`)]);
const tieOff = { 'tie-rise': 0, 'tie-run': 0, ...state.appliedTieOff };
const angleModeButtons = document.querySelectorAll('[data-angle-mode]');
let angleMode = state.appliedTieOff ? 'calculate' : 'manual';
if (state.micOffset !== null) microphone.add(new Option('Saved microphone setup', 'custom'));
for (const { brand, mics } of [...micGroups].sort((first, second) => first.brand.localeCompare(second.brand))) {
  const group = document.createElement('optgroup');
  group.label = brand;
  for (const mic of mics) group.append(new Option(mic.name, mic.id));
  microphone.append(group);
}
microphone.value = state.microphone;
for (const { brand, models } of cableGroups) {
  const group = document.createElement('optgroup');
  group.label = brand;
  for (const { id, name, gramsPerMeter, estimated } of models) {
    const weight = `${estimated ? '≈' : ''}${gramsPerMeter} g/m`;
    group.append(new Option(`${brand} ${name} · ${weight}`, id));
  }
  sagCable.append(group);
}
sagCable.value = state.sagCable;

const metric = () => state.units === 'metric';
const distance = (meters) => display.distance(meters, state.units);
function saveAndRender() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* Keep the working values in memory. */ }
  renderResults();
}

const unitNames = { m: 'Metres', cm: 'Centimetres', ft: 'Feet', in: 'Inches' };
const steps = (first, last, step = 1) => Array.from(
  { length: Math.floor((last - first) / step) + 1 }, (_, index) => first + index * step,
);
const selectedNumber = (select) => select.value === '' ? null : Number(select.value);

function selectNumber(select, value, unit) {
  if (value !== null && ![...select.options].some((option) => option.value === String(value))) {
    select.add(new Option(`${Number(value.toFixed(4))} ${unit}`, value));
  }
  select.value = value ?? '';
}

function distanceSelect(id, title, unit, values, value) {
  const select = document.createElement('select');
  select.id = id;
  select.setAttribute('aria-label', `${title}, ${unitNames[unit]}`);
  select.add(new Option(unitNames[unit], ''));
  for (const number of values) select.add(new Option(`${number} ${unit}`, number));
  selectNumber(select, value, unit);
  return select;
}

function renderFields() {
  for (const key of fieldNames) {
    const group = find(key);
    const legend = group.querySelector('legend');
    const title = (legend.querySelector('.measurement-label') ?? legend).textContent.trim();
    const value = state[key];
    const majorUnit = metric() ? 'm' : 'ft';
    const majorScale = metric() ? 1 : METERS_PER_FOOT;
    const minorScale = metric() ? .01 : METERS_PER_FOOT / 12;
    const quantity = value === null ? null : Number((value / majorScale).toFixed(10));
    const majorValue = quantity === null ? null : Math.floor(quantity);
    const minorValue = quantity === null ? null
      : Number(((quantity - majorValue) * majorScale / minorScale).toFixed(8));
    const major = distanceSelect(`${key}-${majorUnit}`, title, majorUnit,
      steps(0, metric() ? 40 : 130), majorValue);
    const minorUnit = metric() ? 'cm' : 'in';
    const minor = distanceSelect(`${key}-${minorUnit}`, title, minorUnit,
      metric() ? steps(0, 99) : steps(0, 11.75, .25), minorValue);
    const inputs = [major, minor];
    for (const input of inputs) {
      if (group.hasAttribute('aria-describedby')) input.setAttribute('aria-describedby', group.getAttribute('aria-describedby'));
      input.addEventListener('change', () => {
        const first = selectedNumber(major);
        const second = selectedNumber(minor);
        state[key] = first === null && second === null ? null : (first ?? 0) * majorScale + (second ?? 0) * minorScale;
        saveAndRender();
      });
    }
    group.querySelector('.distance-entry').replaceChildren(...inputs);
  }
}

function renderResults() {
  const preset = presets.get(state.microphone);
  const micOffset = state.microphone === 'custom' ? state.micOffset : (preset?.mm ?? 0) * METERS_PER_MILLIMETER;
  find('mic-settings-status').hidden = !(state.mountAllowance > 0);

  const horizontal = state.horizontal === null ? null : state.horizontal * (state.direction === 'backward' ? -1 : 1);
  const { anchorHeight, capsuleHeight, mountAllowance, units } = state;
  const measurements = { anchorHeight, capsuleHeight, horizontal, micOffset };
  const result = solveCableHang(measurements);
  const { length, verticalDrop, extraLength, angleFromVertical, cableEndHeight } = result;
  const solved = length !== undefined;
  const cable = cablePresets.get(state.sagCable);
  find('custom-cable-weight').hidden = Boolean(cable);
  find('cable-weight-note').textContent = cable
    ? (cable.estimated ? 'Estimated cable weight' : 'Manufacturer weight')
    : 'Use the weight of the cable alone.';
  const cableSource = find('cable-weight-source');
  cableSource.hidden = !cable;
  if (cable) cableSource.href = cable.source;
  const sagSettings = { ...state.sag, mass: preset?.grams ?? DEFAULT_SAG.mass };
  if (cable) sagSettings.cableMass = cable.gramsPerMeter;
  const sag = state.sagEnabled && solved ? solveCableSag(result, sagSettings) : null;
  const cableLength = (sag?.length ?? length) + (mountAllowance ?? 0);
  const issue = result.issue ?? sag?.issue ?? (Number.isFinite(cableLength) ? null : 'Enter smaller measurements to calculate a cable length.');
  const output = find('length');
  output.replaceChildren();
  if (!issue) {
    for (const [value, unit] of display.cableLengthParts(cableLength, units, anchorHeight)) {
      const suffix = document.createElement('small');
      suffix.textContent = unit;
      output.append(`${value} `, suffix, ' ');
    }
  } else {
    output.textContent = '—';
  }
  const note = find('result-note');
  note.toggleAttribute('data-issue', Boolean(issue));
  const spanLabel = sag ? 'Estimated hanging length from anchor to the mic’s XLR connector' : 'Straight span from anchor to the mic’s XLR connector';
  const mountLabel = mountAllowance > 0 ? ' plus extra cable at the mount' : '';
  note.textContent = issue ?? `${spanLabel}${mountLabel}${metric() ? '.' : ', rounded up to a whole inch.'}`;
  const customSag = state.sagCable !== DEFAULT_CABLE
    || Object.keys(sagDefaults).some((key) => sagSettings[key] !== sagDefaults[key]);
  find('sag-status').textContent = state.sagEnabled
    ? `${customSag ? 'Custom' : 'Default'} · ${Number.isFinite(sagSettings.angle) ? display.angle(sagSettings.angle) : '—'}`
    : 'Off';
  find('sag-settings').hidden = !state.sagEnabled;
  const calculatingAngle = angleMode === 'calculate';
  find('sag-angle').disabled = calculatingAngle;
  find('manual-angle-fields').hidden = calculatingAngle;
  find('tie-off-fields').hidden = !calculatingAngle;
  for (const button of angleModeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.angleMode === angleMode));
  }
  for (const [key, input] of sagFields) {
    const value = state.sag[key];
    const label = key === 'angle' ? display.angle(value) : `${value} g/m`;
    find(`sag-${key}-value`).textContent = label;
    input.setAttribute('aria-valuetext', label);
  }
  find('sag-metric').hidden = !state.sagEnabled;
  find('sag-step').hidden = !state.sagEnabled;
  find('sag-extra').textContent = sag && !sag.issue
    ? `${display.extraLength(sag.extra, units)} (${display.percent(sag.percent)})` : '—';
  find('mount-metric').hidden = !(mountAllowance > 0);
  find('mount-step').hidden = !(mountAllowance > 0);
  find('mount-extra').textContent = display.extraLength(mountAllowance, units);
  find('drop').textContent = solved ? distance(verticalDrop) : '—';
  find('extra').textContent = display.extraLength(extraLength, units);
  find('angle').textContent = solved ? display.angle(angleFromVertical) : '—';
  find('calculation').hidden = !solved;
  if (solved) {
    find('end-height').textContent = distance(cableEndHeight);
    find('drop-step').textContent = distance(verticalDrop);
    find('equation').textContent = display.equation(result, units);
  }
  drawHang(find('diagram'), {
    ...measurements,
    solution: solved ? result : null,
    cableLengthLabel: issue ? '—' : output.textContent.trim(),
  }, distance);
}

for (const button of document.querySelectorAll('.measure-info')) {
  const tip = find(button.getAttribute('aria-controls'));
  function setOpen(open) {
    button.setAttribute('aria-expanded', String(open));
    tip.hidden = !open;
  }
  button.addEventListener('click', () => setOpen(tip.hidden));
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });
}

for (const name of ['units', 'direction']) {
  for (const input of document.querySelectorAll(`input[name="${name}"]`)) {
    input.checked = input.value === state[name];
    input.addEventListener('change', () => {
      state[name] = input.value;
      if (name === 'units') {
        renderFields();
        syncTieOffRanges();
      }
      saveAndRender();
    });
  }
}
microphone.addEventListener('change', () => {
  state.microphone = microphone.value;
  saveAndRender();
});
sagToggle.checked = state.sagEnabled;
sagToggle.addEventListener('change', () => {
  state.sagEnabled = sagToggle.checked;
  saveAndRender();
});
sagCable.addEventListener('change', () => {
  state.sagCable = sagCable.value;
  saveAndRender();
});
function syncSagRanges() {
  for (const [key, input] of sagFields) {
    input.max = Math.max(Number(input.max), state.sag[key]);
    input.min = Math.min(Number(input.min), state.sag[key]);
    input.value = state.sag[key];
  }
}

for (const [key, input] of sagFields) {
  input.addEventListener('input', () => {
    if (input.disabled) return;
    state.sag[key] = input.valueAsNumber;
    renderResults();
  });
  input.addEventListener('change', saveAndRender);
}

const tieStep = () => metric() ? .01 : METERS_PER_INCH;
function showTieDistance(id) {
  const label = distance(tieOff[id]);
  find(`${id}-value`).textContent = label;
  find(id).setAttribute('aria-valuetext', label);
}
function syncTieOffRanges() {
  for (const id of Object.keys(tieOff)) {
    const ticks = Math.round(tieOff[id] / tieStep());
    find(id).max = Math.max(metric() ? 4000 : 1560, ticks);
    find(id).value = ticks;
    showTieDistance(id);
  }
}
for (const id of Object.keys(tieOff)) {
  find(id).addEventListener('input', () => {
    tieOff[id] = find(id).valueAsNumber * tieStep();
    showTieDistance(id);
    find('tie-status').textContent = '';
  });
}

function clearTieOff() {
  state.appliedTieOff = null;
  tieOff['tie-rise'] = 0;
  tieOff['tie-run'] = 0;
  syncTieOffRanges();
  find('tie-status').textContent = '';
}

find('reset-sag').addEventListener('click', () => {
  state.sag = { ...sagDefaults };
  state.sagCable = DEFAULT_CABLE;
  sagCable.value = state.sagCable;
  angleMode = 'manual';
  syncSagRanges();
  clearTieOff();
  saveAndRender();
});
find('use-tie-angle').addEventListener('click', () => {
  const rise = tieOff['tie-rise'];
  const run = tieOff['tie-run'];
  const angle = Math.atan2(rise, run) * 180 / Math.PI;
  const valid = run > 0 && validSagInput('angle', angle);
  find('tie-status').textContent = valid ? `Fishing line angle set to ${display.angle(angle)}.` : 'Choose a distance across greater than zero.';
  if (!valid) return;
  state.sag.angle = angle;
  state.appliedTieOff = { ...tieOff };
  syncSagRanges();
  saveAndRender();
});
for (const button of angleModeButtons) {
  button.addEventListener('click', () => {
    angleMode = button.dataset.angleMode;
    if (angleMode === 'manual') {
      clearTieOff();
      saveAndRender();
    } else {
      renderResults();
    }
  });
}
renderFields();
syncSagRanges();
syncTieOffRanges();
renderResults();
