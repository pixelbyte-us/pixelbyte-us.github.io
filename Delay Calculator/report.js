// Standard PDF fonts keep Latin text searchable. Pages that need other scripts
// use the browser's fonts and are rasterized one at a time.
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const SCALE = 3;

function wrapText(context, text, width) {
  const words = text.trim().split(/\s+/u).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const combined = line ? `${line} ${word}` : word;
    if (context.measureText(combined).width <= width) {
      line = combined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (line && context.measureText(line + character).width > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function renderPages(report, date) {
  const pages = [];
  const context = document.createElement('canvas').getContext('2d');
  let page, y, fontSize, fontWeight;
  const font = (size, weight = 400) => {
    fontSize = size;
    fontWeight = weight;
    context.font = `${weight} ${size}px Arial, sans-serif`;
  };
  const text = (value, x, baseline, color = '#202a34') => {
    if (context.textAlign === 'right') x -= context.measureText(value).width;
    page.push({ value, x, baseline, color, fontSize, fontWeight });
  };
  const fill = (color, x, top, width, height) => {
    page.push({ color, x, top, width, height });
  };

  function paragraph(value, x, width, leading, color) {
    for (const line of wrapText(context, value, width)) {
      text(line, x, y, color);
      y += leading;
    }
  }

  function startPage() {
    const first = pages.length === 0;
    page = [];
    pages.push(page);
    fill('#ffffff', 0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    fill('#213441', 0, 0, PAGE_WIDTH, 9);
    font(10, 700);
    text('ACOUSTIC DELAY REPORT', MARGIN, 47, '#355b73');
    font(10);
    context.textAlign = 'right';
    text(date, PAGE_WIDTH - MARGIN, 47, '#4b5d6a');
    context.textAlign = 'left';
    if (!first) {
      font(15, 700);
      y = 73;
      paragraph(report.name, MARGIN, CONTENT_WIDTH, 18);
      return;
    }
    font(26, 700);
    y = 82;
    paragraph(report.name, MARGIN, CONTENT_WIDTH, 30);
    font(10);
    if (report.venue.trim()) paragraph(report.venue, MARGIN, CONTENT_WIDTH, 14, '#4b5d6a');
    y += 6;
    const referenceLines = wrapText(context, report.reference, 257);
    const referenceHeight = Math.max(55, 30 + 12 * referenceLines.length);
    fill('#edf3f6', MARGIN, y - 10, CONTENT_WIDTH, referenceHeight);
    font(10, 700);
    text('Reference Main System', MARGIN + 12, y + 5);
    text('Air Temperature / Speed of Sound', MARGIN + 286, y + 5);
    font(10);
    referenceLines.forEach((line, index) => text(line, MARGIN + 12, y + 21 + 12 * index));
    text(`${report.temperature}  /  ${report.speed}`, MARGIN + 286, y + 21);
    font(8);
    text(report.airSource, MARGIN + 286, y + 34, '#4b5d6a');
    y += referenceHeight + 10;
  }

  function tableHeading() {
    fill('#253744', MARGIN, y, CONTENT_WIDTH, 26);
    font(9, 700);
    text('POINT / MEASUREMENT', MARGIN + 12, y + 17, '#ffffff');
    context.textAlign = 'right';
    text('TIME (ms)', PAGE_WIDTH - MARGIN - 12, y + 17, '#ffffff');
    context.textAlign = 'left';
    y += 26;
  }

  startPage();
  if (report.notes.trim()) {
    font(10, 700);
    text('Session notes', MARGIN, y);
    y += 15;
    font(10);
    paragraph(report.notes, MARGIN, CONTENT_WIDTH, 14, '#40515e');
    y += 5;
  }

  tableHeading();
  for (const [index, point] of report.points.entries()) {
    const columnWidth = CONTENT_WIDTH - 140;
    font(12, 700);
    const nameLines = wrapText(context, point.name, columnWidth);
    font(10);
    const details = [
      ...wrapText(context, [`${point.type} / ${point.method}`, ...point.inputs].join('  ·  '), columnWidth),
      ...wrapText(context, point.interpretation, columnWidth),
      ...wrapText(context, point.notes ? `Note: ${point.notes}` : '', columnWidth),
    ];
    const height = 13 + nameLines.length * 14 + details.length * 11;
    if (y + height > 707) {
      startPage();
      tableHeading();
    }
    fill(index % 2 === 0 ? '#f2f5f7' : '#ffffff', MARGIN, y, CONTENT_WIDTH, height);
    fill('#dbe3e8', MARGIN, y + height - 1, CONTENT_WIDTH, 1);
    font(12, 700);
    nameLines.forEach((line, lineIndex) => text(line, MARGIN + 12, y + 15 + 14 * lineIndex));
    context.textAlign = 'right';
    text(point.result, PAGE_WIDTH - MARGIN - 12, y + 15, '#234d66');
    context.textAlign = 'left';
    font(10);
    details.forEach((line, lineIndex) => text(line, MARGIN + 12, y + 15 + 14 * nameLines.length + lineIndex * 11, '#40515e'));
    y += height;
  }

  return pages.map((operations, index) => {
    page = operations;
    fill('#dbe3e8', MARGIN, 724, CONTENT_WIDTH, 1);
    font(8);
    text('Geometric measurements give travel time. Signed delays compare paths from one source.', MARGIN, 740, '#4b5d6a');
    text('Recording Delay Calculator', MARGIN, 757, '#4b5d6a');
    context.textAlign = 'right';
    text(`Page ${index + 1} of ${pages.length}`, PAGE_WIDTH - MARGIN, 757, '#4b5d6a');
    return operations;
  });
}

// Windows-1252 covers the built-in PDF fonts, including accented Latin names.
const extended = '€𐀀‚ƒ„…†‡ˆ‰Š‹Œ𐀀Ž𐀀𐀀‘’“”•–—˜™š›œ𐀀žŸ';
const windows1252 = new Map([...extended].map((character, index) => [character, index + 128]));
windows1252.delete('𐀀');
windows1252.set('−', 45);

function pdfText(value) {
  let hex = '';
  for (const character of value) {
    const code = character.codePointAt(0);
    const byte = (code >= 32 && code <= 126) || (code >= 160 && code <= 255)
      ? code : windows1252.get(character);
    if (byte === undefined) return null;
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

function pdfColor(hex) {
  return [1, 3, 5].map((index) => (parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(3)).join(' ');
}

function vectorPage(operations) {
  const parts = [];
  for (const op of operations) {
    const color = pdfColor(op.color);
    if (op.value === undefined) {
      parts.push(`${color} rg ${op.x} ${PAGE_HEIGHT - op.top - op.height} ${op.width} ${op.height} re f`);
      continue;
    }
    const hex = pdfText(op.value);
    if (hex === null) return null;
    parts.push(`BT ${color} rg /F${op.fontWeight === 700 ? 2 : 1} ${op.fontSize} Tf 1 0 0 1 ${op.x.toFixed(2)} ${PAGE_HEIGHT - op.baseline} Tm <${hex}> Tj ET`);
  }
  return parts.join('\n') + '\n';
}

function rasterPage(operations) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH * SCALE;
  canvas.height = PAGE_HEIGHT * SCALE;
  const context = canvas.getContext('2d');
  context.scale(SCALE, SCALE);
  for (const op of operations) {
    context.fillStyle = op.color;
    if (op.value === undefined) context.fillRect(op.x, op.top, op.width, op.height);
    else {
      context.font = `${op.fontWeight} ${op.fontSize}px Arial, sans-serif`;
      context.fillText(op.value, op.x, op.baseline);
    }
  }
  const data = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  canvas.width = canvas.height = 1;
  return Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));
}

function pdfParts(pages) {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let bytesWritten = 0;
  const append = (value) => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    bytesWritten += bytes.length;
  };
  const object = (id, ...contents) => {
    offsets[id] = bytesWritten;
    append(`${id} 0 obj\n`);
    contents.forEach(append);
    append('\nendobj\n');
  };

  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const children = pages.map((_, index) => `${5 + index * 3} 0 R`).join(' ');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${children}] >>`);
  object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  pages.forEach((operations, index) => {
    const id = 5 + index * 3;
    const vector = vectorPage(operations);
    const resources = vector === null ? `/XObject << /PageImage ${id + 1} 0 R >>` : '/Font << /F1 3 0 R /F2 4 0 R >>';
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}]
      /Resources << ${resources} >> /Contents ${id + 2} 0 R >>`);
    let drawing = vector;
    if (vector === null) {
      const jpeg = rasterPage(operations);
      object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${PAGE_WIDTH * SCALE} /Height ${PAGE_HEIGHT * SCALE}
        /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg, '\nendstream');
      drawing = `q\n${PAGE_WIDTH} 0 0 ${PAGE_HEIGHT} 0 0 cm\n/PageImage Do\nQ\n`;
    } else {
      object(id + 1, 'null');
    }
    object(id + 2, `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`);
  });
  const crossReference = bytesWritten;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => append(`${String(offset).padStart(10, '0')} 00000 n \n`));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`);
  return parts;
}

export function makeReport(report) {
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date());
  const safeName = report.name.replace(/[<>:"/\\|?*\u0000-\u001f]/gu, '-').trim() || 'Session';
  const pages = renderPages(report, date);
  return new File(pdfParts(pages), `${safeName} - Delay Report.pdf`, { type: 'application/pdf' });
}
