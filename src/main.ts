// UI wiring and the main loop: day (building) and night (simulation) phases.
import './style.css';
import { ITEMS, canPlace, def, isItem, placeItem, removeItem, tileAt } from './garden';
import {
  type NightReport, clearSave, dateLabel, endNight, evictResidents, insectMultiplier,
  loadGame, newGame, saveGame,
} from './game';
import { HIBERNATION_WEIGHT } from './hedgehog';
import { type Actor, Night, STATE_LABEL } from './night';
import { type Hover, Renderer, describeTile } from './render';
import type { GameState, ItemType } from './types';

type Tool = ItemType | 'inspect' | 'remove';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('canvas');
const tooltip = $('tooltip');

let game: GameState = loadGame() ?? newGame();
let night: Night | null = null;
let tool: Tool = 'inspect';
let speed = 1;
let hover: Hover | null = null;
let mouse: { x: number; y: number; cx: number; cy: number } | null = null;
let selected: Actor | null = null;
let painting = false;

const renderer = new Renderer(canvas);

// ---------------------------------------------------------------- log

function log(msg: string): void {
  game.log.push({ night: game.night, year: game.year, msg });
  if (game.log.length > 150) game.log.splice(0, game.log.length - 150);
  renderLog();
}

function renderLog(): void {
  const el = $('log');
  el.innerHTML = game.log.slice(-60).map((e) => `<div>${e.msg}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

// ---------------------------------------------------------------- tools

const TOOL_INFO: Record<'inspect' | 'remove', { name: string; icon: string; desc: string }> = {
  inspect: { name: 'Look', icon: '🔍', desc: 'Hover over anything to learn about it.' },
  remove: { name: 'Remove', icon: '🧹', desc: 'Clear a tile. You get half the cost back.' },
};

function buildTools(): void {
  const el = $('tools');
  el.innerHTML = '';
  const tools: Tool[] = ['inspect', 'remove', ...(Object.keys(ITEMS) as ItemType[])];
  for (const t of tools) {
    const info = isTool(t) ? TOOL_INFO[t] : ITEMS[t];
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = t;
    btn.innerHTML = `<span class="ic">${info.icon}</span><span>${info.name}</span>` +
      (isTool(t) ? '' : `<span class="cost">${ITEMS[t].cost}</span>`);
    btn.addEventListener('click', () => { tool = t; refreshTools(); });
    el.appendChild(btn);
  }
  refreshTools();
}

const isTool = (t: Tool): t is 'inspect' | 'remove' => t === 'inspect' || t === 'remove';

function refreshTools(): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.tool')) {
    const t = btn.dataset.tool as Tool;
    btn.classList.toggle('sel', t === tool);
    btn.disabled = !isTool(t) && ITEMS[t].cost > game.coins;
  }
  if (!isTool(tool) && ITEMS[tool].cost > game.coins) tool = 'inspect';
  const info = isTool(tool) ? TOOL_INFO[tool] : ITEMS[tool];
  $('toolHelp').textContent = info.desc;
}

function applyTool(x: number, y: number): void {
  if (night || tool === 'inspect') return;
  const g = game.garden;
  if (tool === 'remove') {
    const t = tileAt(g, x, y);
    if (!t || !isItem(t.type)) return;
    const evicted = evictResidents(game, x, y);
    const res = removeItem(g, x, y)!;
    game.coins += res.refund;
    for (const r of evicted) log(`😟 ${r.name} lost their home when you removed the ${ITEMS[res.old].name.toLowerCase()}.`);
  } else {
    const item = ITEMS[tool];
    if (game.coins < item.cost || !canPlace(g, x, y, tool).ok) return;
    placeItem(g, x, y, tool);
    game.coins -= item.cost;
  }
  renderer.dirty = true;
  saveGame(game);
  refreshAll();
}

// ---------------------------------------------------------------- panels

function refreshHeader(): void {
  $('date').textContent = dateLabel(game);
  $('coins').textContent = `🪙 ${game.coins}`;
}

function hogListHtml(): string {
  const present = new Map<number, Actor>();
  if (night) for (const a of night.actors) present.set(a.rec.id, a);
  if (!game.hedgehogs.length) {
    return '<p class="help">No hedgehogs yet. Make the garden inviting and start the night!</p>';
  }
  const hogs = [...game.hedgehogs].sort((a, b) => Number(!!b.nest) - Number(!!a.nest) || a.id - b.id);
  return hogs.map((r) => {
    const a = present.get(r.id);
    const here = !night || (a && a.appeared && a.state !== 'gone');
    const role = r.hoglet ? '🍼 hoglet' : r.nest ? `🏡 lives in ${def(tileAt(game.garden, ...r.nest.split(',').map(Number) as [number, number])!.type).name.toLowerCase()}` : '🚶 visitor';
    const status = night ? (a ? STATE_LABEL[a.state] : 'elsewhere tonight') : `${r.visits} visit${r.visits === 1 ? '' : 's'}`;
    const pct = Math.min(100, (r.weight / 900) * 100);
    const mark = (HIBERNATION_WEIGHT / 900) * 100;
    const hunger = night && a && a.appeared ? ` · hunger ${Math.round(a.hunger * 100)}%` : '';
    return `<div class="hog${here ? '' : ' out'}">
      <div class="top"><span class="name">${r.sex === 'f' ? '♀' : '♂'} ${r.name}</span><span>${r.weight} g</span></div>
      <div class="meta">${role} · ${status}${hunger}</div>
      <div class="bar"><div class="${r.weight >= HIBERNATION_WEIGHT ? 'ok' : ''}" style="width:${pct}%"></div><span class="mark" style="left:${mark}%"></span></div>
    </div>`;
  }).join('');
}

function refreshHogs(): void {
  $('hogList').innerHTML = hogListHtml();
}

function refreshAll(): void {
  refreshHeader();
  refreshTools();
  refreshHogs();
  $('dayPanel').hidden = !!night;
  $('nightPanel').hidden = !night;
}

function buildSpeedButtons(): void {
  const el = $('speedBtns');
  el.innerHTML = '';
  for (const s of [1, 2, 4, 8]) {
    const b = document.createElement('button');
    b.className = 'ghost' + (s === speed ? ' sel' : '');
    b.textContent = `${s}×`;
    b.addEventListener('click', () => { speed = s; buildSpeedButtons(); });
    el.appendChild(b);
  }
}

function refreshSelected(): void {
  const el = $('selectedInfo');
  if (!selected || !night) { el.textContent = 'Click a hedgehog to follow it.'; return; }
  const a = selected;
  el.innerHTML = `<b>${a.rec.name}</b>: ${STATE_LABEL[a.state]}<br>` +
    `Hunger ${Math.round(a.hunger * 100)}% · thirst ${Math.round(a.thirst * 100)}%<br>` +
    `Tonight: ${a.ate} bugs, ${a.bowls} meals${a.drank ? ', had a drink' : ''}`;
}

// ---------------------------------------------------------------- phases

function startNight(): void {
  if (night) return;
  night = new Night(game, log, insectMultiplier(game));
  selected = null;
  log(`🌙 Dusk falls. ${dateLabel(game)}.`);
  if (!night.actors.length) log('…the garden is quiet. Without a fence hole no hedgehog can get in.');
  buildSpeedButtons();
  refreshAll();
}

function finishNight(): void {
  const n = night!;
  night = null;
  selected = null;
  speed = 1;
  const report = endNight(game, n);
  for (const l of report.lines) log(l);
  log(`☀️ Morning: you earned 🪙 ${report.coins}.`);
  saveGame(game);
  refreshAll();
  showReport(report);
}

function showReport(rep: NightReport): void {
  let html = `<h2>${rep.title}</h2>`;
  if (rep.visitors.length) {
    html += '<table><tr><th>Hedgehog</th><th>Bugs</th><th>Meals</th><th>Water</th><th>Weight</th></tr>';
    for (const v of rep.visitors) {
      html += `<tr><td>${v.hoglet ? '🍼 ' : ''}${v.name}</td><td>${v.ate}</td><td>${v.bowls}</td><td>${v.drank ? '💧' : '–'}</td>` +
        `<td>${v.weight} g <span class="${v.delta >= 0 ? 'pos' : 'neg'}">(${v.delta >= 0 ? '+' : ''}${v.delta})</span></td></tr>`;
    }
    html += '</table>';
  } else {
    html += '<p>No hedgehogs visited last night. Try more habitat, food, water, or another fence hole.</p>';
  }
  for (const l of rep.lines) html += `<p>${l}</p>`;
  html += `<p>You earned <b>🪙 ${rep.coins}</b> for looking after your visitors.</p>`;
  if (rep.seasonEnd) {
    const s = rep.seasonEnd;
    html += '<h2>❄️ Winter is coming</h2>';
    html += s.ready.length
      ? `<p>Ready to hibernate (≥ ${HIBERNATION_WEIGHT} g): <b>${s.ready.join(', ')}</b>. Bonus 🪙 ${s.bonus}.</p>`
      : '<p>No hedgehog was heavy enough to hibernate safely this year.</p>';
    if (s.rescued.length) html += `<p>Too light for winter, taken to a hedgehog rescue: ${s.rescued.join(', ')}.</p>`;
    html += `<p>Spring arrives: welcome to year ${game.year}!</p>`;
  }
  $('modalBody').innerHTML = html;
  $('modal').hidden = false;
}

// ---------------------------------------------------------------- input

function updateHover(): void {
  if (!mouse) { hover = null; tooltip.hidden = true; return; }
  const tx = Math.floor(mouse.x), ty = Math.floor(mouse.y);
  const tile = tileAt(game.garden, tx, ty);
  if (!tile) { hover = null; tooltip.hidden = true; return; }

  let ok: boolean | null = null;
  let reason = '';
  if (!night && tool === 'remove') ok = isItem(tile.type);
  else if (!night && !isTool(tool)) {
    const res = canPlace(game.garden, tx, ty, tool);
    ok = res.ok && game.coins >= ITEMS[tool].cost;
    reason = res.reason ?? (ok ? '' : 'Not enough coins.');
  }
  hover = { x: tx, y: ty, ok };

  let html = describeTile(game, tx, ty, night);
  const hog = night ? actorAt(mouse.x, mouse.y) : null;
  if (hog) html = `<b>🦔 ${hog.rec.name}</b> (${hog.rec.weight} g)<br>${STATE_LABEL[hog.state]}`;
  if (reason) html += `<br><span style="color:var(--bad)">${reason}</span>`;
  tooltip.innerHTML = html;
  tooltip.hidden = false;
  const view = $('view').getBoundingClientRect();
  tooltip.style.left = `${Math.min(mouse.cx - view.left + 14, view.width - 250)}px`;
  tooltip.style.top = `${mouse.cy - view.top + 14}px`;
}

function actorAt(x: number, y: number): Actor | null {
  if (!night) return null;
  let best: Actor | null = null;
  let bd = 0.8 * 0.8;
  for (const a of night.actors) {
    if (a.state === 'waiting' || a.state === 'gone' || a.state === 'sleeping') continue;
    const d = (a.x - x) ** 2 + (a.y - y) ** 2;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

canvas.addEventListener('mousemove', (e) => {
  const p = renderer.toTile(e.clientX, e.clientY);
  const prev = hover;
  mouse = { ...p, cx: e.clientX, cy: e.clientY };
  updateHover();
  if (painting && hover && (!prev || prev.x !== hover.x || prev.y !== hover.y)) applyTool(hover.x, hover.y);
});
canvas.addEventListener('mouseleave', () => { mouse = null; painting = false; updateHover(); });
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !mouse) return;
  if (night) {
    selected = actorAt(mouse.x, mouse.y);
    refreshSelected();
    return;
  }
  painting = true;
  applyTool(Math.floor(mouse.x), Math.floor(mouse.y));
  updateHover();
});
window.addEventListener('mouseup', () => { painting = false; });

$('startNightBtn').addEventListener('click', startNight);
$('skipBtn').addEventListener('click', () => { speed = 200; buildSpeedButtons(); });
$('modalOk').addEventListener('click', () => { $('modal').hidden = true; });
$('newGameBtn').addEventListener('click', () => {
  if (!confirm('Start a new garden? Your current garden and hedgehogs will be lost.')) return;
  clearSave();
  game = newGame();
  night = null;
  renderer.dirty = true;
  renderLog();
  log('🌱 A fresh garden. Add habitat, then start the night to meet your first hedgehogs.');
  refreshAll();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { tool = 'inspect'; refreshTools(); }
});

// ---------------------------------------------------------------- loop

const STEP = 1 / 20;
let last = performance.now();
let acc = 0;
let uiTimer = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (night) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= STEP && steps < 4000) {
      night.update(STEP);
      acc -= STEP;
      steps++;
      if (night.done) break;
    }
    if (night.done) { acc = 0; finishNight(); }
    uiTimer -= dt;
    if (night && uiTimer <= 0) {
      uiTimer = 0.25;
      $('nightBar').style.width = `${night.phase * 100}%`;
      refreshHogs();
      refreshSelected();
      updateHover();
    }
  }
  renderer.draw(game, night, hover, selected, now / 1000);
  requestAnimationFrame(frame);
}

buildTools();
renderLog();
if (!game.log.length) {
  log('🌱 Welcome! By day, add habitat to your garden. By night, watch who visits.');
  log('💡 Hedgehogs need a way in (fence holes), insects (logs, compost, leaves, flowers), water and somewhere to nest.');
}
refreshAll();
requestAnimationFrame(frame);
