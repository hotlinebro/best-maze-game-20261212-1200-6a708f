// Game state: eight levels that grow for a reason — bigger mazes, a dimmer
// lantern, then keys, traps and portals. Tools change the route; traps make
// a wrong turn cost time. The explored set is what fills the minimap.
import { generateMaze, cellIndex, DIRS, inBounds } from './maze-generator.js';

export const LEVELS = [
  { name: 'The First Corridor', cols: 15, rows: 11, lantern: 4.6, braid: 0.35, gems: 4, traps: 0, portals: false, needsKey: false, par: 45 },
  { name: 'Chalk and Stone', cols: 17, rows: 13, lantern: 4.2, braid: 0.30, gems: 5, traps: 2, portals: false, needsKey: false, par: 60 },
  { name: 'The Brass Key', cols: 19, rows: 13, lantern: 3.9, braid: 0.28, gems: 5, traps: 3, portals: false, needsKey: true, par: 80 },
  { name: 'Twin Portals', cols: 21, rows: 15, lantern: 3.6, braid: 0.25, gems: 6, traps: 4, portals: true, needsKey: true, par: 95 },
  { name: 'Spike Gallery', cols: 23, rows: 15, lantern: 3.3, braid: 0.22, gems: 6, traps: 7, portals: true, needsKey: true, par: 110 },
  { name: 'The Dimming', cols: 25, rows: 17, lantern: 3.0, braid: 0.20, gems: 7, traps: 8, portals: true, needsKey: true, par: 130 },
  { name: 'Hammerfall', cols: 27, rows: 17, lantern: 2.8, braid: 0.18, gems: 7, traps: 10, portals: true, needsKey: true, par: 150 },
  { name: 'The Heart of the Labyrinth', cols: 31, rows: 19, lantern: 2.6, braid: 0.15, gems: 8, traps: 12, portals: true, needsKey: true, par: 180 },
];

export function createRun(levelIndex, seedBase) {
  const spec = LEVELS[levelIndex];
  const maze = generateMaze({
    cols: spec.cols, rows: spec.rows,
    seed: seedBase + levelIndex * 7919,
    braid: spec.braid, gems: spec.gems, traps: spec.traps,
    portals: spec.portals, needsKey: spec.needsKey,
  });
  return {
    levelIndex, spec, maze,
    player: { x: maze.start.x, y: maze.start.y, px: maze.start.x, py: maze.start.y, facing: 'e' },
    explored: new Set(),
    chalk: new Set(),
    gemsLeft: new Set(maze.gems.map((g) => cellIndex(maze, g.x, g.y))),
    trapsArmed: new Set(maze.traps.map((t) => cellIndex(maze, t.x, t.y))),
    hasKey: !maze.key,
    time: 0, steps: 0, penalty: 0,
    tools: { compass: 3, chalk: 40, hammer: 1 },
    compassUntil: 0, portalCooldown: 0, stunUntil: 0,
    finished: false,
  };
}

// Lantern sight: cells within radius count as explored and fill the map.
export function revealAround(run) {
  const { maze, spec, player } = run;
  const r = Math.ceil(spec.lantern);
  for (let y = player.y - r; y <= player.y + r; y++) {
    for (let x = player.x - r; x <= player.x + r; x++) {
      if (!inBounds(maze, x, y)) continue;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d <= spec.lantern + 0.4) run.explored.add(cellIndex(maze, x, y));
    }
  }
}

export function exploredPercent(run) {
  return Math.round((100 * run.explored.size) / (run.maze.cols * run.maze.rows));
}

export function canStep(run, dir) {
  const cell = run.maze.cells[cellIndex(run.maze, run.player.x, run.player.y)];
  return !cell.walls[dir.wall];
}

export function stepPlayer(run, dir, events) {
  if (run.finished || !canStep(run, dir)) return false;
  run.player.x += dir.dx;
  run.player.y += dir.dy;
  run.player.facing = dir.wall;
  run.steps++;
  revealAround(run);
  const i = cellIndex(run.maze, run.player.x, run.player.y);

  if (run.gemsLeft.has(i)) {
    run.gemsLeft.delete(i);
    run.tools.compass += 1;
    run.tools.chalk += 10;
    events.push({ type: 'gem', x: run.player.x, y: run.player.y });
  }
  if (run.trapsArmed.has(i)) {
    run.trapsArmed.delete(i);
    run.penalty += 5;
    run.time += 5;
    events.push({ type: 'trap', x: run.player.x, y: run.player.y });
  }
  if (run.maze.key && !run.hasKey && run.player.x === run.maze.key.x && run.player.y === run.maze.key.y) {
    run.hasKey = true;
    events.push({ type: 'key', x: run.player.x, y: run.player.y });
  }
  const portalAt = run.maze.portals.findIndex((p) => p.x === run.player.x && p.y === run.player.y);
  if (portalAt >= 0 && run.time >= run.portalCooldown) {
    const other = run.maze.portals[1 - portalAt];
    run.player.x = other.x; run.player.y = other.y;
    run.player.px = other.x; run.player.py = other.y;
    run.portalCooldown = run.time + 1.2;
    revealAround(run);
    events.push({ type: 'portal', x: other.x, y: other.y });
  }
  if (run.player.x === run.maze.exit.x && run.player.y === run.maze.exit.y) {
    if (run.hasKey) {
      run.finished = true;
      events.push({ type: 'exit', x: run.player.x, y: run.player.y });
    } else {
      events.push({ type: 'locked', x: run.player.x, y: run.player.y });
    }
  }
  return true;
}

// The hammer breaks the wall the player faces: a route that did not exist.
export function useHammer(run, events) {
  if (run.tools.hammer <= 0) return false;
  const dir = DIRS.find((d) => d.wall === run.player.facing);
  const nx = run.player.x + dir.dx, ny = run.player.y + dir.dy;
  if (!inBounds(run.maze, nx, ny)) return false;
  const cell = run.maze.cells[cellIndex(run.maze, run.player.x, run.player.y)];
  if (!cell.walls[dir.wall]) return false;
  cell.walls[dir.wall] = false;
  run.maze.cells[cellIndex(run.maze, nx, ny)].walls[dir.opposite] = false;
  run.tools.hammer--;
  revealAround(run);
  events.push({ type: 'hammer', x: nx, y: ny });
  return true;
}

export function useCompass(run) {
  if (run.tools.compass <= 0) return false;
  run.tools.compass--;
  run.compassUntil = run.time + 2.4;
  return true;
}

export function dropChalk(run) {
  if (run.tools.chalk <= 0) return false;
  const i = cellIndex(run.maze, run.player.x, run.player.y);
  if (run.chalk.has(i)) return false;
  run.chalk.add(i);
  run.tools.chalk--;
  return true;
}

export function scoreFor(run, gemsCollected) {
  const parBonus = Math.max(0, Math.round((run.spec.par - run.time) * 10));
  return 1000 + gemsCollected * 150 + parBonus - run.steps * 2;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
