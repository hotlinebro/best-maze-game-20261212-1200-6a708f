// Input: WASD/arrows to move, click a corridor to walk there, 1/2/3 for
// tools, space for the compass, R to restart the run, P to pause.
import { DIRS, solvePath } from './maze-generator.js';

const KEY_DIRS = {
  arrowup: 'n', w: 'n',
  arrowright: 'e', d: 'e',
  arrowdown: 's', s: 's',
  arrowleft: 'w', a: 'w',
};

export function attachInput({ canvas, getRun, layout, onStep, onTool, onRestart, onPause, onFirstGesture }) {
  const held = new Set();
  let clickPath = [];

  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    onFirstGesture();
    if (KEY_DIRS[key]) {
      held.add(KEY_DIRS[key]);
      clickPath = [];
      ev.preventDefault();
    } else if (key === '1' || key === ' ') { onTool('compass'); ev.preventDefault(); }
    else if (key === '2') onTool('chalk');
    else if (key === '3') onTool('hammer');
    else if (key === 'r') onRestart();
    else if (key === 'p') onPause();
  });
  window.addEventListener('keyup', (ev) => {
    const key = ev.key.toLowerCase();
    if (KEY_DIRS[key]) held.delete(KEY_DIRS[key]);
  });

  canvas.addEventListener('pointerdown', (ev) => {
    onFirstGesture();
    const run = getRun();
    if (!run) return;
    const rect = canvas.getBoundingClientRect();
    const lay = layout(run.maze);
    const cx = Math.floor(((ev.clientX - rect.left) * (canvas.width / rect.width) - lay.ox) / lay.cell);
    const cy = Math.floor(((ev.clientY - rect.top) * (canvas.height / rect.height) - lay.oy) / lay.cell);
    if (cx < 0 || cy < 0 || cx >= run.maze.cols || cy >= run.maze.rows) return;
    clickPath = solvePath(run.maze, run.player.x, run.player.y, cx, cy).slice(1);
  });

  // Called every frame; moves at most one cell per step interval.
  let stepTimer = 0;
  function poll(dt, now) {
    stepTimer -= dt;
    if (stepTimer > 0) return;
    const run = getRun();
    if (!run || run.finished) return;
    let dir = null;
    for (const wall of held) dir = DIRS.find((d) => d.wall === wall);
    if (!dir && clickPath.length) {
      const next = clickPath[0];
      dir = DIRS.find((d) => run.player.x + d.dx === next.x && run.player.y + d.dy === next.y);
      if (dir) clickPath.shift(); else clickPath = [];
    }
    if (dir) {
      onStep(dir, now);
      stepTimer = 0.13;
    }
  }

  return { poll, clearClickPath: () => { clickPath = []; } };
}
