import { drawHang } from './diagram.js';
import { solveCableHang } from './cable-math.js';
import { createMeasurementDisplay } from './calculation-display.js';
import { feetAndInchesToMeters, METERS_PER_INCH, METERS_PER_MILLIMETER, splitFeetAndInches } from './measurement-units.js';
import { micGroups } from './microphones.js';

const find = (id) => document.getElementById(id);
const storageKey = 'cable-hang:measurements';
const fieldNames = ['anchorHeight', 'capsuleHeight', 'horizontal', 'micOffset'];
const presets = new Map(micGroups.flatMap(({ mics }) => mics.map((mic) => [mic.id, mic])));
const display = createMeasurementDisplay();

function readState() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
  const initial = { anchorHeight: null, capsuleHeight: null, horizontal: 0, micOffset: null };
  for (const name of fieldNames) {
    const value = saved?.[name];
    if (value === null || Number.isFinite(value) && value >= 0) initial[name] = value;
  }
  const mic = saved?.microphone;
  return {
    ...initial,
    units: saved?.units === 'us' ? 'us' : 'metric',
    direction: saved?.direction === 'backward' ? 'backward' : 'forward',
    microphone: mic === 'custom' || presets.has(mic) ? mic : 'none',
  };
}

const state = readState();
const microphone = find('microphone');
const slider = find('pull-slider');
let pullLimit = 0;
for (const { brand, mics } of [...micGroups].sort((first, second) => first.brand.localeCompare(second.brand))) {
  const group = document.createElement('optgroup');
  group.label = brand;
  for (const mic of mics) group.append(new Option(mic.name, mic.id));
  microphone.append(group);
}
microphone.value = state.microphone;

const metric = () => state.units === 'metric';
const distance = (meters) => display.distance(meters, state.units);
const sliderStep = () => metric() ? .01 : METERS_PER_INCH;

function renderSlider(horizontal) {
  const ticks = Math.round((horizontal ?? 0) / sliderStep());
  let description = 'Directly below';
  if (horizontal === null) description = 'Horizontal distance is blank';
  else if (horizontal !== 0) description = `${distance(Math.abs(horizontal))} ${horizontal < 0 ? 'backward' : 'forward'}`;
  slider.setAttribute('aria-valuetext', description);
  // Extremely large exact inputs can still be displayed without using the slider.
  slider.disabled = !Number.isSafeInteger(ticks);
  if (slider.disabled) return;
  pullLimit = Math.max(pullLimit, metric() ? 1000 : 360, Math.abs(ticks));
  if (Number(slider.min) !== -pullLimit) slider.min = -pullLimit;
  if (Number(slider.max) !== pullLimit) slider.max = pullLimit;
  if (slider.valueAsNumber !== ticks) slider.value = ticks;
}

function saveAndRender() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* Keep the working values in memory. */ }
  renderResults();
}

const unitNames = { m: 'Meters', mm: 'Millimeters', ft: 'Feet', in: 'Inches' };

function numberControl(id, title, unit, value, max) {
  const wrapper = document.createElement('label');
  wrapper.className = 'quantity';
  const input = document.createElement('input');
  input.id = id;
  input.type = 'number';
  input.min = '0';
  if (max != null) input.max = String(max);
  input.step = unit === 'ft' ? '1' : 'any';
  input.inputMode = unit === 'ft' ? 'numeric' : 'decimal';
  input.value = value == null ? '' : String(value);
  input.setAttribute('aria-label', `${title}, ${unitNames[unit]}`);
  const label = document.createElement('span');
  label.textContent = unit;
  label.setAttribute('aria-hidden', 'true');
  wrapper.append(input, label);
  return { input, wrapper };
}

function renderFields() {
  for (const key of fieldNames) {
    const group = find(key);
    const title = group.querySelector('legend').textContent;
    const value = state[key];
    const customOffset = key === 'micOffset';
    const unit = customOffset ? (metric() ? 'mm' : 'in') : (metric() ? 'm' : 'ft');
    const feetAndInches = unit === 'ft';
    const [majorValue, minorValue] = feetAndInches ? splitFeetAndInches(value) : [null, null];
    const scale = unit === 'mm' ? METERS_PER_MILLIMETER : unit === 'in' ? METERS_PER_INCH : 1;
    const displayed = value === null ? null : Number((value / scale).toFixed(6));
    const major = numberControl(`${key}-${unit}`, title, unit, feetAndInches ? majorValue : displayed);
    const minor = feetAndInches ? numberControl(`${key}-in`, title, 'in', minorValue, 12) : null;
    const inputs = [major, ...(minor ? [minor] : [])];
    group.querySelector('.distance-entry').replaceChildren(...inputs.map(({ wrapper }) => wrapper));

    function updateDistance() {
      const first = major.input.value === '' ? null : major.input.valueAsNumber;
      const second = minor && minor.input.value !== '' ? minor.input.valueAsNumber : null;
      for (const { input } of inputs) input.setAttribute('aria-invalid', String(!input.validity.valid));
      const valid = inputs.every(({ input }) => input.validity.valid);
      if (!valid) state[key] = null;
      else if (feetAndInches) state[key] = feetAndInchesToMeters(first, second);
      else state[key] = first === null ? null : first * scale;
      saveAndRender();
    }

    for (const { input } of inputs) input.addEventListener('input', updateDistance);
    minor?.input.addEventListener('change', () => {
      if (minor.input.valueAsNumber !== 12 || !major.input.validity.valid) return;
      major.input.value = (major.input.valueAsNumber || 0) + 1;
      minor.input.value = 0;
      updateDistance();
    });
  }
}

function renderResults() {
  const preset = presets.get(state.microphone);
  const custom = state.microphone === 'custom';
  const micOffset = custom ? state.micOffset : (preset?.mm ?? 0) * METERS_PER_MILLIMETER;
  find('micOffset').hidden = !custom;
  find('mic-help').textContent = preset
    ? `${display.microphoneOffset(preset.mm, state.units)} estimated vertical offset from body length. Use a measured offset for tilted mics, side-address mics, or other mounts.`
    : 'Use a mic preset for a vertical hang, or enter the measured drop from cable end to capsule.';
  const source = find('mic-source');
  source.hidden = !preset;
  if (preset) source.href = preset.source;

  const horizontal = state.horizontal === null ? null : state.horizontal * (state.direction === 'backward' ? -1 : 1);
  renderSlider(horizontal);
  const { anchorHeight, capsuleHeight, units } = state;
  const measurements = { anchorHeight, capsuleHeight, horizontal, micOffset };
  const result = solveCableHang(measurements);
  const { length, verticalDrop, extraLength, angleFromVertical, cableEndHeight, issue } = result;
  const solved = length !== undefined;
  const output = find('length');
  output.replaceChildren();
  if (solved) {
    for (const [value, unit] of display.cableLengthParts(length, units, anchorHeight)) {
      const suffix = document.createElement('small');
      suffix.textContent = unit;
      output.append(`${value} `, suffix, ' ');
    }
  } else {
    output.textContent = '—';
  }
  const note = find('result-note');
  note.toggleAttribute('data-issue', !solved);
  note.textContent = issue ?? (metric()
    ? 'Straight span from hanging point to cable end.'
    : 'Straight span from hanging point to cable end, rounded up to a whole inch.');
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
    cableLengthLabel: output.textContent.trim(),
  }, distance);
}

for (const name of ['units', 'direction']) {
  for (const input of document.querySelectorAll(`input[name="${name}"]`)) {
    input.checked = input.value === state[name];
    input.addEventListener('change', () => {
      state[name] = input.value;
      if (name === 'units') {
        pullLimit = 0;
        renderFields();
      }
      saveAndRender();
    });
  }
}
microphone.addEventListener('change', () => {
  state.microphone = microphone.value;
  saveAndRender();
});
slider.addEventListener('input', () => {
  const ticks = slider.valueAsNumber;
  state.horizontal = Math.abs(ticks * sliderStep());
  if (ticks) state.direction = ticks < 0 ? 'backward' : 'forward';
  document.querySelector(`input[name="direction"][value="${state.direction}"]`).checked = true;
  if (metric()) {
    find('horizontal-m').value = Number(state.horizontal.toFixed(2));
  } else {
    const [feet, inches] = splitFeetAndInches(state.horizontal);
    find('horizontal-ft').value = feet;
    find('horizontal-in').value = inches;
  }
  for (const input of find('horizontal').querySelectorAll('input[type="number"]')) input.removeAttribute('aria-invalid');
  saveAndRender();
});
renderFields();
renderResults();
