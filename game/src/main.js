// Lantern Labyrinth — main loop, HUD, screens and screenshot staging.
// Eight levels, one lantern: explore to fill the map, grab the brass key,
// spend tools to change the route, and reach the glowing exit gate.
import { LEVELS, createRun, revealAround, exploredPercent, stepPlayer, useHammer, useCompass, dropChalk, scoreFor, formatTime } from './game-state.js';
import { DIRS, solvePath } from './maze-generator.js';
import { drawMaze, drawMinimap, layoutFor } from './renderer.js';
import { attachInput } from './input.js';
import { ensureAudio, sounds } from './audio.js';

const $ = (id) => document.getElementById(id);
const mazeCanvas = $('maze');
const mapCanvas = $('minimap');
const mctx = mazeCanvas.getContext('2d');
const mapCtx = mapCanvas.getContext('2d');

const seedBase = 20261212;
let levelIndex = 0;
let runNumber = 1;
let totalGems = 0;
let totalScore = 0;
let run = null;
let mode = 'title'; // title | playing | paused | cleared | won
let particles = [];
let toastUntil = 0;

function toast(text, seconds = 2.6) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  toastUntil = performance.now() / 1000 + seconds;
}

function burst(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + (Math.random() - 0.5) * 0.7,
      r: 2 + Math.random() * 3.5,
      color, life: 0.7 + Math.random() * 0.5,
    });
  }
}

function startLevel(index, announce = true) {
  levelIndex = index;
  run = createRun(index, seedBase);
  revealAround(run);
  particles = [];
  mode = 'playing';
  $('banner').hidden = true;
  if (announce) toast(`Level ${index + 1} — ${LEVELS[index].name}${run.maze.key ? ' · find the brass key' : ''}`, 3.2);
  updateHud();
}

function showBanner(title, text, button, onClick) {
  $('banner-title').textContent = title;
  $('banner-text').textContent = text;
  const btn = $('banner-button');
  btn.textContent = button;
  btn.onclick = () => { ensureAudio(); onClick(); };
  $('banner').hidden = false;
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'gem') { totalGems++; sounds.gem(); burst(ev.x, ev.y, '#4dd8ff'); toast('Gem! +1 compass pulse, +10 chalk'); }
    if (ev.type === 'trap') { sounds.trap(); burst(ev.x, ev.y, '#e5484d', 22); toast('Spike trap! Wrong turn costs +5 seconds'); }
    if (ev.type === 'key') { sounds.key(); burst(ev.x, ev.y, '#ffc93c', 24); toast('Brass key found — the exit gate is open'); }
    if (ev.type === 'portal') { sounds.portal(); burst(ev.x, ev.y, '#ff9df3', 26); toast('Portal! The route just changed'); }
    if (ev.type === 'hammer') { sounds.hammer(); burst(ev.x, ev.y, '#cfc4ff', 20); toast('Wall broken — new route opened'); }
    if (ev.type === 'locked') { sounds.locked(); toast('Locked. The brass key is somewhere in the dark'); }
    if (ev.type === 'exit') levelCleared();
  }
}

function levelCleared() {
  sounds.win();
  burst(run.maze.exit.x, run.maze.exit.y, '#5cff96', 40);
  const gemsHere = run.maze.gems.length - run.gemsLeft.size;
  const score = scoreFor(run, gemsHere);
  totalScore += score;
  mode = 'cleared';
  const last = levelIndex === LEVELS.length - 1;
  const stats = `Time ${formatTime(run.time)} · Steps ${run.steps} · Explored ${exploredPercent(run)}%\nGems ${gemsHere}/${run.maze.gems.length} · Score +${score} (total ${totalScore})`;
  if (last) {
    mode = 'won';
    showBanner('You escaped the Labyrinth!', `${stats}\n\n${runNumber} run${runNumber > 1 ? 's' : ''} · ${totalGems} gems carried out. The lantern is yours to keep.`, 'Play again', () => {
      runNumber++; totalGems = 0; totalScore = 0; startLevel(0);
    });
  } else {
    showBanner(`Level ${levelIndex + 1} cleared!`, `${stats}\n\nNext: ${LEVELS[levelIndex + 1].name} — bigger maze, dimmer lantern.`, 'Next level', () => startLevel(levelIndex + 1));
  }
}

function updateHud() {
  if (!run) return;
  $('stat-level').textContent = `${levelIndex + 1} / ${LEVELS.length}`;
  $('stat-time').textContent = formatTime(run.time);
  $('stat-steps').textContent = String(run.steps);
  $('stat-run').textContent = String(runNumber);
  $('stat-gems').textContent = String(totalGems);
  $('stat-key').textContent = run.maze.key ? (run.hasKey ? 'held' : 'missing') : '—';
  $('tool-compass').textContent = `x${run.tools.compass}`;
  $('tool-chalk').textContent = `x${run.tools.chalk}`;
  $('tool-hammer').textContent = `x${run.tools.hammer}`;
  $('map-progress').textContent = `Explored ${exploredPercent(run)}% · ${run.spec.name}`;
}

const input = attachInput({
  canvas: mazeCanvas,
  getRun: () => (mode === 'playing' ? run : null),
  layout: layoutFor,
  onFirstGesture: () => ensureAudio(),
  onStep: (dir) => {
    const events = [];
    if (stepPlayer(run, dir, events)) sounds.step(); else sounds.bump();
    handleEvents(events);
    updateHud();
  },
  onTool: (tool) => {
    if (mode !== 'playing' || !run) return;
    const events = [];
    if (tool === 'compass' && useCompass(run)) { sounds.compass(); toast('Compass pulse — follow the green arrow'); }
    if (tool === 'chalk' && dropChalk(run)) sounds.chalk();
    if (tool === 'hammer') {
      if (useHammer(run, events)) handleEvents(events);
      else toast(run.tools.hammer <= 0 ? 'No hammers left — gems refill tools' : 'Face a wall to break it');
    }
    updateHud();
  },
  onRestart: () => { if (mode === 'playing' || mode === 'paused') { runNumber++; startLevel(levelIndex); toast(`Run ${runNumber} — fresh lantern, same labyrinth`); } },
  onPause: () => {
    if (mode === 'playing') { mode = 'paused'; showBanner('Paused', 'The lantern waits. Your run is timed and counted — resume when ready.', 'Resume', () => { mode = 'playing'; $('banner').hidden = true; }); }
  },
});

// Screenshot staging (?shot=1..4): real gameplay states, walked along the
// true route so the map, timer and counters show a run in progress.
function stageShot(n) {
  const stages = [
    { level: 2, fraction: 0.62, time: 72.4, chalkEvery: 6, compass: true },
    { level: 4, fraction: 0.45, time: 58.9, chalkEvery: 5, compass: false },
    { level: 7, fraction: 0.38, time: 96.2, chalkEvery: 7, compass: true },
    { level: 0, fraction: 1.0, time: 41.7, chalkEvery: 6, compass: false },
  ];
  const stage = stages[n - 1] || stages[0];
  startLevel(stage.level, false);
  const route = run.maze.key
    ? [...solvePath(run.maze, 0, 0, run.maze.key.x, run.maze.key.y), ...solvePath(run.maze, run.maze.key.x, run.maze.key.y, run.maze.exit.x, run.maze.exit.y).slice(1)]
    : run.maze.solution;
  const upto = Math.max(1, Math.floor(route.length * stage.fraction));
  const events = [];
  for (let i = 1; i < upto; i++) {
    const dir = DIRS.find((d) => run.player.x + d.dx === route[i].x && run.player.y + d.dy === route[i].y);
    if (!dir) break;
    stepPlayer(run, dir, events);
    if (i % stage.chalkEvery === 0) dropChalk(run);
  }
  handleEvents(events.filter((e) => e.type === 'gem'));
  run.time = stage.time;
  run.player.px = run.player.x; run.player.py = run.player.y;
  if (stage.compass) { run.compassUntil = run.time + 2.4; run.tools.compass = 2; }
  if (n === 4) { run.finished = false; levelCleared(); }
  updateHud();
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) {
  stageShot(Math.min(4, Math.max(1, parseInt(shotParam, 10) || 1)));
} else {
  startLevel(0, false);
  mode = 'title';
  showBanner(
    'Lantern Labyrinth',
    'Eight mazes, one lantern. Your map fills only where you have explored.\nFind the brass key, dodge spike traps (wrong turns cost +5s),\nspend compass pulses, chalk and a wall hammer to change the route —\nthen reach the glowing EXIT gate. Every run is timed and counted.\n\nWASD / arrows / click to move · 1 compass · 2 chalk · 3 hammer',
    'Light the lantern',
    () => startLevel(0),
  );
}

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  const now = ts / 1000;
  if (mode === 'playing' && run && !run.finished) {
    run.time += dt;
    input.poll(dt, now);
    updateHud();
  }
  if (run) {
    // Smooth glide between cells: movement answers at once, lands softly.
    const p = run.player;
    p.px += (p.x - p.px) * Math.min(1, dt * 14);
    p.py += (p.y - p.py) * Math.min(1, dt * 14);
    particles = particles.filter((pt) => (pt.life -= dt) > 0);
    drawMaze(mctx, run, now, particles);
    drawMinimap(mapCtx, run);
  }
  if (toastUntil && now > toastUntil) { $('toast').hidden = true; toastUntil = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
