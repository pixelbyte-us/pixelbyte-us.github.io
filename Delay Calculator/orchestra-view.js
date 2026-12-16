import { arrayTypeGroup } from './catalog.js';

const sections = {
  choir: 'Choir',
  keys: 'Harp, Keys',
  percussion: 'Percussion',
  brass: 'Brass',
  basses: 'Basses',
  winds: 'Woodwinds',
  violinOne: 'Violin I',
  violinTwo: 'Violin II',
  viola: 'Viola',
  cello: 'Cello',
  solo: 'Soloists',
  left: 'Left Flank',
  mains: 'Main Arrays',
  right: 'Right Flank',
};

const dedicatedSeats = new Map([
  ['Violin I', 'violinOne'], ['Violin II', 'violinTwo'], ['Viola', 'viola'],
  ['Cello', 'cello'], ['Double Bass', 'basses'], ['Harp', 'keys'], ['Second Harp', 'keys'],
  ['Piano', 'keys'], ['Celesta', 'keys'], ['Organ', 'keys'], ['Harpsichord', 'keys'],
  ['Flank L', 'left'], ['Flank R', 'right'],
]);

const familySeats = {
  'Choir Microphones': 'choir',
  Stereo: 'mains',
  'Orchestral Arrays': 'mains',
  'Surround & Immersive': 'mains',
  'Flanks & Fills': 'mains',
  Woodwinds: 'winds',
  Brass: 'brass',
  Percussion: 'percussion',
  'Keys & Soloists': 'solo',
};

export function orchestraSection(point) {
  if (!point?.type) return point?.category === 'main' ? 'mains' : null;
  return dedicatedSeats.get(point.type) ?? familySeats[arrayTypeGroup(point.type)] ??
    (point.category === 'main' ? 'mains' : point.category === 'choir' ? 'choir' : 'solo');
}

function textElement(tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
}

export function renderOrchestra(stage, readings, points, activeSection, activeId) {
  const focused = document.activeElement;
  const focusedSection = stage.contains(focused) ? focused.dataset.section : undefined;
  const focusedPoint = readings.contains(focused) ? focused.dataset.stagePoint : undefined;
  const bySection = new Map();
  for (const point of points) {
    if (!bySection.has(point.section)) bySection.set(point.section, []);
    bySection.get(point.section).push(point);
  }
  const sectionButtons = Object.entries(sections).map(([id, label]) => {
    const members = bySection.get(id) ?? [];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'orchestra-section';
    button.dataset.section = id;
    button.disabled = members.length === 0;
    button.setAttribute('aria-pressed', String(id === activeSection));
    button.append(textElement('span', label));
    const hasReference = members.some((point) => point.reference);
    if (hasReference) button.dataset.reference = 'true';
    if (members.length) {
      const details = members.length === 1
        ? members[0].delay ?? '1 point'
        : hasReference ? `Ref · ${members.length} points` : `${members.length} points`;
      button.append(textElement('span', details, 'section-detail'));
    }
    return button;
  });
  stage.replaceChildren(...sectionButtons);
  sectionButtons.find((button) => button.dataset.section === focusedSection)?.focus({ preventScroll: true });

  const members = bySection.get(activeSection) ?? [];
  const pointButtons = members.map((point) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'point-row orchestra-point';
    button.dataset.stagePoint = point.id;
    button.setAttribute('aria-pressed', String(point.id === activeId));
    button.append(textElement('strong', point.name, 'orchestra-point-name'));
    const data = document.createElement('span');
    data.className = 'orchestra-point-data';
    data.append(textElement('strong', point.delay ?? 'Awaiting measurement'));
    if (point.distance) data.append(textElement('small', point.distance));
    button.append(data);
    return button;
  });
  readings.hidden = pointButtons.length === 0;
  readings.replaceChildren(...pointButtons);
  pointButtons.find((button) => button.dataset.stagePoint === focusedPoint)?.focus({ preventScroll: true });
}
