export const TITLE_FONT = '"Bebas Neue"';
export const TEXT_FONT = '"Outfit"';

const INK = '#2b3a67';

function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  text.split(' ').forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  return line ? [...lines, line] : lines;
}

// Trait ondulé des pochettes : épais à gauche, il s'affine vers la droite.
function wave(ctx, x, y, width, u, color) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const step = 2;
  for (let i = 0; i < width; i += step) {
    ctx.lineWidth = u * (4.2 - 3 * (i / width));
    ctx.beginPath();
    ctx.moveTo(x + i, y + Math.sin(i / (5.5 * u)) * 4.5 * u);
    ctx.lineTo(x + i + step, y + Math.sin((i + step) / (5.5 * u)) * 4.5 * u);
    ctx.stroke();
  }
}

// Mesure (paint = false) ou dessine le bloc à l'échelle `u`, renvoie sa hauteur.
function block(ctx, item, x, width, u, paint) {
  const { title, subtitle, text, rows = [], accent = INK } = item;
  let y = 0;
  ctx.textBaseline = 'alphabetic';

  const lines = (value, font, size, leading, color) => {
    ctx.font = `${font[0]} ${size * u}px ${font[1]}, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    wrap(ctx, value, width).forEach((line) => {
      y += leading * u;
      if (paint) ctx.fillText(line, x, y - leading * u * 0.18);
    });
  };

  lines(title.toUpperCase(), [400, TITLE_FONT], 58, 54, INK);
  if (subtitle) {
    y += 6 * u;
    lines(subtitle, [500, TEXT_FONT], 19, 26, INK);
  }
  y += 24 * u;
  if (paint) wave(ctx, x, y, width, u, accent);
  y += 14 * u;
  if (text) {
    y += 6 * u;
    lines(text, [400, TEXT_FONT], 16, 24, INK);
    y += 4 * u;
  }
  rows.forEach(([label, value]) => {
    y += 30 * u;
    if (!paint) return;
    ctx.fillStyle = INK;
    ctx.font = `400 ${16 * u}px ${TEXT_FONT}, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 7 * u);
    ctx.font = `500 ${16 * u}px ${TEXT_FONT}, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + width, y - 7 * u);
  });
  return y + 6 * u;
}

/** Dessine les infos d'une pochette, réduites si besoin pour tenir en hauteur. */
export default function drawInfo(canvas, item, { width, height, column, ratio }) {
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const x = (width - column) / 2;
  let u = 1;
  while (u > 0.4 && block(ctx, item, x, column, u, false) > height) u -= 0.04;
  block(ctx, item, x, column, u, true);
}
