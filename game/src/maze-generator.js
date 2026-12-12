// Maze generation: seeded recursive backtracker with braided loops, so every
// level is reproducible from its seed and wrong turns are a real choice,
// not a coin flip. Also places the exit, key, gems, traps and portals at
// measured distances from the start, and solves the maze for hints/tests.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows; }

function carvePassages(maze, rng) {
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + d.dx, ny = cur.y + d.dy;
    maze.cells[cellIndex(maze, cur.x, cur.y)].walls[d.wall] = false;
    maze.cells[cellIndex(maze, nx, ny)].walls[d.opposite] = false;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

// Braiding removes some dead ends: loops make routes, shortcuts and traps
// meaningful instead of one forced corridor.
function braidLoops(maze, rng, amount) {
  for (const cell of maze.cells) {
    const closed = DIRS.filter((d) => cell.walls[d.wall] && inBounds(maze, cell.x + d.dx, cell.y + d.dy));
    const wallCount = DIRS.filter((d) => cell.walls[d.wall]).length;
    if (wallCount === 3 && closed.length && rng() < amount) {
      const d = closed[Math.floor(rng() * closed.length)];
      cell.walls[d.wall] = false;
      maze.cells[cellIndex(maze, cell.x + d.dx, cell.y + d.dy)].walls[d.opposite] = false;
    }
  }
}

export function distancesFrom(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const cell = maze.cells[i];
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = cell.x + d.dx, ny = cell.y + d.dy;
      if (!inBounds(maze, nx, ny)) continue;
      const ni = cellIndex(maze, nx, ny);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[i] + 1;
      prev[ni] = i;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

export function solvePath(maze, sx, sy, tx, ty) {
  const { dist, prev } = distancesFrom(maze, sx, sy);
  let i = cellIndex(maze, tx, ty);
  if (dist[i] < 0) return [];
  const path = [];
  while (i !== -1) { path.push(maze.cells[i]); i = prev[i]; }
  return path.reverse();
}

function farthestCell(maze, dist) {
  let best = 0;
  for (let i = 1; i < dist.length; i++) if (dist[i] > dist[best]) best = i;
  return maze.cells[best];
}

function scatter(maze, rng, dist, count, minDist, taken) {
  const pool = maze.cells.filter((c) => dist[cellIndex(maze, c.x, c.y)] >= minDist && !taken.has(cellIndex(maze, c.x, c.y)));
  const picks = [];
  while (picks.length < count && pool.length) {
    const i = Math.floor(rng() * pool.length);
    const cell = pool.splice(i, 1)[0];
    picks.push({ x: cell.x, y: cell.y });
    taken.add(cellIndex(maze, cell.x, cell.y));
  }
  return picks;
}

export function generateMaze({ cols, rows, seed, braid, gems, traps, portals, needsKey }) {
  const rng = makeRng(seed);
  const maze = { cols, rows, cells: [] };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      maze.cells.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    }
  }
  carvePassages(maze, rng);
  braidLoops(maze, rng, braid);

  const start = { x: 0, y: 0 };
  const { dist } = distancesFrom(maze, start.x, start.y);
  const exitCell = farthestCell(maze, dist);
  const exit = { x: exitCell.x, y: exitCell.y };
  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);

  // The key sits off the direct line: far from start, not beside the exit.
  let key = null;
  if (needsKey) {
    const fromExit = distancesFrom(maze, exit.x, exit.y).dist;
    const pool = maze.cells.filter((c) => {
      const i = cellIndex(maze, c.x, c.y);
      return !taken.has(i) && dist[i] > (cols + rows) / 2 && fromExit[i] > (cols + rows) / 3;
    });
    if (pool.length) {
      const c = pool[Math.floor(rng() * pool.length)];
      key = { x: c.x, y: c.y };
      taken.add(cellIndex(maze, key.x, key.y));
    }
  }

  const gemCells = scatter(maze, rng, dist, gems, 4, taken);
  const trapCells = scatter(maze, rng, dist, traps, 5, taken);
  const portalCells = portals ? scatter(maze, rng, dist, 2, Math.floor((cols + rows) / 3), taken) : [];

  return {
    ...maze, start, exit, key,
    gems: gemCells, traps: trapCells,
    portals: portalCells.length === 2 ? portalCells : [],
    solution: solvePath(maze, start.x, start.y, exit.x, exit.y),
  };
}
