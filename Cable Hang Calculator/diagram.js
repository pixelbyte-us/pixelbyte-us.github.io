const WIDTH = 500;
const HEIGHT = 318;
const blue = '#b6ddf2';
const amber = '#e8bd87';
const muted = '#afb9c4';

export function drawHang(canvas, { anchorHeight, capsuleHeight, horizontal, micOffset, solution, cableLengthLabel }, distance) {
  const scale = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(WIDTH * scale);
  const pixelHeight = Math.round(HEIGHT * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(pixelWidth / WIDTH, 0, 0, pixelHeight / HEIGHT, 0, 0);
  context.clearRect(0, 0, WIDTH, HEIGHT);

  const anchorX = 250;
  const anchorY = 67;
  const floorY = 270;
  const pull = horizontal ?? 0;
  const amount = Math.abs(pull);
  const direction = pull < 0 ? -1 : 1;
  const micX = anchorX + direction * (amount === 0 ? 0 : Math.max(15, 150 * amount / (amount + 1)));
  // Keep the capsule on the same level as horizontal distance changes.
  const ratio = anchorHeight > 0 && capsuleHeight !== null ? capsuleHeight / anchorHeight : .5;
  const capsuleY = 112 + 114 * (1 - Math.min(1, ratio));
  const micBody = micOffset > 0 ? Math.min(30, 12 + micOffset * 48) : 0;
  const endY = capsuleY - micBody;

  function line(points, { color = muted, width = 1, dash = [] } = {}) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.setLineDash(dash);
    context.stroke();
  }

  function label(value, x, y, { color = muted, align = 'center', bold = false } = {}) {
    context.font = `${bold ? 650 : 500} 16px system-ui, sans-serif`;
    context.textAlign = align;
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function dot(x, y, color, radius = 4) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }

  line([[72, anchorY], [428, anchorY]], { color: '#505c67', width: 2 });
  line([[38, floorY], [462, floorY]], { color: '#505c67' });
  line([[38, capsuleY], [462, capsuleY]], { color: '#434c55', dash: [4, 5] });
  label('Hanging Point', anchorX, 28, { color: blue, bold: true });
  label(distance(anchorHeight), anchorX, 50);
  label('Floor', 44, floorY + 22, { align: 'left' });

  if (amount > 0) {
    context.beginPath();
    context.moveTo(anchorX, anchorY);
    context.lineTo(anchorX, endY);
    context.lineTo(micX, endY);
    context.closePath();
    context.fillStyle = '#8dc6e51c';
    context.fill();
    line([[anchorX, anchorY], [anchorX, endY], [micX, endY]], { dash: [5, 5] });
    line([[anchorX, endY - 10], [anchorX + direction * 10, endY - 10], [anchorX + direction * 10, endY]]);
    line([[anchorX, 244], [micX, 244]], { color: '#83919f' });
    for (const x of [anchorX, micX]) line([[x, 239], [x, 249]], { color: '#83919f' });
  }
  line([[anchorX, anchorY], [micX, endY]], { color: blue, width: 3, dash: solution ? [] : [5, 5] });
  dot(anchorX, anchorY, blue, 5);
  if (micBody) {
    line([[micX, endY], [micX, capsuleY]], { color: '#778795', width: 8 });
    line([[micX, endY - 5], [micX + 5, endY], [micX, endY + 5], [micX - 5, endY], [micX, endY - 5]], { color: blue, width: 2 });
  }
  dot(micX, capsuleY, '#17191c', 8);
  dot(micX, capsuleY, amber, 6);

  const capsuleAlign = direction < 0 ? 'right' : 'left';
  label('Capsule', micX + direction * 13, capsuleY - 7, { color: amber, align: capsuleAlign, bold: true });
  label(distance(capsuleHeight), micX + direction * 13, capsuleY + 14, { align: capsuleAlign });
  if (solution) {
    const dropAlign = direction < 0 ? 'left' : 'right';
    label(distance(solution.verticalDrop), anchorX - direction * 13, (anchorY + endY) / 2, { align: dropAlign });
  }
  const pullLabel = horizontal === null ? 'Horizontal Distance —'
    : amount ? `${distance(amount)} ${direction < 0 ? 'Backward' : 'Forward'}` : 'Directly Below';
  label(pullLabel, anchorX, 299, { color: blue });
  canvas.setAttribute('aria-label', `Side view. Hanging point ${distance(anchorHeight)}. Capsule ${distance(capsuleHeight)}. ${pullLabel}.${solution ? ` Cable length ${cableLengthLabel}.` : ''}`);
}
