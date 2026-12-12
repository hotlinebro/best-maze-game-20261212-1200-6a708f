// Rendering: stone corridors lit by the lantern, an exit you can always
// find, and a parchment minimap that fills only where you have explored.
// Everything is drawn with canvas paths — no images, no network.
import { cellIndex } from './maze-generator.js';

export const VIEW = { width: 880, height: 620 };

export function layoutFor(maze) {
  const cell = Math.min(VIEW.width / maze.cols, VIEW.height / maze.rows);
  return {
    cell,
    ox: (VIEW.width - cell * maze.cols) / 2,
    oy: (VIEW.height - cell * maze.rows) / 2,
  };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function drawFloor(ctx, run, lay) {
  const { maze } = run;
  for (const cell of maze.cells) {
    const x = lay.ox + cell.x * lay.cell, y = lay.oy + cell.y * lay.cell;
    const seen = run.explored.has(cellIndex(maze, cell.x, cell.y));
    const tone = hash2(cell.x, cell.y);
    const base = (cell.x + cell.y) % 2 === 0 ? [58, 52, 110] : [50, 45, 98];
    const lift = seen ? 26 : 0;
    ctx.fillStyle = `rgb(${base[0] + lift + tone * 14},${base[1] + lift + tone * 12},${base[2] + lift + tone * 18})`;
    ctx.fillRect(x, y, lay.cell + 1, lay.cell + 1);
    if (tone > 0.72) { // worn stone flecks
      ctx.fillStyle = 'rgba(255,240,200,0.10)';
      ctx.beginPath();
      ctx.arc(x + lay.cell * (0.25 + tone * 0.5), y + lay.cell * 0.6, lay.cell * 0.07, 0, 7);
      ctx.fill();
    }
  }
}

function wallSegment(ctx, x1, y1, x2, y2, cell) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#241f52';
  ctx.lineWidth = Math.max(5, cell * 0.30);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = '#8d7fe8';
  ctx.lineWidth = Math.max(3, cell * 0.19);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(226,218,255,0.85)';
  ctx.lineWidth = Math.max(1.2, cell * 0.055);
  ctx.beginPath(); ctx.moveTo(x1, y1 - cell * 0.045); ctx.lineTo(x2, y2 - cell * 0.045); ctx.stroke();
}

function drawWalls(ctx, run, lay) {
  const { maze } = run;
  for (const cell of maze.cells) {
    const x = lay.ox + cell.x * lay.cell, y = lay.oy + cell.y * lay.cell, c = lay.cell;
    if (cell.walls.n) wallSegment(ctx, x, y, x + c, y, c);
    if (cell.walls.w) wallSegment(ctx, x, y, x, y + c, c);
    if (cell.x === maze.cols - 1 && cell.walls.e) wallSegment(ctx, x + c, y, x + c, y + c, c);
    if (cell.y === maze.rows - 1 && cell.walls.s) wallSegment(ctx, x, y + c, x + c, y + c, c);
  }
}

function drawExitGate(ctx, run, lay, now) {
  const { exit } = run.maze;
  const cx = lay.ox + (exit.x + 0.5) * lay.cell;
  const cy = lay.oy + (exit.y + 0.5) * lay.cell;
  const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, lay.cell * 2.1 * pulse);
  glow.addColorStop(0, 'rgba(80,255,150,0.55)');
  glow.addColorStop(1, 'rgba(80,255,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - lay.cell * 2.2, cy - lay.cell * 2.2, lay.cell * 4.4, lay.cell * 4.4);
  // Stone arch with a green door of light.
  const w = lay.cell * 0.72, h = lay.cell * 0.92;
  ctx.fillStyle = '#1d7a44';
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h / 6);
  ctx.quadraticCurveTo(cx, cy - h * 0.72, cx + w / 2, cy - h / 6);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = run.hasKey ? '#5cff96' : '#2c9e5f';
  const iw = w * 0.68, ih = h * 0.82;
  ctx.beginPath();
  ctx.moveTo(cx - iw / 2, cy + h / 2);
  ctx.lineTo(cx - iw / 2, cy - ih / 6);
  ctx.quadraticCurveTo(cx, cy - ih * 0.66, cx + iw / 2, cy - ih / 6);
  ctx.lineTo(cx + iw / 2, cy + h / 2);
  ctx.closePath(); ctx.fill();
  if (!run.hasKey) { // padlock until the brass key is found
    ctx.fillStyle = '#ffc93c';
    ctx.fillRect(cx - lay.cell * 0.11, cy - lay.cell * 0.02, lay.cell * 0.22, lay.cell * 0.2);
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = Math.max(2, lay.cell * 0.05);
    ctx.beginPath(); ctx.arc(cx, cy - lay.cell * 0.02, lay.cell * 0.1, Math.PI, 0); ctx.stroke();
  }
  ctx.fillStyle = '#c9ffe0';
  ctx.font = `bold ${Math.max(11, lay.cell * 0.34)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', cx, cy - lay.cell * 0.62);
}

function drawPickups(ctx, run, lay, now) {
  const { maze } = run;
  const bob = Math.sin(now * 4) * lay.cell * 0.05;
  for (const i of run.gemsLeft) {
    const cell = maze.cells[i];
    const cx = lay.ox + (cell.x + 0.5) * lay.cell, cy = lay.oy + (cell.y + 0.5) * lay.cell + bob;
    const r = lay.cell * 0.24;
    ctx.fillStyle = '#4dd8ff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.72, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.72, cy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(cx - r * 0.25, cy - r * 0.3, r * 0.22, 0, 7); ctx.fill();
  }
  if (maze.key && !run.hasKey) {
    const cx = lay.ox + (maze.key.x + 0.5) * lay.cell, cy = lay.oy + (maze.key.y + 0.5) * lay.cell + bob;
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = Math.max(3, lay.cell * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx - lay.cell * 0.14, cy, lay.cell * 0.16, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx + lay.cell * 0.34, cy);
    ctx.moveTo(cx + lay.cell * 0.24, cy); ctx.lineTo(cx + lay.cell * 0.24, cy + lay.cell * 0.16);
    ctx.moveTo(cx + lay.cell * 0.34, cy); ctx.lineTo(cx + lay.cell * 0.34, cy + lay.cell * 0.2);
    ctx.stroke();
  }
  for (const i of run.trapsArmed) {
    const cell = maze.cells[i];
    const x = lay.ox + cell.x * lay.cell, y = lay.oy + cell.y * lay.cell, c = lay.cell;
    ctx.fillStyle = 'rgba(120,20,28,0.55)';
    ctx.fillRect(x + c * 0.12, y + c * 0.12, c * 0.76, c * 0.76);
    ctx.fillStyle = '#e5484d';
    for (let s = 0; s < 3; s++) {
      const sx = x + c * (0.28 + s * 0.22);
      ctx.beginPath();
      ctx.moveTo(sx - c * 0.09, y + c * 0.78);
      ctx.lineTo(sx, y + c * 0.3);
      ctx.lineTo(sx + c * 0.09, y + c * 0.78);
      ctx.closePath(); ctx.fill();
    }
  }
  maze.portals.forEach((p, idx) => {
    const cx = lay.ox + (p.x + 0.5) * lay.cell, cy = lay.oy + (p.y + 0.5) * lay.cell;
    for (let ring = 3; ring >= 1; ring--) {
      ctx.strokeStyle = ring % 2 ? '#ff9df3' : '#8b3dff';
      ctx.lineWidth = Math.max(2, lay.cell * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, lay.cell * 0.13 * ring, now * (idx ? -2.4 : 2.4) + ring, now * (idx ? -2.4 : 2.4) + ring + 4.4);
      ctx.stroke();
    }
  });
  ctx.strokeStyle = 'rgba(255,250,230,0.9)';
  ctx.lineWidth = Math.max(2, lay.cell * 0.06); ctx.lineCap = 'round';
  for (const i of run.chalk) {
    const cell = maze.cells[i];
    const cx = lay.ox + (cell.x + 0.5) * lay.cell, cy = lay.oy + (cell.y + 0.5) * lay.cell, r = lay.cell * 0.2;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
}

function drawPlayer(ctx, run, lay, now) {
  const p = run.player;
  const cx = lay.ox + (p.px + 0.5) * lay.cell;
  const cy = lay.oy + (p.py + 0.5) * lay.cell;
  const flicker = 0.92 + 0.08 * Math.sin(now * 11) * Math.sin(now * 5.3);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, lay.cell * run.spec.lantern * flicker);
  glow.addColorStop(0, 'rgba(255,196,86,0.34)');
  glow.addColorStop(0.55, 'rgba(255,170,60,0.13)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Hooded lantern-bearer.
  const r = lay.cell * 0.34;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.95, r * 0.85, r * 0.3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#b8432f';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 0.7, cx, cy - r * 1.05);
  ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.7, cx + r, cy + r);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(cx, cy - r * 0.42, r * 0.52, 0, 7); ctx.fill();
  ctx.fillStyle = '#7c2d1e';
  ctx.beginPath(); ctx.arc(cx, cy - r * 0.62, r * 0.56, Math.PI, 0); ctx.fill();
  const look = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[p.facing];
  ctx.fillStyle = '#2b1a12';
  ctx.beginPath(); ctx.arc(cx + look[0] * r * 0.2 - r * 0.18, cy - r * 0.42 + look[1] * r * 0.14, r * 0.09, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + look[0] * r * 0.2 + r * 0.18, cy - r * 0.42 + look[1] * r * 0.14, r * 0.09, 0, 7); ctx.fill();
  // Lantern in hand, swinging slightly.
  const lx = cx + r * 1.05, ly = cy + r * 0.25 + Math.sin(now * 6) * r * 0.08;
  ctx.strokeStyle = '#3a2a05'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + r * 0.6, cy + r * 0.2); ctx.lineTo(lx, ly - r * 0.35); ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(lx - r * 0.22, ly - r * 0.35, r * 0.44, r * 0.58);
  ctx.strokeStyle = '#6b4a12'; ctx.lineWidth = 2;
  ctx.strokeRect(lx - r * 0.22, ly - r * 0.35, r * 0.44, r * 0.58);
}

function drawDarkness(ctx, run, lay) {
  const p = run.player;
  const cx = lay.ox + (p.px + 0.5) * lay.cell;
  const cy = lay.oy + (p.py + 0.5) * lay.cell;
  const inner = lay.cell * run.spec.lantern * 0.72;
  const outer = lay.cell * (run.spec.lantern + 2.6);
  const shade = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  shade.addColorStop(0, 'rgba(6,5,22,0)');
  shade.addColorStop(1, 'rgba(6,5,22,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawCompass(ctx, run, lay) {
  if (run.time >= run.compassUntil) return;
  const p = run.player, e = run.maze.exit;
  const cx = lay.ox + (p.px + 0.5) * lay.cell, cy = lay.oy + (p.py + 0.5) * lay.cell;
  const angle = Math.atan2(e.y - p.y, e.x - p.x);
  const fade = Math.min(1, (run.compassUntil - run.time) / 0.5);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#8ef0b3';
  ctx.beginPath();
  ctx.moveTo(lay.cell * 1.5, 0); ctx.lineTo(lay.cell * 0.85, -lay.cell * 0.26); ctx.lineTo(lay.cell * 0.85, lay.cell * 0.26);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawMaze(ctx, run, now, particles) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#17143c'); bg.addColorStop(1, '#0d0b26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const lay = layoutFor(run.maze);
  drawFloor(ctx, run, lay);
  drawPickups(ctx, run, lay, now);
  drawExitGate(ctx, run, lay, now);
  drawWalls(ctx, run, lay);
  drawPlayer(ctx, run, lay, now);
  drawDarkness(ctx, run, lay);
  // Exit beacon pierces the dark: always findable, never given away.
  const ex = lay.ox + (run.maze.exit.x + 0.5) * lay.cell;
  const ey = lay.oy + (run.maze.exit.y + 0.5) * lay.cell;
  const beam = ctx.createRadialGradient(ex, ey, 1, ex, ey, lay.cell * 1.15);
  beam.addColorStop(0, 'rgba(120,255,170,0.5)');
  beam.addColorStop(1, 'rgba(120,255,170,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(ex - lay.cell * 1.2, ey - lay.cell * 1.2, lay.cell * 2.4, lay.cell * 2.4);
  drawCompass(ctx, run, lay);
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(lay.ox + (pt.x + 0.5) * lay.cell, lay.oy + (pt.y + 0.5) * lay.cell, pt.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return lay;
}

// Parchment minimap: blank where unexplored, inked corridors where explored.
export function drawMinimap(ctx, run, size = 300) {
  const { maze } = run;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#141130';
  ctx.fillRect(0, 0, size, size);
  const cell = Math.min(size / maze.cols, size / maze.rows);
  const ox = (size - cell * maze.cols) / 2, oy = (size - cell * maze.rows) / 2;
  for (const c of maze.cells) {
    if (!run.explored.has(cellIndex(maze, c.x, c.y))) continue;
    ctx.fillStyle = (c.x + c.y) % 2 ? '#e8d9ae' : '#dfcb96';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.5, cell + 0.5);
  }
  ctx.strokeStyle = '#4a3418';
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!run.explored.has(cellIndex(maze, c.x, c.y))) continue;
    const x = ox + c.x * cell, y = oy + c.y * cell;
    if (c.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.x === maze.cols - 1 && c.walls.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (c.y === maze.rows - 1 && c.walls.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  const dot = (x, y, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, 7); ctx.fill();
  };
  for (const i of run.gemsLeft) {
    const c = maze.cells[i];
    if (run.explored.has(i)) dot(c.x, c.y, '#1d9ec4', Math.max(2, cell * 0.2));
  }
  if (maze.key && !run.hasKey && run.explored.has(cellIndex(maze, maze.key.x, maze.key.y))) {
    dot(maze.key.x, maze.key.y, '#e8a00c', Math.max(2.6, cell * 0.26));
  }
  if (run.explored.has(cellIndex(maze, maze.exit.x, maze.exit.y))) {
    dot(maze.exit.x, maze.exit.y, '#1fae52', Math.max(3.2, cell * 0.34));
  }
  dot(run.player.x, run.player.y, '#d63a2a', Math.max(3, cell * 0.3));
  ctx.strokeStyle = '#fff6dd'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ox + (run.player.x + 0.5) * cell, oy + (run.player.y + 0.5) * cell, Math.max(3, cell * 0.3), 0, 7); ctx.stroke();
}
