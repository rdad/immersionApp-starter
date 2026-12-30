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
// `split` : morceaux dans une seconde colonne (écrans larges et bas).
function block(ctx, item, x, column, u, split, paint) {
  const { title, subtitle, text, tracks = [], rows = [], accent = INK } = item;
  const twoColumns = split && tracks.length > 0;
  const gutter = 40;
  const width = twoColumns ? (column - gutter) / 2 : column;
  let y = 0;
  ctx.textBaseline = 'alphabetic';

  const put = (value, left, size, weight, align = 'left', maxWidth = undefined) => {
    ctx.font = `${weight} ${size * u}px ${TEXT_FONT}, sans-serif`;
    ctx.fillStyle = INK;
    ctx.textAlign = align;
    ctx.fillText(value, left, y - 7 * u, maxWidth);
    return ctx.measureText(value).width;
  };

  const lines = (value, font, size, leading) => {
    ctx.font = `${font[0]} ${size * u}px ${font[1]}, sans-serif`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    wrap(ctx, value, width).forEach((line) => {
      y += leading * u;
      if (paint) ctx.fillText(line, x, y - leading * u * 0.18);
    });
  };

  const drawTracks = (left) => tracks.forEach((track, i) => {
    y += 30 * u;
    if (!paint) return;
    const indent = left + 22 * u;
    const time = track.duration ? put(track.duration, left + width, 16, 400, 'right') : 0;
    put(String(i + 1), left, 16, 400);
    const name = put(track.title, indent, 16, 500);
    const room = left + width - time - (indent + name) - 20 * u;
    if (track.artist && room > 0) put(track.artist, indent + name + 10 * u, 14, 400, 'left', room);
  });

  lines(title.toUpperCase(), [400, TITLE_FONT], 58, 54);
  if (subtitle) {
    y += 6 * u;
    lines(subtitle, [500, TEXT_FONT], 19, 26);
  }
  y += 24 * u;
  if (paint) wave(ctx, x, y, width, u, accent);
  y += 14 * u;
  if (text) {
    y += 6 * u;
    lines(text, [400, TEXT_FONT], 16, 24);
    y += 4 * u;
  }
  if (tracks.length && !twoColumns) {
    drawTracks(x);
    y += 14 * u;
  }
  rows.forEach(([label, value]) => {
    y += 30 * u;
    if (!paint) return;
    put(label, x, 16, 400);
    put(value, x + width, 16, 500, 'right');
  });
  const left = y;
  if (twoColumns) {
    y = 8 * u;
    drawTracks(x + width + gutter);
  }
  return Math.max(left, y) + 6 * u;
}

/** Hauteur des infos à taille normale. */
export function measureInfo(canvas, item, column, split) {
  return block(canvas.getContext('2d'), item, 0, column, 1, split, false);
}

/** Dessine les infos d'une pochette, réduites si besoin pour tenir en hauteur. */
export default function drawInfo(canvas, item, { width, height, column, split, ratio }) {
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const x = (width - column) / 2;
  let u = 1;
  while (u > 0.4 && block(ctx, item, x, column, u, split, false) > height) u -= 0.02;
  block(ctx, item, x, column, u, split, true);
}
