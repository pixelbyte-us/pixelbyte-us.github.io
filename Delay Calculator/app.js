import {
  METERS_PER_FOOT, METERS_PER_INCH, celsiusToFahrenheit, feetAndInchesToMeters,
  isAngleField, isValidAngle, measurementResult, metersToFeetAndInches, propagationMilliseconds, speedOfSound,
} from './acoustic-math.js';
import { arrayCatalog, arrayTypeGroup, catalogs, methods } from './catalog.js';
import { formatAngularCalculation } from './calculation-display.js';
import { renderDiagram } from './diagram.js';
import { orchestraSection, renderOrchestra } from './orchestra-view.js';
import { makeReport } from './report.js';
import {
  creationAir, createSessionBackup, defaultAir, finalizeSessionAir, hasMeasurementSpace,
  importSessionBackup, loadSessionMemories, localDay, MAX_MEASUREMENTS, measurementCount,
  readSessionMemory, rememberActiveSession, saveSessionMemory, saveWorkspace, sessionFromEvent,
  withSessionLock, writeSessionMemory,
} from './session-memory.js';
import { getLocalTemperature } from './weather.js';

const find = (id) => document.getElementById(id);
let weather;
let stageSelection;
const unsaved = new Set();
const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
  (byte) => byte.toString(16).padStart(2, '0')).join('');
const lockSessions = (task) => withSessionLock(navigator.locks, task);
const numberText = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4, useGrouping: false });

function newPoint(category) {
  return {
    id: newId(),
    category,
    type: category === 'main' ? Object.values(catalogs.main.groups)[0][0] : '',
    name: '',
    notes: '',
    measurements: {},
  };
}

function newSession() {
  const main = newPoint('main');
  return {
    id: newId(), name: '', venue: '', notes: '', points: [main],
    referenceId: main.id, selectedId: main.id,
  };
}

function restoreStandHeights(item) {
  const readings = new Map(item.points.map(({ id }) => [id, new Set()]));
  for (const point of item.points) {
    for (const [mainId, measurement] of Object.entries(point.measurements)) {
      if (!['heights', 'standAngles'].includes(measurement.method)) continue;
      if (Number.isFinite(measurement.referenceHeight)) readings.get(mainId)?.add(measurement.referenceHeight);
      if (Number.isFinite(measurement.pointHeight)) readings.get(point.id).add(measurement.pointHeight);
    }
  }
  for (const point of item.points) {
    const heights = readings.get(point.id);
    // Conflicting older readings stay with their original measurements.
    if (!Object.hasOwn(point, 'standHeight') && heights.size === 1) {
      [point.standHeight] = heights;
    }
  }
}

function load() {
  let loaded;
  try {
    loaded = loadSessionMemories(localStorage, Date.now());
  } catch {
    // The calculator can still run when browser storage is unavailable.
  }
  const sessions = loaded?.sessions.length ? loaded.sessions : [newSession()];
  for (const item of sessions) restoreStandHeights(item);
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
    basic: Object.hasOwn(methods, basic.method) && basic.method !== 'source' ? basic : { method: 'direct' },
  };
}

const state = await lockSessions(load).catch(load);
const session = () => state.sessions.find(({ id }) => id === state.sessionId) ?? state.sessions[0];
const reference = () => session().points.find(({ id }) => id === session().referenceId);
const selectedPoint = () => session().points.find(({ id }) => id === session().selectedId);
const pointName = (point) => point.name.trim() || point.type || 'Untyped Array';
const pointCatalog = (point) => point.category === 'main' ? catalogs.main : arrayCatalog;
const sessionName = (item) => item.name.trim() || 'Untitled Session';
const isUS = () => state.units === 'us';
const liveAir = () => weather?.day === localDay(Date.now()) ? weather.air ?? defaultAir : defaultAir;
const sessionAir = () => session().air ?? liveAir();

function savePreferences() {
  try {
    saveWorkspace(localStorage, { mode: state.mode, units: state.units, basic: state.basic });
  } catch { /* Session records have their own save and error handling. */ }
}

async function save(message = '') {
  const current = session();
  unsaved.add(current);
  if (!Object.hasOwn(current, 'createdAt')) {
    current.createdAt = Date.now();
    current.createdDay = localDay(current.createdAt);
    refreshWeather(true);
    current.air = creationAir(current.createdDay, weather);
  }
  try {
    await lockSessions(() => {
      const firstSave = !current.updatedAt;
      const active = session() === current;
      const { saved, other } = saveSessionMemory(localStorage, current, Date.now(), newId);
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
  if (measurement.method !== 'heights') return measurement;
  return {
    ...measurement,
    referenceHeight: Object.hasOwn(main, 'standHeight') ? main.standHeight : measurement.referenceHeight,
    pointHeight: Object.hasOwn(point, 'standHeight') ? point.standHeight : measurement.pointHeight,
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

function delayText(milliseconds, signed = false) {
  if (milliseconds === null || !Number.isFinite(milliseconds)) return '—';
  const roundedMagnitude = Math.abs(milliseconds).toFixed(2);
  if (Number(roundedMagnitude) === 0) return '0.00';
  const sign = milliseconds < 0 ? '−' : signed ? '+' : '';
  return sign + roundedMagnitude;
}

function setOptions(select, entries, selected) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value, false, value === selected)));
}

function setMethodOptions(select, active, advanced = false) {
  const keys = advanced ? ['direct', 'heights', 'source'] : ['direct', 'heights'];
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

function renderFields(container, fields, measurement, update) {
  container.replaceChildren(...fields.map(([key, title]) => {
    const id = `${container.id}-${key}`;
    const angle = isAngleField(key);
    const [first, second] = isUS() && !angle
      ? metersToFeetAndInches(measurement[key] ?? null)
      : [measurement[key]];
    const unit = angle ? '°' : isUS() ? 'ft' : 'm';
    const field = document.createElement('div');
    field.className = 'field';
    field.dataset.field = key;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = title;
    const firstControl = numericInput(id, title, first, unit);
    const firstInput = firstControl.querySelector('input');
    field.append(label);
    if (angle && Number.isFinite(first) && !isValidAngle(key, first)) {
      firstInput.setAttribute('aria-invalid', 'true');
    }
    if (second !== undefined) {
      const group = document.createElement('div');
      group.className = 'us-distance';
      const secondControl = numericInput(`${id}-inches`, title, second, 'in');
      const secondInput = secondControl.querySelector('input');
      group.append(firstControl, secondControl);
      group.addEventListener('input', () => {
        for (const input of [firstInput, secondInput]) {
          input.setAttribute('aria-invalid', String(!input.validity.valid));
        }
        const distance = firstInput.validity.valid && secondInput.validity.valid
          ? feetAndInchesToMeters(readNumber(firstInput), readNumber(secondInput))
          : null;
        if (firstInput.validity.valid && secondInput.validity.valid) update(key, distance);
      });
      secondInput.addEventListener('change', () => {
        if (readNumber(secondInput) === 12 && firstInput.validity.valid) {
          firstInput.value = (readNumber(firstInput) ?? 0) + 1;
          secondInput.value = 0;
        }
      });
      field.append(group);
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
    delay: delay === null ? null : `${delayText(delay, measurement.method === 'source')} ms`,
    distance: Number.isFinite(solution.path) ? distanceText(solution.path) : null,
  };
}

function renderStage() {
  const current = session();
  const points = current.points.filter((point) => point.type).map((point) => ({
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
    return button;
  });
  find('point-list').replaceChildren(...items);
}

function renderReferenceOptions() {
  const current = session();
  setOptions(find('reference'), current.points
    .filter(({ category }) => category === 'main')
    .map((point) => [point.id, pointName(point)]), current.referenceId);
}

function renderSessionOptions() {
  const name = sessionName(session());
  find('session-summary').textContent = name;
  find('session-toggle').setAttribute('aria-label', `Session settings for ${name}`);
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const choices = [...state.sessions].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .map((item) => [item.id, item.createdAt ? `${sessionName(item)} · ${date.format(item.createdAt)}` : sessionName(item)]);
  setOptions(find('session-select'), choices, session().id);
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
  find('remove-point').hidden = isReference;
  const hasSpace = !isReference && hasMeasurementSpace(session(), point);
  find('point-measurement').hidden = isReference || !point.type || !hasSpace;
  find('clear-measurement').hidden = !Object.hasOwn(point.measurements, session().referenceId);
  const typeSelect = find('point-type');
  typeSelect.replaceChildren(...Object.entries(catalog.groups).map(([groupLabel, entries]) => {
    const group = document.createElement('optgroup');
    group.label = groupLabel;
    group.append(...entries.map((entry) => new Option(entry, entry, false, entry === point.type)));
    return group;
  }));
  if (typeSelect.value !== point.type) {
    const savedType = new Option(point.type || 'Select a technique or instrument', point.type, false, true);
    savedType.disabled = true;
    typeSelect.prepend(savedType);
  }
  const mainHeight = find('main-height');
  mainHeight.hidden = !isReference;
  if (isReference) {
    renderFields(mainHeight, [['standHeight', 'Main System Stand Height']], point, (key, value) => {
      point[key] = value;
      save();
      renderPointList();
      renderResults();
    });
    return;
  }
  if (!point.type || !hasSpace) return;
  const measurement = measurementFor(point);
  const method = methods[measurement.method];
  setMethodOptions(find('point-method'), measurement.method, true);
  find('point-help').textContent = method.help ?? '';
  renderFields(find('point-fields'), method.fields, measurement, (key, value) => {
    if (measurement.method === 'heights' && key === 'referenceHeight') reference().standHeight = value;
    else if (measurement.method === 'heights' && key === 'pointHeight') point.standHeight = value;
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

function alignmentNote(delay) {
  if (delay === null) return 'Enter both paths to compare arrival times.';
  if (delay === 0) return 'The two paths have the same arrival time.';
  return delay > 0 ? 'Delay the point mic by this amount.' : 'Delay the main system by this magnitude.';
}

function renderAngularCalculation(solution, speed) {
  find('angular-calculation').hidden = !solution;
  find('angular-comparison').hidden = !solution;
  if (!solution) return;
  const { horizontal, extraDistance } = solution;
  const extraDelay = propagationMilliseconds(extraDistance, speed);
  find('base-distance-value').textContent = distanceText(horizontal);
  find('extra-distance-value').textContent = extraDistanceText(extraDistance);
  find('extra-delay-value').textContent = extraDelay === 0
    ? ''
    : extraDelay < 0.001 ? '(< 0.001 ms)' : `(+${extraDelay.toFixed(3)} ms)`;
  const equations = formatAngularCalculation(solution, speed, state.units);
  find('math-height').textContent = equations.height;
  find('math-distance').textContent = equations.distance;
  find('math-delay').textContent = equations.delay;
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
  const signed = method === 'source';
  find('result-title').textContent = signed ? 'Alignment Delay' : 'Travel Time to Main System';
  find('delay').textContent = delayText(delay, signed);
  find('result-metrics').hidden = !solution || method === 'direct';
  find('path-label').textContent = signed ? 'Source to Main System' : 'Distance to Main System';
  const pathText = distanceText(signed ? solution?.referencePath : solution?.path);
  const sameRoundedDistance = solution?.extraDistance > 0 && pathText === distanceText(solution.horizontal);
  find('path-value').textContent = sameRoundedDistance ? `≈ ${pathText}` : pathText;
  find('second-metric').hidden = !signed;
  find('angle-label').textContent = 'Source to Point';
  find('angle-value').textContent = distanceText(solution?.pointPath);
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
  else if (signed) find('result-note').textContent = alignmentNote(delay);
  else if (!solution) find('result-note').textContent = issue ?? '';
  else find('result-note').textContent = '';
  find('geometry-panel').hidden = !solution;
  renderDiagram(find('diagram'), find('legend'), method, solution, distanceText);
  renderAngularCalculation(method === 'heights' ? solution : null, speed);
  find('orchestra-panel').hidden = basic;
  if (!basic) {
    const count = measurementCount(session());
    find('measurement-count').textContent = count >= MAX_MEASUREMENTS
      ? `${count} of ${MAX_MEASUREMENTS} measurements used. Clear a measurement or start a new session to add more.`
      : `${count} of ${MAX_MEASUREMENTS} measurements used`;
    document.querySelector('[data-add="array"]').disabled = count >= MAX_MEASUREMENTS;
    const gettingWeather = session().air?.source === 'pending';
    find('download-pdf').disabled = gettingWeather;
    find('share-pdf').disabled = gettingWeather;
    find('pdf-pending').hidden = !gettingWeather;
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
  if (basic) renderBasic();
  else renderAdvanced();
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

find('session-select').addEventListener('change', async (event) => {
  const targetId = event.target.value;
  if (unsaved.has(session()) && !await save()) {
    event.target.value = state.sessionId;
    return;
  }
  state.sessionId = targetId;
  try { rememberActiveSession(localStorage, state.sessionId); } catch { /* The newest record is the fallback. */ }
  render();
});

find('session-toggle').addEventListener('click', (event) => {
  const settings = find('session-settings');
  settings.hidden = !settings.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!settings.hidden));
});

find('new-session').addEventListener('click', async () => {
  if (unsaved.has(session()) && !await save()) return;
  const previous = session();
  const next = newSession();
  if (!previous.updatedAt) state.sessions = state.sessions.filter((item) => item !== previous);
  state.sessions.push(next);
  state.sessionId = next.id;
  save('New session saved on this device.');
  render();
  find('session-name').focus();
});

find('save-session').addEventListener('click', async () => {
  if (await save('Session saved on this device.')) renderSessionOptions();
  renderResults();
});

for (const [id, key] of [['session-name', 'name'], ['venue', 'venue'], ['session-notes', 'notes']]) {
  find(id).addEventListener('input', (event) => {
    session()[key] = event.target.value;
    if (key === 'name') renderSessionOptions();
    save();
  });
}

find('reference').addEventListener('change', (event) => {
  const current = session();
  const priorReference = current.referenceId;
  current.referenceId = event.target.value;
  if (current.selectedId === current.referenceId) current.selectedId = priorReference;
  stageSelection = undefined;
  save();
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
    renderPointEditor();
    renderResults();
    find('point-type').focus();
  });
});

find('remove-point').addEventListener('click', () => {
  const current = session();
  const point = selectedPoint();
  if (point.id === current.referenceId || !window.confirm(`Remove ${pointName(point)} and its measurements?`)) return;
  current.points = current.points.filter(({ id }) => id !== point.id);
  for (const item of current.points) delete item.measurements[point.id];
  current.selectedId = current.referenceId;
  stageSelection = undefined;
  save();
  renderReferenceOptions();
  renderPointList();
  renderPointEditor();
  renderResults();
  find('point-list').querySelector('[aria-pressed="true"]')?.focus();
});

for (const [id, key] of [['point-type', 'type'], ['point-name', 'name'], ['point-notes', 'notes']]) {
  find(id).addEventListener('input', (event) => {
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
  if (!hasMeasurementSpace(session(), point)) return;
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
  const now = Date.now();
  const day = localDay(now);
  if (weather?.day === day && (renew !== true || !weather.settled || now - weather.startedAt < 30 * 60000)) return;
  const request = { day, startedAt: now, settled: false, air: null };
  weather = request;
  void getLocalTemperature().then((reading) => lockSessions(() => {
    request.air = reading && localDay(reading.measuredAt) === day ? reading : null;
    request.settled = true;
    for (const item of state.sessions) {
      if (item.air?.source !== 'pending') continue;
      const captureDay = item.createdDay;
      if (captureDay > day || (captureDay !== day && weather !== request)) continue;
      const capture = captureDay === day ? request.air : null;
      const next = finalizeSessionAir(item, captureDay, capture);
      try {
        const stored = readSessionMemory(localStorage, item.id);
        if (stored) {
          const updated = finalizeSessionAir(stored, captureDay, capture);
          if (updated !== stored) writeSessionMemory(localStorage, updated);
          item.air = updated.air;
        } else {
          item.air = next.air;
        }
      } catch {
        item.air = next.air;
        unsaved.add(item);
        if (item.id === state.sessionId) find('save-status').textContent = 'Could not save the session temperature. Changes are in memory.';
      }
    }
    if (state.mode === 'advanced') renderPointList();
    renderResults();
  })).catch(() => {
    request.settled = true;
    for (const item of state.sessions) Object.assign(item, finalizeSessionAir(item, day, null));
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
    if (current.air?.source === 'pending' && saved.air?.source !== 'pending') {
      current.air = saved.air;
      if (state.mode === 'advanced') renderPointList();
      renderResults();
    }
    return;
  }
  restoreStandHeights(saved);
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
  return makeReport({
    name: sessionName(current),
    venue: current.venue,
    notes: current.notes,
    reference: pointName(reference()),
    temperature: temperatureText(air),
    airSource: current.createdDay ? `${source} · ${current.createdDay}` : source,
    speed: isUS() ? `${(speed / METERS_PER_FOOT).toFixed(3)} ft/s` : `${speed.toFixed(3)} m/s`,
    points: current.points.filter((point) =>
      point.type && (point.id === current.referenceId || Object.hasOwn(point.measurements, current.referenceId))
    ).map((point) => {
      const isReference = point.id === current.referenceId;
      const measurement = measurementFor(point);
      const { solution, delay } = measurementResult(isReference ? null : measurement, speed);
      const inputs = methods[measurement.method].fields
        .filter(([key]) => Number.isFinite(measurement[key]))
        .map(([key, label]) => `${label}: ${isAngleField(key) ? angleText(measurement[key]) : preciseDistance(measurement[key])}`);
      if (solution && ['angle', 'heights', 'standAngles'].includes(measurement.method)) inputs.push(`Travel Path: ${preciseDistance(solution.path)}`);
      return {
        name: pointName(point),
        type: `${pointCatalog(point).label} / ${point.type}`,
        method: isReference ? 'Reference Main System' : methods[measurement.method].label,
        inputs: isReference && Number.isFinite(point.standHeight)
          ? [`Main System Stand Height: ${preciseDistance(point.standHeight)}`]
          : isReference ? [] : inputs,
        result: isReference ? 'Reference' : delay === null ? 'Pending' : `${delayText(delay, measurement.method === 'source')} ms`,
        interpretation: delay !== null && measurement.method === 'source' ? alignmentNote(delay) : '',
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
