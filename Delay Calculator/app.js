import {
  isAngleField, isValidAngle, measurementResult, propagationMilliseconds, speedOfSound,
} from './acoustic-math.js';
import {
  METERS_PER_FOOT, METERS_PER_INCH, celsiusToFahrenheit, feetAndInchesToMeters,
  metersAndCentimetersToMeters, metersToFeetAndInches, metersToMetersAndCentimeters,
} from './measurement-units.js';
import { arrayTypeGroup, catalogs, methods, secondaryCatalog } from './catalog.js';
import { formatAngularCalculation } from './calculation-display.js';
import { renderDiagram } from './diagram.js';
import { orchestraSection, renderOrchestra } from './orchestra-view.js';
import { makeReport } from './report.js';
import {
  createSessionBackup, defaultAir, finalizeSessionConditions, hasMeasurementSpace,
  importSessionBackup, loadSessionMemories, localDay, MAX_MEASUREMENTS, measurementCount,
  pendingAir, readSessionMemory, rememberActiveSession, renameSession, sameRecording, saveSessionMemory, saveWorkspace, sessionFromEvent,
  withSessionLock, writeSessionMemory,
} from './session-memory.js';
import { getLocalConditions } from './weather.js';

const find = (id) => document.getElementById(id);
let weather;
let stageSelection;
const unsaved = new Set();
const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
  (byte) => byte.toString(16).padStart(2, '0')).join('');
const lockSessions = (task) => withSessionLock(navigator.locks, task);
const numberText = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4, useGrouping: false });
const mobileDistances = matchMedia('(max-width: 700px), (pointer: coarse)');

function newPoint(category) {
  return {
    id: newId(),
    category,
    type: '',
    name: '',
    notes: '',
    measurements: {},
  };
}

function newSession() {
  const main = newPoint('main');
  return {
    id: newId(), name: '', committed: false, venue: '', notes: '', points: [main],
    referenceId: main.id, selectedId: main.id,
  };
}

function load() {
  let loaded;
  try {
    loaded = loadSessionMemories(localStorage, Date.now());
  } catch {
    // The calculator can still run when browser storage is unavailable.
  }
  const sessions = loaded?.sessions.length ? loaded.sessions : [newSession()];
  const preferences = loaded?.workspace;
  if (loaded?.unreadable) {
    const notice = find('storage-notice');
    notice.textContent = 'Some saved records could not be read. They are still in browser storage.';
    notice.hidden = false;
  }
  const basic = { ...preferences?.basic };
  delete basic.air;
  return {
    mode: preferences?.mode === 'advanced' ? 'advanced' : 'basic',
    units: preferences?.units === 'us' ? 'us' : 'metric',
    sessionId: loaded?.activeId ?? sessions[0].id,
    sessions,
    basic: Object.hasOwn(methods, basic.method) ? basic : { method: 'direct' },
  };
}

const state = await lockSessions(load).catch(load);
const session = () => state.sessions.find(({ id }) => id === state.sessionId) ?? state.sessions[0];
const reference = () => session().points.find(({ id }) => id === session().referenceId);
const selectedPoint = () => session().points.find(({ id }) => id === session().selectedId);
function pointCatalog(point) {
  if (point.category === 'main') return catalogs.main;
  if (point.category === 'spot' || (point.category === 'array' && Object.hasOwn(catalogs.spot.groups, arrayTypeGroup(point.type)))) {
    return catalogs.spot;
  }
  return secondaryCatalog;
}
const pointName = (point) => point.name.trim() || point.type || pointCatalog(point).label;
const sessionName = (item) => item.name.trim() || 'Untitled Session';
const isUS = () => state.units === 'us';
const liveAir = () => weather?.day === localDay(Date.now()) ? weather.air ?? defaultAir : defaultAir;
const sessionAir = () => session().air ?? liveAir();

function savePreferences() {
  try {
    saveWorkspace(localStorage, { mode: state.mode, units: state.units, basic: state.basic });
  } catch { /* Session records have their own save and error handling. */ }
}

async function save(message = '', options) {
  const current = session();
  unsaved.add(current);
  if (!Object.hasOwn(current, 'createdAt')) {
    current.createdAt = Date.now();
    current.createdDay = localDay(current.createdAt);
    current.air = pendingAir;
    refreshWeather(true);
  }
  try {
    await lockSessions(() => {
      const firstSave = !current.updatedAt;
      const active = session() === current;
      const { saved, other } = saveSessionMemory(localStorage, current, Date.now(), newId, options);
      Object.assign(current, saved);
      unsaved.delete(current);
      if (other) {
        state.sessions.push(other);
        if (active) state.sessionId = saved.id;
        message = 'Another tab updated the session. This copy was saved separately.';
      }
      if (firstSave || other) renderSessionOptions();
      if (active) {
        try { rememberActiveSession(localStorage, saved.id); } catch { /* The newest record can still be restored. */ }
      }
    });
    find('save-status').textContent = message;
    return true;
  } catch {
    find('save-status').textContent = 'Device storage is unavailable. Download a session backup to keep your work.';
    return false;
  }
}

function defaultMeasurement(point) {
  const group = arrayTypeGroup(point.type);
  const choir = group === 'Choir Microphones' || (!group && point.category === 'choir');
  return { method: choir ? 'heights' : 'direct' };
}

function measurementFor(point) {
  const main = reference();
  const measurement = point.measurements[main.id] ?? defaultMeasurement(point);
  if (!['heights', 'standAngles'].includes(measurement.method)) return measurement;
  return {
    ...measurement,
    referenceHeight: main.standHeight,
    pointHeight: measurement.method === 'heights' && Object.hasOwn(point, 'standHeight')
      ? point.standHeight : measurement.pointHeight,
  };
}

function editMeasurement(point) {
  return point.measurements[session().referenceId] ??= defaultMeasurement(point);
}

function distanceText(meters) {
  if (meters === undefined || meters === null || !Number.isFinite(meters)) return '—';
  if (!isUS()) return `${numberText.format(meters)} m`;
  const [feet, inches] = metersToFeetAndInches(meters);
  return `${feet} ft ${numberText.format(inches)} in`;
}

function extraDistanceText(meters) {
  if (isUS()) {
    if (meters > 0 && meters < METERS_PER_INCH) return '< 1 in';
    const [feet, inches] = metersToFeetAndInches(meters);
    return feet ? distanceText(meters) : `${inches} in`;
  }
  if (meters > 0 && meters < 0.0001) return '< 0.0001 m';
  return distanceText(meters);
}

function temperatureText(air) {
  const value = isUS() ? celsiusToFahrenheit(air.celsius) : air.celsius;
  return `${Number(value.toFixed(1))} ${isUS() ? '°F' : '°C'}`;
}

function speedText(speed) {
  if (speed === null) return '—';
  return isUS() ? `${(speed / METERS_PER_FOOT).toFixed(1)} ft/s` : `${speed.toFixed(1)} m/s`;
}

function angleText(angle) {
  return Number.isFinite(angle) ? `${angle.toFixed(1)}°` : '—';
}

function delayText(milliseconds) {
  return Number.isFinite(milliseconds) ? milliseconds.toFixed(2) : '—';
}

function setOptions(select, entries, selected) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value, false, value === selected)));
}

const measurementMethods = ['direct', 'heights'];

function setMethodOptions(select, active) {
  const keys = measurementMethods;
  const options = keys.map((key) => [key, methods[key].label]);
  if (!keys.includes(active)) options.push([active, `${methods[active].label} (saved)`]);
  setOptions(select, options, active);
}

function numericInput(id, label, value, unit) {
  const wrapper = document.createElement('span');
  wrapper.className = 'input-unit';
  const input = document.createElement('input');
  input.id = id;
  input.type = 'number';
  const wholeNumber = unit === 'ft' || unit === 'in';
  input.step = wholeNumber ? '1' : 'any';
  input.inputMode = wholeNumber ? 'numeric' : 'decimal';
  if (unit !== '°') input.min = '0';
  if (unit === 'in') input.max = '12';
  input.value = Number.isFinite(value) ? Number(value.toFixed(4)) : '';
  input.setAttribute('aria-label', `${label} (${unit})`);
  const suffix = document.createElement('span');
  suffix.textContent = unit;
  suffix.setAttribute('aria-hidden', 'true');
  wrapper.append(input, suffix);
  return wrapper;
}

function distancePicker(id, title, value, unit, limit, update) {
  const wrapper = document.createElement('div');
  wrapper.className = 'distance-picker';
  const select = document.createElement('select');
  select.id = id;
  select.setAttribute('aria-label', `${title} (${unit})`);
  const choices = Array.from({ length: limit + 1 }, (_, size) => [String(size), `${size} ${unit}`]);
  setOptions(select, [['', unit], ...choices], '');
  wrapper.append(select);
  let custom;
  if (unit !== 'in') {
    select.add(new Option('Custom…', 'custom'));
    const control = numericInput(`${id}-custom`, `${title}, custom value`, null, unit);
    custom = control.querySelector('input');
    if (unit === 'm') {
      custom.step = '1';
      custom.inputMode = 'numeric';
    }
    if (unit === 'cm') custom.max = '100';
    control.hidden = true;
    wrapper.append(control);
    custom.addEventListener('input', update);
  }
  const read = () => select.value === 'custom' ? readNumber(custom)
    : select.value === '' ? null : Number(select.value);
  const selectValue = (size) => {
    const value = size === null ? '' : String(size);
    if (![...select.options].some((option) => option.value === value)) {
      const exact = new Option(`${numberText.format(size)} ${unit}`, value);
      select.add(exact, select.querySelector('[value="custom"]'));
    }
    select.value = value;
    if (custom) custom.parentElement.hidden = true;
  };
  selectValue(value);
  select.addEventListener('change', () => {
    if (custom) custom.parentElement.hidden = select.value !== 'custom';
    if (select.value === 'custom') {
      custom.focus();
    }
    update();
  });
  return {
    wrapper, read, selectValue,
    ready: () => select.value !== 'custom' || custom.value !== '' && custom.validity.valid,
  };
}

function mobileDistanceField(id, key, title, value, update) {
  const us = isUS();
  const isHeight = /height$/i.test(key);
  const [majorValue, minorValue] = us ? metersToFeetAndInches(value) : metersToMetersAndCentimeters(value);
  const group = document.createElement('div');
  group.className = 'distance-pair';
  const carry = us ? 12 : 100;
  const limit = isHeight ? (us ? 30 : 10) : (us ? 150 : 50);
  const major = distancePicker(id, title, majorValue, us ? 'ft' : 'm', limit, updateDistance);
  const minor = distancePicker(`${id}-${us ? 'inches' : 'centimeters'}`, title, minorValue, us ? 'in' : 'cm', us ? 12 : 99, updateDistance);
  group.append(major.wrapper, minor.wrapper);

  function updateDistance() {
    if (!major.ready() || !minor.ready()) return;
    const whole = major.read();
    const remainder = minor.read();
    if (remainder === carry) {
      major.selectValue((whole ?? 0) + 1);
      minor.selectValue(0);
    }
    const combine = us ? feetAndInchesToMeters : metersAndCentimetersToMeters;
    update(combine(whole, remainder));
  }
  return group;
}

function feetAndInchesField(feetControl, inchesId, title, inches, update) {
  const group = document.createElement('div');
  group.className = 'distance-pair';
  const inchesControl = numericInput(inchesId, title, inches, 'in');
  const feetInput = feetControl.querySelector('input');
  const inchesInput = inchesControl.querySelector('input');
  group.append(feetControl, inchesControl);

  function carryInches() {
    if (readNumber(inchesInput) === 12 && feetInput.validity.valid) {
      feetInput.value = (readNumber(feetInput) ?? 0) + 1;
      inchesInput.value = 0;
    }
  }

  function updateDistance() {
    for (const input of [feetInput, inchesInput]) input.setAttribute('aria-invalid', String(!input.validity.valid));
    if (!feetInput.validity.valid || !inchesInput.validity.valid) return;
    update(feetAndInchesToMeters(readNumber(feetInput), readNumber(inchesInput)));
  }

  feetInput.addEventListener('input', updateDistance);
  inchesInput.addEventListener('input', updateDistance);
  inchesInput.addEventListener('change', carryInches);
  return group;
}

function renderFields(container, fields, measurement, update) {
  container.replaceChildren(...fields.map(([key, title]) => {
    const id = `${container.id}-${key}`;
    const angle = isAngleField(key);
    const field = document.createElement('div');
    field.className = 'field';
    field.dataset.field = key;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = title;
    field.append(label);
    if (mobileDistances.matches && !angle) {
      field.append(mobileDistanceField(id, key, title, measurement[key] ?? null, (value) => update(key, value)));
      return field;
    }
    const [first, second] = isUS() && !angle
      ? metersToFeetAndInches(measurement[key] ?? null)
      : [measurement[key]];
    const unit = angle ? '°' : isUS() ? 'ft' : 'm';
    const firstControl = numericInput(id, title, first, unit);
    const firstInput = firstControl.querySelector('input');
    if (angle && Number.isFinite(first) && !isValidAngle(key, first)) {
      firstInput.setAttribute('aria-invalid', 'true');
    }
    if (second !== undefined) {
      field.append(feetAndInchesField(firstControl, `${id}-inches`, title, second, (value) => update(key, value)));
    } else {
      firstInput.addEventListener('input', () => {
        const value = readNumber(firstInput);
        const outOfRange = angle && value !== null && !isValidAngle(key, value);
        firstInput.setAttribute('aria-invalid', String(outOfRange || !firstInput.validity.valid));
        if (!outOfRange && firstInput.validity.valid) update(key, value);
      });
      field.append(firstControl);
    }
    return field;
  }));
}

function readNumber(input) {
  const value = input.valueAsNumber;
  return input.validity.valid && Number.isFinite(value) ? value : null;
}

mobileDistances.addEventListener('change', () => {
  if (state.mode === 'basic') renderBasic();
  else renderPointEditor();
});

function renderBasic() {
  const method = methods[state.basic.method];
  setMethodOptions(find('basic-method'), state.basic.method);
  find('basic-help').textContent = method.help ?? '';
  renderFields(find('basic-fields'), method.fields, state.basic, (key, value) => {
    state.basic[key] = value;
    savePreferences();
    renderResults();
  });
}

function pointReading(point) {
  if (point.id === session().referenceId) return { delay: 'Reference', reference: true };
  const measurement = measurementFor(point);
  const { solution, delay } = measurementResult(measurement, speedOfSound(sessionAir().celsius));
  if (!solution) return {};
  return {
    delay: delay === null ? null : `${delayText(delay)} ms`,
    distance: Number.isFinite(solution.path) ? distanceText(solution.path) : null,
  };
}

function renderStage() {
  const current = session();
  const points = current.points.filter((point) => point.type || point.category === 'main').map((point) => ({
    id: point.id, name: pointName(point), section: orchestraSection(point), ...pointReading(point),
  }));
  const activeSection = stageSelection?.sessionId === current.id
    ? stageSelection.section
    : orchestraSection(selectedPoint());
  renderOrchestra(find('orchestra-stage'), find('orchestra-readings'), points, activeSection, current.selectedId);
}

function renderPointList() {
  const items = session().points.map((point) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'point-row';
    button.dataset.point = point.id;
    button.setAttribute('aria-pressed', String(point.id === session().selectedId));
    const caption = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = pointName(point);
    const category = document.createElement('small');
    const measurement = measurementFor(point);
    const role = pointCatalog(point).label;
    category.textContent = !point.type ? 'Select a type'
      : point.id === session().referenceId || measurement.method === 'direct' ? role : methods[measurement.method].label;
    const value = document.createElement('span');
    value.className = 'row-value';
    const reading = pointReading(point);
    value.textContent = reading.delay ?? reading.distance ?? '—';
    caption.append(name, category);
    button.append(caption, value);
    const row = document.createElement('div');
    row.className = 'point-list-item';
    row.append(button);
    if (point.id !== session().referenceId) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'point-delete';
      remove.dataset.removePoint = point.id;
      remove.textContent = '×';
      remove.title = 'Delete Point';
      remove.setAttribute('aria-label', `Delete ${pointName(point)}`);
      row.append(remove);
    }
    return row;
  });
  find('point-list').replaceChildren(...items);
}

function renderReferenceOptions() {
  const current = session();
  const mains = current.points.filter(({ category }) => category === 'main');
  const main = reference();
  find('reference-field').hidden = mains.length < 2;
  setOptions(find('reference'), mains.map((point) => [point.id, pointName(point)]), current.referenceId);
  setTechniqueOptions(find('main-technique'), catalogs.main, main.type, 'Select a technique');
  renderFields(find('main-height'), [['standHeight', 'Main System Stand Height']], main, (_key, value) => {
    main.standHeight = value;
    save();
    renderPointList();
    renderResults();
  });
}

function renderSessionOptions() {
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const sessions = [...state.sessions].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  const dateStamp = (item) => item.updatedAt ? ` · ${date.format(item.createdAt ?? item.updatedAt)}` : '';
  const choices = sessions.map((item) => [item.id, sessionName(item) + dateStamp(item)]);
  setOptions(find('session-select'), choices, session().id);
  const counts = new Map();
  find('saved-session-names').replaceChildren(...sessions.filter((item) => item.updatedAt).map((item) => {
    const stamp = dateStamp(item);
    const base = sessionName(item).slice(0, 90 - stamp.length) + stamp;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    const option = new Option(base + (count > 1 ? ` (${count})` : ''));
    option.dataset.id = item.id;
    return option;
  }));
}

function setTechniqueOptions(select, catalog, type, placeholder) {
  const empty = new Option(placeholder, '', !type, !type);
  empty.disabled = true;
  const groups = Object.entries(catalog.groups).map(([groupLabel, entries]) => {
    const group = document.createElement('optgroup');
    group.label = groupLabel;
    group.append(...entries.map((entry) => new Option(entry, entry, false, entry === type)));
    return group;
  });
  select.replaceChildren(empty, ...groups);
  if (type && ![...select.options].some((option) => option.value === type)) {
    const savedType = new Option(type, type, true, true);
    savedType.disabled = true;
    empty.after(savedType);
  }
  select.value = type;
}

function renderPointEditor() {
  const point = selectedPoint();
  const isReference = point.id === session().referenceId;
  const catalog = pointCatalog(point);
  find('point-category').textContent = isReference
    ? `${catalog.label} · Reference`
    : `${catalog.label} · Measured against ${pointName(reference())}`;
  find('point-name').value = point.name;
  find('point-notes').value = point.notes;
  const hasSpace = !isReference && hasMeasurementSpace(session(), point);
  find('point-measurement').hidden = isReference || !point.type || !hasSpace;
  find('clear-measurement').hidden = !Object.hasOwn(point.measurements, session().referenceId);
  find('point-type-field').hidden = isReference;
  const spot = catalog === catalogs.spot;
  find('point-type-label').textContent = spot ? 'Instrument' : 'Array Technique';
  if (!isReference) setTechniqueOptions(find('point-type'), catalog, point.type, spot ? 'Select an instrument' : 'Select a technique');
  if (!point.type || !hasSpace) return;
  const measurement = measurementFor(point);
  const method = methods[measurement.method];
  setMethodOptions(find('point-method'), measurement.method);
  find('point-help').textContent = measurement.method === 'heights'
    ? 'Measure base to base and enter the point’s stand height from the same floor level.'
    : method.help ?? '';
  const fields = method.fields.filter(([key]) => key !== 'referenceHeight');
  renderFields(find('point-fields'), fields, measurement, (key, value) => {
    if (measurement.method === 'heights' && key === 'pointHeight') point.standHeight = value;
    else editMeasurement(point)[key] = value;
    save();
    renderPointList();
    renderResults();
  });
}

function renderAdvanced() {
  const current = session();
  renderSessionOptions();
  renderReferenceOptions();
  find('session-name').value = current.name;
  find('venue').value = current.venue;
  find('session-notes').value = current.notes;
  renderPointList();
  renderPointEditor();
}

function renderAngularCalculation(solution, speed) {
  const calculation = find('angular-calculation');
  calculation.hidden = !solution;
  find('angular-comparison').hidden = !solution;
  if (!solution) return;
  const { horizontal, extraDistance } = solution;
  const extraDelay = propagationMilliseconds(extraDistance, speed);
  find('base-distance-value').textContent = distanceText(horizontal);
  find('extra-distance-value').textContent = extraDistanceText(extraDistance);
  find('extra-delay-value').textContent = extraDelay === null || extraDelay === 0
    ? ''
    : extraDelay < 0.001 ? '(< 0.001 ms)' : `(+${extraDelay.toFixed(3)} ms)`;
  const readings = formatAngularCalculation(solution, speed, state.units);
  for (const field of calculation.querySelectorAll('[data-calculation]')) {
    field.textContent = readings[field.dataset.calculation];
  }
}

function renderResults() {
  const basic = state.mode === 'basic';
  const point = basic ? null : selectedPoint();
  const isReference = point?.id === session().referenceId;
  const measurement = basic ? state.basic : isReference || !point.type ? null : measurementFor(point);
  const method = measurement?.method;
  const air = basic ? liveAir() : sessionAir();
  const speed = speedOfSound(air.celsius);
  const { solution, delay, issue } = measurementResult(measurement, speed);
  const readout = find('delay');
  readout.textContent = delayText(delay);
  readout.toggleAttribute('data-calculated', Number.isFinite(delay));
  find('result-metrics').hidden = !solution || method === 'direct';
  const pathText = distanceText(solution?.path);
  const sameRoundedDistance = solution?.extraDistance > 0 && pathText === distanceText(solution.horizontal);
  find('path-value').textContent = sameRoundedDistance ? `≈ ${pathText}` : pathText;
  const conditions = find('conditions');
  let source = 'Default air';
  if (air.source === 'location') source = basic || !session().air ? 'Local outdoor air' : 'Saved outdoor air';
  else if (air.source === 'manual') source = 'Saved air';
  const airText = `${source} ${temperatureText(air)} · ${speedText(speed)}`;
  if (conditions.dataset.reading !== airText) {
    conditions.dataset.reading = airText;
    conditions.textContent = airText;
    if (air.source === 'location') {
      const attribution = document.createElement('a');
      attribution.href = 'https://open-meteo.com/';
      attribution.textContent = 'Open-Meteo';
      conditions.append(' · ', attribution);
    }
  }
  if (isReference) find('result-note').textContent = 'Select a second point to see its delay relative to this main system.';
  else if (!basic && !point.type) find('result-note').textContent = 'Select a technique or instrument to begin measuring.';
  else if (!basic && ['heights', 'standAngles'].includes(method) && !Number.isFinite(measurement.referenceHeight)) {
    find('result-note').textContent = 'Enter the Main System Stand Height under Microphone Points.';
  } else if (!solution) find('result-note').textContent = issue ?? '';
  else find('result-note').textContent = '';
  find('geometry-panel').hidden = !solution;
  renderDiagram(find('diagram'), method, solution, distanceText);
  renderAngularCalculation(method === 'heights' ? solution : null, speed);
  find('orchestra-panel').hidden = basic;
  if (!basic) {
    const count = measurementCount(session());
    find('measurement-count').textContent = count >= MAX_MEASUREMENTS
      ? `${count} of ${MAX_MEASUREMENTS} measurements used. Clear a measurement or start a new session to add more.`
      : `${count} of ${MAX_MEASUREMENTS} measurements used`;
    for (const button of document.querySelectorAll('[data-add]')) button.disabled = count >= MAX_MEASUREMENTS;
    const gettingWeather = session().air?.source === 'pending';
    find('download-pdf').disabled = gettingWeather;
    find('share-pdf').disabled = gettingWeather;
    find('export-session').disabled = gettingWeather;
    find('export-pending').hidden = !gettingWeather;
    renderStage();
  }
}

function render() {
  for (const button of document.querySelectorAll('[data-mode], [data-units]')) {
    const active = button.dataset.mode === state.mode || button.dataset.units === state.units;
    button.setAttribute('aria-pressed', String(active));
  }
  const basic = state.mode === 'basic';
  find('basic-workspace').hidden = !basic;
  find('advanced-workspace').hidden = basic;
  if (basic) {
    renderBasic();
  } else {
    renderAdvanced();
    if (!session().updatedAt && !unsaved.has(session())) void save();
  }
  renderResults();
}

document.querySelectorAll('[data-mode], [data-units]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.mode) state.mode = button.dataset.mode;
    if (button.dataset.units) state.units = button.dataset.units;
    savePreferences();
    refreshWeather();
    render();
  });
});

find('basic-method').addEventListener('change', (event) => {
  state.basic.method = event.target.value;
  savePreferences();
  renderBasic();
  renderResults();
});

async function chooseSession(targetId) {
  if (unsaved.has(session()) && !await save()) {
    find('session-select').value = state.sessionId;
    find('session-name').value = session().name;
    return;
  }
  state.sessionId = targetId;
  try { rememberActiveSession(localStorage, state.sessionId); } catch { /* The newest record is the fallback. */ }
  render();
}

find('session-select').addEventListener('change', (event) => chooseSession(event.target.value));

find('session-name').addEventListener('input', (event) => {
  const name = event.target.value;
  const saved = [...find('saved-session-names').options].find((option) => option.value === name);
  if (saved) {
    void chooseSession(saved.dataset.id);
    return;
  }
  const current = session();
  const renamed = renameSession(current, name, newId);
  if (renamed.id !== current.id) {
    state.sessions.push(renamed);
    state.sessionId = renamed.id;
  } else {
    current.name = name;
  }
  renderSessionOptions();
  void save();
});

find('session-name').addEventListener('change', (event) => {
  const current = session();
  if (current.name !== event.target.value || !current.name.trim() || current.committed !== false) return;
  current.committed = true;
  void save();
});

find('session-toggle').addEventListener('click', (event) => {
  const settings = find('session-settings');
  settings.hidden = !settings.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!settings.hidden));
});

find('new-session').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const previous = session();
    if ((!previous.updatedAt || unsaved.has(previous)) && !await save()) return;
    if (session() !== previous) return;
    const next = newSession();
    state.sessions.push(next);
    state.sessionId = next.id;
    const saving = save('New session saved on this device.');
    render();
    find('session-name').focus();
    await saving;
  } finally {
    button.disabled = false;
  }
});

find('reset-session').addEventListener('click', async (event) => {
  const current = session();
  if (!window.confirm(`Reset ${sessionName(current)}? This clears its name, notes, points, and measurements.`)) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (unsaved.has(current) && !await save()) return;
    if (session() !== current) return;
    const index = state.sessions.indexOf(current);
    const previousStage = stageSelection;
    const blank = { ...newSession(), id: current.id, updatedAt: current.updatedAt };
    state.sessions[index] = blank;
    stageSelection = undefined;
    if (!await save('Session reset.', { keepSavedConditions: false })) {
      state.sessions[index] = current;
      stageSelection = previousStage;
      unsaved.delete(blank);
    }
    render();
  } finally {
    button.disabled = false;
  }
});

for (const [id, key] of [['venue', 'venue'], ['session-notes', 'notes']]) {
  find(id).addEventListener('input', (event) => {
    session()[key] = event.target.value;
    save();
  });
}

find('main-technique').addEventListener('change', (event) => {
  reference().type = event.target.value;
  save();
  renderReferenceOptions();
  renderPointList();
  renderPointEditor();
  renderResults();
});

find('reference').addEventListener('change', (event) => {
  const current = session();
  const priorReference = current.referenceId;
  current.referenceId = event.target.value;
  if (current.selectedId === current.referenceId) current.selectedId = priorReference;
  stageSelection = undefined;
  save();
  renderReferenceOptions();
  renderPointList();
  renderPointEditor();
  renderResults();
});

function choosePoint(id) {
  session().selectedId = id;
  stageSelection = undefined;
  find('point-list').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  find('point-list').querySelector(`[data-point="${CSS.escape(id)}"]`)?.setAttribute('aria-pressed', 'true');
  renderPointEditor();
  renderResults();
}

find('point-list').addEventListener('click', (event) => {
  const removeId = event.target.closest('[data-remove-point]')?.dataset.removePoint;
  if (removeId) {
    deletePoint(removeId);
    return;
  }
  const id = event.target.closest('[data-point]')?.dataset.point;
  if (id) choosePoint(id);
});

find('orchestra-stage').addEventListener('click', (event) => {
  const section = event.target.closest('[data-section]')?.dataset.section;
  if (!section) return;
  const members = session().points.filter((point) => orchestraSection(point) === section);
  if (members.length === 1) {
    choosePoint(members[0].id);
  } else {
    stageSelection = { sessionId: session().id, section };
    renderStage();
  }
});

find('orchestra-readings').addEventListener('click', (event) => {
  const id = event.target.closest('[data-stage-point]')?.dataset.stagePoint;
  if (id) choosePoint(id);
});

document.querySelectorAll('[data-add]').forEach((button) => {
  button.addEventListener('click', () => {
    const point = newPoint(button.dataset.add);
    session().points.push(point);
    session().selectedId = point.id;
    stageSelection = undefined;
    save();
    renderReferenceOptions();
    renderPointList();
    const list = find('point-list');
    list.scrollTop = list.scrollHeight;
    renderPointEditor();
    renderResults();
    find('point-type').focus();
  });
});

function deletePoint(id) {
  const current = session();
  const point = current.points.find((item) => item.id === id);
  if (!point || id === current.referenceId) return;
  const hasData = point.name.trim() || point.notes.trim() || Number.isFinite(point.standHeight)
    || Object.keys(point.measurements).length || current.points.some((item) => Object.hasOwn(item.measurements, id));
  if (hasData && !window.confirm(`Delete ${pointName(point)} and its measurements?`)) return;
  current.points = current.points.filter(({ id }) => id !== point.id);
  for (const item of current.points) delete item.measurements[point.id];
  if (current.selectedId === id) current.selectedId = current.referenceId;
  stageSelection = undefined;
  save();
  renderReferenceOptions();
  renderPointList();
  renderPointEditor();
  renderResults();
  find('point-list').querySelector('[aria-pressed="true"]')?.focus();
}

for (const [id, key] of [['point-type', 'type'], ['point-name', 'name'], ['point-notes', 'notes']]) {
  find(id).addEventListener(key === 'type' ? 'change' : 'input', (event) => {
    selectedPoint()[key] = event.target.value;
    if (key === 'type') {
      stageSelection = undefined;
      renderPointEditor();
    }
    if (key !== 'notes') {
      renderReferenceOptions();
      renderPointList();
      renderResults();
    }
    save();
  });
}

find('point-method').addEventListener('change', (event) => {
  const point = selectedPoint();
  if (!measurementMethods.includes(event.target.value) || !hasMeasurementSpace(session(), point)) return;
  const existing = point.measurements[session().referenceId];
  if (existing) existing.method = event.target.value;
  else if (defaultMeasurement(point).method !== event.target.value) editMeasurement(point).method = event.target.value;
  save();
  renderPointList();
  renderPointEditor();
  renderResults();
});

find('clear-measurement').addEventListener('click', () => {
  const current = session();
  if (!window.confirm('Clear this measurement against the selected main system?')) return;
  delete selectedPoint().measurements[current.referenceId];
  save();
  render();
});

function refreshWeather(renew = false) {
  const day = localDay(Date.now());
  if (weather?.day === day && (renew !== true || !weather.settled)) return;
  const request = { day, settled: false, air: null };
  weather = request;
  void getLocalConditions().then((conditions) => lockSessions(() => {
    const reading = conditions?.air;
    request.air = reading && localDay(reading.measuredAt) === day ? reading : null;
    request.settled = true;
    for (const item of state.sessions) {
      if (item.air?.source !== 'pending') continue;
      const captureDay = item.createdDay;
      if (captureDay > day || (captureDay !== day && weather !== request)) continue;
      const capture = captureDay === day ? conditions : null;
      let updated = finalizeSessionConditions(item, captureDay, capture);
      try {
        const stored = readSessionMemory(localStorage, item.id);
        if (stored && sameRecording(item, stored)) {
          const finalized = finalizeSessionConditions(stored, captureDay, capture);
          if (finalized !== stored) writeSessionMemory(localStorage, finalized);
          updated = finalized;
        }
      } catch {
        unsaved.add(item);
        if (item.id === state.sessionId) find('save-status').textContent = 'Could not save recording conditions. Changes are in memory.';
      }
      item.air = updated.air;
      item.location = updated.location;
    }
    if (state.mode === 'advanced') renderPointList();
    renderResults();
  })).catch(() => {
    request.settled = true;
    for (const item of state.sessions) Object.assign(item, finalizeSessionConditions(item, day, null));
    renderResults();
  });
}

window.addEventListener('storage', (event) => {
  const saved = sessionFromEvent(event.key, event.newValue);
  if (!saved) return;
  const index = state.sessions.findIndex(({ id }) => id === saved.id);
  if (saved.id === state.sessionId) {
    const current = session();
    // Keep this tab's edits. The next save preserves a competing revision separately.
    if (sameRecording(current, saved) && current.air?.source === 'pending' && saved.air?.source !== 'pending') {
      current.air = saved.air;
      current.location = saved.location;
      if (state.mode === 'advanced') renderPointList();
      renderResults();
    }
    return;
  }
  if (index < 0) state.sessions.push(saved);
  else if (saved.updatedAt >= state.sessions[index].updatedAt) state.sessions[index] = saved;
  renderSessionOptions();
});

window.addEventListener('pageshow', refreshWeather);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshWeather();
});

function sessionReport() {
  const current = session();
  const air = sessionAir();
  const speed = speedOfSound(air.celsius);
  const source = air.source === 'location' ? 'Outdoor estimate from Open-Meteo'
    : air.source === 'manual' ? 'Saved temperature' : 'Default';
  const precision = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6, useGrouping: false });
  const preciseDistance = isUS()
    ? (meters) => `${precision.format(meters / METERS_PER_FOOT)} ft`
    : (meters) => `${precision.format(meters)} m`;
  const coordinate = (value, positive, negative) => `${Math.abs(value).toFixed(2)}° ${value < 0 ? negative : positive}`;
  const { location } = current;
  return makeReport({
    name: sessionName(current),
    venue: current.venue,
    location: location ? `${coordinate(location.latitude, 'N', 'S')}, ${coordinate(location.longitude, 'E', 'W')}` : '',
    recordedDay: current.createdDay ?? (Number.isFinite(current.createdAt) ? localDay(current.createdAt) : ''),
    notes: current.notes,
    reference: pointName(reference()),
    temperature: temperatureText(air),
    airSource: source,
    speed: isUS() ? `${(speed / METERS_PER_FOOT).toFixed(3)} ft/s` : `${speed.toFixed(3)} m/s`,
    points: current.points.filter((point) =>
      point.id === current.referenceId || (point.type && Object.hasOwn(point.measurements, current.referenceId))
    ).map((point) => {
      const isReference = point.id === current.referenceId;
      const measurement = measurementFor(point);
      const { solution, delay } = measurementResult(isReference ? null : measurement, speed);
      const inputs = methods[measurement.method].fields
        .filter(([key]) => key !== 'referenceHeight' && Number.isFinite(measurement[key]))
        .map(([key, label]) => `${label}: ${isAngleField(key) ? angleText(measurement[key]) : preciseDistance(measurement[key])}`);
      if (solution && ['angle', 'heights', 'standAngles'].includes(measurement.method)) inputs.push(`Travel Path: ${preciseDistance(solution.path)}`);
      return {
        name: pointName(point),
        type: point.type ? `${pointCatalog(point).label} / ${point.type}` : pointCatalog(point).label,
        method: isReference ? 'Reference Main System' : methods[measurement.method].label,
        inputs: isReference && Number.isFinite(point.standHeight)
          ? [`Main System Stand Height: ${preciseDistance(point.standHeight)}`]
          : isReference ? [] : inputs,
        result: isReference ? 'Reference' : delay === null ? 'Pending' : `${delayText(delay)} ms`,
        notes: point.notes,
      };
    }),
  });
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

find('export-session').addEventListener('click', () => {
  const name = sessionName(session()).replace(/[^\p{L}\p{N} ._-]/gu, '-');
  downloadFile(new File([createSessionBackup(session())], `${name} - Session Backup.json`, { type: 'application/json' }));
  find('share-menu').open = false;
});

find('import-session').addEventListener('click', () => find('session-backup-file').click());
find('session-backup-file').addEventListener('change', async (event) => {
  const input = event.target;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const restored = importSessionBackup(await file.text(), newId(), Date.now());
    if (unsaved.has(session()) && !await save()) return;
    state.sessions.push(restored);
    state.sessionId = restored.id;
    await save('Session backup restored as a separate session.');
    render();
  } catch (error) {
    find('save-status').textContent = error.message || 'Could not restore the session backup.';
  }
});

find('share-pdf').hidden = !navigator.canShare?.({
  files: [new File([''], 'session.pdf', { type: 'application/pdf' })],
});

for (const id of ['download-pdf', 'share-pdf']) {
  find(id).addEventListener('click', async () => {
    if (session().air?.source === 'pending') return;
    find('share-menu').open = false;
    find('share-menu').querySelector('summary').focus();
    try {
      const file = sessionReport();
      if (id === 'share-pdf' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: sessionName(session()) });
      } else {
        downloadFile(file);
      }
    } catch (error) {
      if (error.name !== 'AbortError') find('save-status').textContent = 'PDF export failed. Try Download PDF.';
    }
  });
}

render();
refreshWeather();
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./service-worker.js').catch(() => {});
}
