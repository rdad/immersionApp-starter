// Visuels de démonstration dessinés en canvas (aucune image externe).
const W = 768;
const H = 1032;
const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

function poster(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  draw(canvas.getContext('2d'));
  return canvas;
}

function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function radial(ctx, x, y, r, stops, fx = x, fy = y) {
  const g = ctx.createRadialGradient(fx, fy, 0, x, y, r);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function fill(ctx, style) {
  ctx.fillStyle = style;
  ctx.fillRect(0, 0, W, H);
}

function panel(ctx, color) {
  fill(ctx, '#e1e4e1');
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(52, 168, W - 104, 696, 100);
  ctx.fill();
}

function text(ctx, value, x, y, size, color, weight = 400) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillText(value, x, y);
}

const eclipse = (ctx) => {
  fill(ctx, linear(ctx, 0, 0, W, H, [[0, '#0a5cff'], [0.55, '#0078ff'], [1, '#0036c8']]));
  // Rideau de lumière derrière la planète
  for (let i = 0; i < 46; i++) {
    const x = 430 + i * 8;
    ctx.fillStyle = `rgba(0, 4, 60, ${0.25 + 0.6 * Math.abs(Math.sin(i * 12.99))})`;
    ctx.fillRect(x, 0, 3 + 5 * Math.abs(Math.sin(i * 4.1)), H);
  }
  disc(ctx, 400, 500, 268, radial(ctx, 400, 500, 268, [[0, '#01010f'], [0.8, '#02032a'], [1, '#0a1c8c']], 480, 560));
};

const number = (ctx) => {
  panel(ctx, '#f0efe6');
  text(ctx, '07', 78, 590, 400, '#0d0d0f');
  disc(ctx, 612, 290, 46, '#1f45ff');
  disc(ctx, 612, 408, 46, '#1f45ff');
  ctx.fillStyle = '#0d0d0f';
  ctx.fillRect(100, 748, W - 200, 3);
  text(ctx, 'LIQUID GLASS', 100, 786, 17, '#0d0d0f');
  text(ctx, 'EDITION 07', 100, 810, 17, '#0d0d0f');
};

const ember = (ctx) => {
  fill(ctx, linear(ctx, 0, 0, 0, H, [[0, '#c9672f'], [0.5, '#9a3d1f'], [1, '#5a1414']]));
  disc(ctx, 384, 480, 262, radial(ctx, 384, 480, 262, [[0, '#050406'], [0.86, '#0b0708'], [1, '#3a1710']], 340, 520));
  // Reflet incandescent
  ctx.save();
  ctx.beginPath();
  ctx.arc(384, 480, 262, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = linear(ctx, 400, 390, 660, 500, [[0, '#7a2b08'], [0.45, '#ffb15a'], [0.7, '#fff0cf'], [1, '#e8701c']]);
  ctx.beginPath();
  ctx.roundRect(430, 400, 300, 84, 42);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = linear(ctx, 0, 760, 0, H, [[0, '#1a0a0a'], [1, '#050304']]);
  ctx.beginPath();
  ctx.moveTo(0, 900);
  ctx.bezierCurveTo(200, 740, 460, 780, W, 940);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
};

const type = (ctx) => {
  panel(ctx, '#0f0e11');
  text(ctx, 'Or', 84, 478, 330, '#f3f1ea');
  text(ctx, '12', 300, 780, 330, '#f3f1ea');
  text(ctx, 'STUDIO', 104, 700, 17, '#8f8d88');
};

const dune = (ctx) => {
  fill(ctx, linear(ctx, 0, 0, W, H * 0.7, [[0, '#cfcdc9'], [1, '#8d8b88']]));
  disc(ctx, 470, 400, 210, radial(ctx, 470, 400, 210, [[0, '#fbfaf7'], [0.45, '#a5a29e'], [1, '#141315']], 390, 320));
  const ridges = [[560, '#5d5b5a', '#2a292a'], [690, '#a3a09c', '#1b1a1c'], [820, '#3a393a', '#060607']];
  ridges.forEach(([y, light, dark], i) => {
    ctx.fillStyle = linear(ctx, 0, y - 60, W, y + 220, [[0, light], [1, dark]]);
    ctx.beginPath();
    ctx.moveTo(0, y + (i % 2 ? 90 : -10));
    ctx.bezierCurveTo(230, y - 110, 420, y + 150, W, y + (i % 2 ? -50 : 60));
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
  });
};

const signal = (ctx) => {
  fill(ctx, '#ff451c');
  disc(ctx, 580, 280, 98, '#f1ece0');
  ctx.fillStyle = '#121112';
  ctx.beginPath();
  ctx.arc(580, 280, 98, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#121112';
  ctx.lineWidth = 40;
  [90, 170, 250].forEach((r) => {
    ctx.beginPath();
    ctx.arc(350, 760, r, Math.PI, Math.PI * 2);
    ctx.stroke();
  });
  ctx.fillRect(80, 780, 540, 40);
};

export default function createPosters() {
  return [eclipse, number, ember, type, dune, signal].map(poster);
}
