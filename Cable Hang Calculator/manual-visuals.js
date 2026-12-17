import { DEFAULT_SAG, solveCableHang, solveCableSag } from './cable-math.js';
import { METERS_PER_FOOT, METERS_PER_INCH } from './measurement-units.js';

const defaultDrop = 20;
const typicalPull = 10;
const hang = (drop, pull, angle = DEFAULT_SAG.angle) => {
  const geometry = solveCableHang({
    anchorHeight: drop * METERS_PER_FOOT, capsuleHeight: 0,
    horizontal: pull * METERS_PER_FOOT, micOffset: 0,
  });
  return solveCableSag(geometry, { ...DEFAULT_SAG, angle });
};

function drawFigure(canvas, draw) {
  const theme = matchMedia('(prefers-color-scheme: dark)');
  function render() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const pixelRatio = devicePixelRatio || 1;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const styles = getComputedStyle(canvas);
    const color = (name) => styles.getPropertyValue(`--${name}`).trim();
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    draw(ctx, width, height, color);
  }
  new ResizeObserver(render).observe(canvas);
  theme.addEventListener('change', render);
  render();
}

function line(ctx, points, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
}

function text(ctx, value, x, y, color, align = 'left') {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(value, x, y);
}

function point(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
  ctx.fill();
}

function sagDiagram(ctx, width, height, color) {
  const anchor = [22, 37];
  const mic = [Math.round(width * .61), height - 55];
  const tie = [width - 17, Math.round(height * .43)];
  const blue = color('blue');
  const orange = color('orange');
  const ink = color('ink');
  line(ctx, [anchor, mic], color('guide'), 1.5, [5, 4]);
  line(ctx, [mic, tie], orange, 2, [6, 4]);
  line(ctx, [mic, [width - 17, mic[1]]], color('guide'), 1, [2, 3]);

  ctx.beginPath();
  ctx.moveTo(...anchor);
  ctx.bezierCurveTo(anchor[0] + (mic[0] - anchor[0]) * .27, mic[1] - 10, mic[0] - 26, mic[1] + 28, ...mic);
  ctx.strokeStyle = blue;
  ctx.lineWidth = 3;
  ctx.setLineDash([]);
  ctx.stroke();

  const radius = 27;
  const angle = Math.atan2(tie[1] - mic[1], tie[0] - mic[0]);
  ctx.beginPath();
  ctx.arc(...mic, radius, angle, 0);
  ctx.strokeStyle = orange;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  point(ctx, ...anchor, blue);
  point(ctx, ...mic, blue);
  point(ctx, ...tie, orange);
  text(ctx, 'Hanging point', anchor[0], 22, ink);
  text(ctx, 'XLR connector', mic[0], height - 16, ink, 'center');
  text(ctx, 'Tie-off', tie[0], tie[1] - 14, ink, 'right');
  text(ctx, 'Pull angle', width - 13, mic[1] + 19, orange, 'right');
}

function connectorDiagram(ctx, width, height, color) {
  const x = 49;
  const plug = 76;
  const capsule = height - 34;
  const blue = color('blue');
  const amber = color('orange');
  const ink = color('ink');

  line(ctx, [[x, 16], [x, plug]], blue, 3);
  ctx.fillStyle = color('body');
  ctx.fillRect(x - 8, plug, 16, capsule - plug);
  line(ctx, [[x, plug], [x + 17, plug]], blue);
  point(ctx, x, plug, blue);
  point(ctx, x, capsule, amber);
  text(ctx, 'Hanging cable', x + 17, 28, blue);
  text(ctx, 'XLR connector', x + 23, plug + 4, ink);
  text(ctx, 'Capsule', x + 17, capsule + 4, ink);
}

function mountDiagram(ctx, width, height, color) {
  const blue = color('blue');
  const ink = color('ink');
  const plug = height - 34;
  const mount = [66, 63, 72, 43];
  const x = 49;
  ctx.fillStyle = color('body');
  ctx.fillRect(...mount);
  ctx.strokeStyle = color('guide');
  ctx.strokeRect(...mount);
  line(ctx, [[x, 16], [x, mount[1] - 12]], blue, 3);
  line(ctx, [[x, mount[1] - 12], [x, mount[1] + 59], [166, mount[1] + 59], [166, plug]], color('orange'), 3);
  point(ctx, 166, plug, blue);
  text(ctx, 'Hanging cable', x + 17, 28, blue);
  text(ctx, 'Mount', (mount[0] + mount[2] / 2), mount[1] + 27, ink, 'center');
  text(ctx, 'XLR connector', Math.min(180, width - 100), plug + 22, ink);
}

function modelGraph({ xMax, xTick, yMin, yMax, yTick, xLabel, yLabel, series }) {
  return (ctx, width, height, color) => {
    const plot = { left: 45, top: 37, right: width - 16, bottom: height - 58 };
    const xPosition = (value) => plot.left + value / xMax * (plot.right - plot.left);
    const yPosition = (value) => plot.bottom - (value - yMin) / (yMax - yMin) * (plot.bottom - plot.top);
    const ink = color('ink');
    text(ctx, yLabel, plot.left, 18, ink);
    for (let value = yMin; value <= yMax; value += yTick) {
      const y = yPosition(value);
      line(ctx, [[plot.left, y], [plot.right, y]], value === 0 ? color('guide') : color('grid'), value === 0 ? 1.5 : 1);
      text(ctx, value.toString(), plot.left - 8, y + 5, ink, 'right');
    }
    for (let value = 0; value <= xMax; value += xTick) {
      const x = xPosition(value);
      text(ctx, value.toString(), x, plot.bottom + 22, ink, 'center');
    }
    text(ctx, xLabel, (plot.left + plot.right) / 2, height - 10, ink, 'center');
    series.forEach(({ valueAt, stroke, dash, mark }) => {
      const points = Array.from({ length: 51 }, (_, index) => {
        const x = index * xMax / 50;
        return [xPosition(x), yPosition(valueAt(x))];
      });
      line(ctx, points, color(stroke), 2.5, dash);
      if (mark !== undefined) point(ctx, xPosition(mark), yPosition(valueAt(mark)), color(stroke));
    });
  };
}

const sagAt = (pull, angle) => hang(defaultDrop, pull, angle).extra / METERS_PER_INCH;

drawFigure(document.getElementById('sag-diagram'), sagDiagram);
drawFigure(document.getElementById('connector-diagram'), connectorDiagram);
drawFigure(document.getElementById('mount-diagram'), mountDiagram);
drawFigure(document.getElementById('sag-graph'), modelGraph({
  xMax: 25, xTick: 5, yMin: 0, yMax: 50, yTick: 10,
  xLabel: 'Horizontal pull (ft)', yLabel: 'Extra cable for sag (in)',
  series: [
    { valueAt: (pull) => sagAt(pull, 15), stroke: 'green', dash: [6, 4] },
    { valueAt: (pull) => sagAt(pull, 30), stroke: 'blue', mark: typicalPull },
    { valueAt: (pull) => sagAt(pull, 45), stroke: 'orange', dash: [2, 4] },
  ],
}));
drawFigure(document.getElementById('mount-graph'), modelGraph({
  xMax: 12, xTick: 3, yMin: 0, yMax: 12, yTick: 3,
  xLabel: 'Measurement entered (in)', yLabel: 'Change in cable length (in)',
  series: [
    { valueAt: (extra) => extra, stroke: 'orange', dash: [6, 4], mark: 6 },
  ],
}));

document.getElementById('usual-sag').textContent = sagAt(typicalPull, 30).toFixed(1);
