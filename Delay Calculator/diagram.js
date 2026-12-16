const legend = {
  source: [['path', 'Path to Point'], ['guide', 'Path to Reference']],
};

function endpoint(x, y, label, anchor = 'middle', offset = 24) {
  return `<circle class="plot-point" cx="${x}" cy="${y}" r="5"/>
    <text x="${x}" y="${y + offset}" text-anchor="${anchor}">${label}</text>`;
}

function measurementTriangle({ horizontal, rise, path }, distance) {
  const mainX = 150;
  const pointX = 370;
  const top = 58;
  const base = 178;
  const mainHigher = rise <= 0;
  const mainY = mainHigher ? top : base;
  const pointY = mainHigher ? base : top;
  const cornerX = mainHigher ? mainX : pointX;
  const inside = mainHigher ? 1 : -1;
  const triangleEnd = mainHigher ? pointX : mainX;
  return `<path class="plot-triangle" d="M ${mainX} ${mainY} L ${pointX} ${pointY} L ${cornerX} ${base} Z"/>
    <path class="plot-secondary" d="M ${cornerX} ${top} V ${base} H ${triangleEnd}"/>
    <path class="plot-right-angle" d="M ${cornerX} ${base - 14} h ${inside * 14} v 14"/>
    <path class="plot-path" d="M ${mainX} ${mainY} L ${pointX} ${pointY}"/>
    <circle class="plot-point" cx="${mainX}" cy="${mainY}" r="5"/>
    <circle class="plot-point" cx="${pointX}" cy="${pointY}" r="5"/>
    <text class="triangle-label" x="${mainX}" y="${mainY - 13}" text-anchor="middle">Main System</text>
    <text class="triangle-label" x="${pointX}" y="${pointY - 13}" text-anchor="middle">Point</text>
    <text class="plot-distance triangle-distance" x="260" y="106" text-anchor="middle">${distance(path)}</text>
    <text class="triangle-label" x="${cornerX - inside * 12}" y="123" text-anchor="${mainHigher ? 'end' : 'start'}">${distance(Math.abs(rise))}</text>
    <text class="triangle-label" x="260" y="${base + 26}" text-anchor="middle">Base to Base · ${distance(horizontal)}</text>`;
}

function micStand(x, top, floor, label) {
  return `<g class="mic-stand">
    <ellipse class="stand-shadow" cx="${x}" cy="${floor + 2}" rx="39" ry="6"/>
    <path class="stand-leg" d="M ${x} ${floor - 29} l -31 29 m 31 -29 l 31 29 m -31 -29 v 29"/>
    <path class="stand-leg" d="M ${x} ${top + 10} V ${floor - 24}"/>
    <path class="stand-highlight" d="M ${x - 1} ${top + 12} V ${floor - 30}"/>
    <rect class="stand-clutch" x="${x - 4}" y="${(top + floor) / 2}" width="8" height="10" rx="2"/>
    <path class="stand-leg" d="M ${x} ${top + 11} v -7"/>
    <g transform="translate(${x}, ${top}) rotate(-12)">
      <rect class="stand-capsule" x="-17" y="-5" width="26" height="10" rx="3"/>
      <rect class="stand-grille" x="5" y="-6" width="14" height="12" rx="3"/>
      <path class="stand-highlight" d="M 10 -3 v 6 m 4 -6 v 6"/>
    </g>
    <text class="stand-name" x="${x}" y="${top - 20}" text-anchor="middle">${label}</text>
  </g>`;
}

function standHeight(x, top, floor, label, height) {
  return `<path class="stand-dimension" d="M ${x} ${top} V ${floor} m -5 0 h 10 M ${x - 5} ${top} h 10"/>
    <text class="dimension-caption" x="${x}" y="${(top + floor) / 2 - 8}" text-anchor="middle">${label}</text>
    <text class="dimension-reading" x="${x}" y="${(top + floor) / 2 + 12}" text-anchor="middle">${height}</text>`;
}

function standTriangle({ referenceHeight, pointHeight, horizontal, rise, path }, distance) {
  const mainX = 143;
  const pointX = 377;
  const upper = 78;
  const lower = 156;
  const floor = 242;
  const sameHeight = rise === 0;
  const mainHigher = rise < 0;
  const mainY = sameHeight ? 115 : mainHigher ? upper : lower;
  const pointY = sameHeight ? 115 : mainHigher ? lower : upper;
  const corner = mainHigher ? mainX : pointX;
  const inward = mainHigher ? 1 : -1;
  const difference = distance(Math.abs(rise));
  // The right-triangle inset keeps the zero-height-difference case readable.
  const triangle = sameHeight
    ? `<path class="plot-triangle" d="M 199 174 L 269 215 H 199 Z"/>
       <path class="plot-secondary" d="M 199 174 V 215 H 269"/>
       <path class="plot-path stand-inset-path" d="M 199 174 L 269 215"/>
       <path class="plot-right-angle" d="M 199 206 h 9 v 9"/>
       <text class="dimension-reading" x="284" y="215">Δ ${difference}</text>`
    : `<path class="plot-triangle" d="M ${mainX} ${mainY} L ${pointX} ${pointY} L ${corner} ${lower} Z"/>
       <path class="plot-secondary" d="M ${corner} ${upper} V ${lower} H ${mainHigher ? pointX : mainX}"/>
       <path class="plot-right-angle" d="M ${corner} ${lower - 12} h ${inward * 12} v 12"/>
       <text class="dimension-reading" x="${corner + inward * 23}" y="${lower - 11}" text-anchor="${mainHigher ? 'start' : 'end'}">Δ ${difference}</text>`;
  return `<path class="stand-floor" d="M 35 ${floor} H 485"/>
    ${triangle}
    ${micStand(mainX, mainY, floor, 'Main System')}
    ${micStand(pointX, pointY, floor, 'Point Mic')}
    <path class="plot-path" d="M ${mainX} ${mainY} L ${pointX} ${pointY}"/>
    <circle class="stand-anchor" cx="${mainX}" cy="${mainY}" r="3"/>
    <circle class="stand-anchor" cx="${pointX}" cy="${pointY}" r="3"/>
    <text class="plot-distance triangle-distance" x="260" y="105" text-anchor="middle">${distance(path)}</text>
    ${standHeight(68, mainY, floor, 'Stand Height', distance(referenceHeight))}
    ${standHeight(452, pointY, floor, 'Stand Height', distance(pointHeight))}
    <path class="stand-dimension" d="M ${mainX} 266 H ${pointX} M ${mainX} 260 v 12 M ${pointX} 260 v 12"/>
    <text class="dimension-reading" x="260" y="294" text-anchor="middle">Base to Base · ${distance(horizontal)}</text>`;
}

function sourcePaths({ referencePath, pointPath }, distance) {
  const scale = Math.max(referencePath, pointPath) || 1;
  const start = 76;
  return [[referencePath, 89, 'Reference', 'plot-secondary'], [pointPath, 165, 'Point', 'plot-path']]
    .map(([path, y, label, className]) => {
      const end = start + 320 * path / scale;
      return `<text x="${start}" y="${y - 14}">Source</text>
        <path class="${className}" d="M ${start} ${y} H ${end}"/>
        ${endpoint(end, y, label, 'start')}
        <text class="plot-distance" x="${Math.max(end + 12, 145)}" y="${y - 12}">${distance(path)}</text>`;
    }).join('');
}

export function renderDiagram(svg, key, method, solution, distance) {
  svg.setAttribute('viewBox', method === 'heights' ? '0 0 520 312' : '0 0 520 258');
  key.replaceChildren(...(legend[method] ?? []).map(([className, text]) => {
    const item = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.className = className;
    item.append(swatch, text);
    return item;
  }));
  if (!solution) {
    svg.innerHTML = `<text x="260" y="132" text-anchor="middle">${method ? 'Enter measurements to plot the path' : 'Select a measured point to plot its path'}</text>`;
    svg.setAttribute('aria-label', 'No measurement to plot');
    return;
  }
  const { path } = solution;
  if (method === 'source') {
    svg.innerHTML = sourcePaths(solution, distance);
    svg.setAttribute('aria-label', `Two paths from one source. Reference ${distance(solution.referencePath)}. Point ${distance(solution.pointPath)}.`);
    return;
  }
  if (method === 'direct') {
    svg.innerHTML = path === 0 ? endpoint(260, 129, 'Main System and Point') :
      `<path class="plot-path" d="M 80 129 H 440"/>
      ${endpoint(80, 129, 'Main System')}${endpoint(440, 129, 'Point')}
      <text class="plot-distance" x="260" y="111" text-anchor="middle">${distance(path)}</text>`;
    svg.setAttribute('aria-label', `Distance to main system ${distance(path)}.`);
  } else if (method === 'heights') {
    svg.innerHTML = standTriangle(solution, distance);
    svg.setAttribute('aria-label', `Mic stand schematic. Main system stand height ${distance(solution.referenceHeight)}. Point stand height ${distance(solution.pointHeight)}. Base to base ${distance(solution.horizontal)}. Height difference ${distance(Math.abs(solution.rise))}. Distance to main system ${distance(path)}.`);
  } else {
    svg.innerHTML = measurementTriangle(solution, distance);
    svg.setAttribute('aria-label', `Right triangle schematic. Base to base ${distance(solution.horizontal)}. Height difference ${distance(Math.abs(solution.rise))}. Distance to main system ${distance(path)}.`);
  }
}
