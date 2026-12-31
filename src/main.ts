// UI wiring and the main loop: day (building) and night (simulation) phases.
import './style.css';
import { aboutOpen, setupAbout } from './ui/about-window';
import { drawDebug, toggleDebugTable, updateDebugTable } from './dev/debug';
import { demoGame, demoGuests, demoSleepers, openDemo, withSeed } from './dev/demo';
import {
  FIX,
  ITEMS,
  PELLET_REACH,
  type PlaceCheck,
  allDangers,
  canFix,
  canPlace,
  clearPellets,
  fix,
  houseDangers,
  isHedgehogFriendly,
  isItem,
  placeItem,
  plaquePlace,
  removeItem,
  removeRamp,
  tileAt,
  tilesBetween,
} from './model/garden';
import { gameDate, monthIndex, preyActivity } from './sim/calendar';
import { type NightReport, RESCUE_NIGHTS, endNight, evictResidents, rewardSafeHouse } from './sim/game';
import type { HogWeight } from './sim/season-end';
import { drawPlaque } from './art/house-art';
import { gardensOpen, setupGardens } from './ui/gardens-window';
import { Guests } from './sim/guests';
import { hogGroups, setNamePool } from './model/hedgehog';
import { HogList, statusTonight } from './ui/hog-list';
import { type Lang, LANGS, getLang, langName, onLangChange, setLang, tr, translatePage } from './lang/i18n';
import { icon, installIcons } from './art/icons';
import { messageHtml } from './ui/message-html';
import { type Msg, msg } from './model/messages';
import { type SickHog, callCentre, cleanFeeder, sickByDay } from './sim/illness';
import { isDirty } from './model/health';
import { DayMowers, type Mower } from './sim/mower';
import { type Actor, isOut, isVisible } from './sim/actor';
import { Night, STEP } from './sim/night';
import { frameDue } from './ui/pace';
import type { Hover } from './art/view';
import { ViewSwitch } from './ui/view-switch';
import {
  describeGuest,
  describeMower,
  describeSick,
  describeTile,
  describeWinterHog,
  describeWinterTile,
} from './ui/tooltips';
import { type OpenGarden, addGarden, hasGarden, openCurrent, saveGarden, setCurrent } from './sim/saves';
import { Sound } from './sound/sound';
import { type Tool, toolIcon } from './art/tool-icons';
import type { GameState, ItemType, TilePos, TileType } from './model/types';
import { type Sleeper, WINTER_LENGTH, Winter, type WinterHog } from './sim/winter';

/** What the player can buy and use on a tile. */
type Buildable = Exclude<Tool, 'inspect' | 'remove'>;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tooltip = $('tooltip');
/** Distance between a finger and its tooltip, in pixels. */
const FINGER = 28;

/** Demo mode for graphics checks. The production build drops it. */
const demo = import.meta.env.DEV ? openDemo(location.search) : null;

/** The garden being played, and its id in the list of saved ones. The demo has none. */
let { id: gardenId, game } = demo ? { id: null, game: demoGame(demo) } : openCurrent();
let night: Night | null = null;
/** The winter after a season's last night, only to watch: `game` is already in April. Not saved. */
let winter: Winter | null = null;
/** By day, when the garden can be changed. */
const isDay = (): boolean => !night && !winter;
/** Animals passing through, by day and by night. Not saved. */
let guests = new Guests();
/** The mowers on the lawn by day. At night they are part of `night`. Not saved. */
let dayMowers = new DayMowers();
if (demo?.guests) guests.list = demoGuests(demo.night);
let tool: Tool = 'inspect';
let speed = 1;
/** Simulation time not yet stepped, in seconds (see frame()). */
let acc = 0;
/** No simulation, animations stopped: how the demo opens, or paused with a debug key. Playing on ends it. */
let frozen = demo !== null;
let hover: Hover | null = null;
/** Where the mouse, pen or finger is: in tiles, and in pixels within #view, which scrolls with the page. */
interface Pointer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  touch: boolean;
}
let pointer: Pointer | null = null;
/** The ids of the hedgehogs marked tonight, in the garden and in the list. Some may not be out. */
let selected: ReadonlySet<number> = new Set();
/** A press on the garden, from pointerdown until it is lifted or cancelled. Only one at a time. */
interface Gesture {
  /** The mouse, pen or finger it belongs to. */
  id: number;
  /** Whether a tool was active when it began. The tool may change on the way, when the coins run out. False once it helped a hedgehog. */
  building: boolean;
  /** The last tile it reached, or without a tool the one where it began. */
  tile: TilePos;
  /** Where it began, in pixels. */
  from: Pick<Pointer, 'vx' | 'vy'>;
  /** A finger's first tile waits until the finger moves on or lifts: it could be the start of a zoom. */
  waiting: boolean;
  /** Whether the tool did its work on the last tile. */
  built: boolean;
  /** The hedgehog that was pressed, at night. It may have walked on by the time of the release. */
  hog: Actor | null;
  /** The sick one that was pressed, by day. */
  sick: SickHog | null;
}
/** How far a finger may slip in a tap, in pixels. On a phone that can be more than a tile. */
const TAP_SLIP = 10;
let gesture: Gesture | null = null;
/** The fingers on the garden, also those that belong to no gesture. */
const fingers = new Set<number>();
/** The morning report while its window is open, so it can be redrawn in another language. */
let openReport: NightReport | null = null;
/** The same for the window after the winter: who woke up. */
let openSpring: readonly Sleeper[] | null = null;
/** The same for the window about the plaque: the coins that came with it. */
let openPlaque: number | null = null;

/** `?3d` opens the view in three dimensions, whatever the player has chosen. Only on the dev server. */
const open3d = import.meta.env.DEV && new URLSearchParams(location.search).has('3d');
const renderer = new ViewSwitch($<HTMLCanvasElement>('canvas'), listenTo, !demo && !open3d);
renderer.snowed = demo?.month === 12;
const sound = new Sound();

/** A copy of the garden from the last persist(). Never from the middle of a night, unlike `game`. */
let latest: GameState = game;
/** Whether `latest` is in the storage. */
let saved = true;

/** Saves the garden, except in the demo, which never touches the player's saves. */
function persist(): void {
  if (demo) return;
  latest = structuredClone(game);
  store();
}

function store(): boolean {
  const before = saved;
  saved = gardenId !== null && saveGarden(gardenId, latest);
  showSaved(before);
  return saved;
}

/** The warning appears once; the mark on the button stays until the garden is saved. */
function showSaved(before: boolean): void {
  $('gardensBtn').classList.toggle('unsaved', !saved);
  if (saved !== before) $('saveWarning').hidden = saved;
  describeSaved();
}

/** The mark as text, for the mouse and for screen readers. */
function describeSaved(): void {
  $('gardensBtn').title = saved ? '' : tr().page.saveWarning;
}

/** Tries once more, after the player made room. A garden that is no longer in the list is added again. */
function saveAgain(): boolean {
  if (store()) return true;
  if (gardenId !== null && hasGarden(gardenId)) return false;
  const id = addGarden(latest);
  if (id === null) return false;
  gardenId = id;
  setCurrent(id);
  return store();
}

// ---------------------------------------------------------------- log

function log(message: Msg): void {
  game.log.push({ night: game.night, year: game.year, message });
  if (game.log.length > 150) game.log.splice(0, game.log.length - 150);
  renderLog();
}

function renderLog(): void {
  const el = $('log');
  el.innerHTML = game.log
    .slice(-60)
    .map((e) => `<div>${e.message ? messageHtml(e.message) : (e.msg ?? '')}</div>`)
    .join('');
  el.scrollTop = el.scrollHeight;
}

// ---------------------------------------------------------------- tools

/** The buttons in order. */
const TOOLS: Tool[] = ['inspect', 'remove', 'fix', ...(Object.keys(ITEMS) as ItemType[])];

const toolInfo = (t: Tool): { name: string; desc: string } =>
  isFree(t) || t === 'fix' ? tr().tools[t] : tr().tiles[t];

const isFree = (t: Tool): t is 'inspect' | 'remove' => t === 'inspect' || t === 'remove';
const costOf = (t: Tool): number => (isFree(t) ? 0 : t === 'fix' ? FIX.cost : ITEMS[t].cost);

const checkPlace = (t: Buildable, x: number, y: number): PlaceCheck =>
  t === 'fix' ? canFix(game.garden, x, y) : canPlace(game.garden, x, y, t);

const dateLabel = (g: GameState): string =>
  [
    tr().date(gameDate(g)),
    `${icon('thermometer')} ${tr().temperature({ degrees: g.temperature })}`,
    ...(g.weather === 'mild' ? [] : [`${icon(g.weather)} ${tr().weather[g.weather]}`]),
  ].join(' · ');
const dateHint = (g: GameState): string =>
  tr().temperatureHint + (g.weather === 'mild' ? '' : `\n${tr().weatherHint[g.weather]}`);

function buildTools(): void {
  const el = $('tools');
  el.innerHTML = '';
  for (const t of TOOLS) {
    const info = toolInfo(t);
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = t;
    btn.setAttribute('aria-label', isFree(t) ? info.name : `${info.name}, ${costOf(t)}`); // phones show no name
    btn.innerHTML =
      `<span class="nm">${info.name}</span>` + (isFree(t) ? '' : `<span class="cost">${costOf(t)}</span>`);
    btn.prepend(toolIcon(t));
    btn.addEventListener('click', () => {
      tool = t;
      refreshTools();
    });
    el.appendChild(btn);
  }
  refreshTools();
}

function refreshTools(): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.tool')) {
    const t = btn.dataset.tool as Tool;
    btn.classList.toggle('sel', t === tool);
    btn.disabled = costOf(t) > game.coins;
  }
  if (costOf(tool) > game.coins) tool = 'inspect';
  const { name, desc } = toolInfo(tool);
  $('toolHelp').innerHTML = `<b>${name}:</b> ${desc}`; // the name is only visible on phones
  // Decides whether a finger on the garden builds or scrolls the page (touch-action in style.css).
  $('view').classList.toggle('building', isDay() && tool !== 'inspect');
}

const canRemove = (type: TileType): boolean => isItem(type) || type === 'pellets';

/** Seconds between the last danger dealt with and the window about the plaque: first the player sees the plaque go up. */
const PLAQUE_DELAY = 1.3;

/** After every change of the garden: the reward for a safe house, and whether the plaque goes up or comes down. */
function updatePlaque(dangers: ReturnType<typeof houseDangers>, hung: boolean): void {
  const reward = rewardSafeHouse(game, dangers);
  const hangs = isHedgehogFriendly(game.garden);
  if (reward) log(reward);
  else if (hangs !== hung) log(msg(hangs ? 'plaqueUp' : 'plaqueGone', {}));
  if (!hangs || hung) return;
  const { x, y } = plaquePlace(game.garden)!;
  renderer.sparkle(x, y, 3);
  if (reward?.key !== 'houseSafe') return;
  const { coins } = reward.params;
  const { garden } = game;
  const present = (): void => {
    // Not over a night, another garden or a window that the player has opened in the meantime, nor if a new pond took the plaque.
    if (!isDay() || game.garden !== garden || windowOpen() || !$('modal').hidden || !isHedgehogFriendly(garden)) return;
    if (gesture) setTimeout(present, 200); // still building: the window would hide what the player does
    else showPlaque(coins);
  };
  setTimeout(present, PLAQUE_DELAY * 1000);
}

/** Uses the tool on a tile. False if nothing could be done there. */
function applyTool(x: number, y: number): boolean {
  if (!isDay() || tool === 'inspect') return false;
  const g = game.garden;
  const dangers = houseDangers(g);
  const hung = isHedgehogFriendly(g);
  if (tool === 'remove') {
    const t = tileAt(g, x, y);
    if (!t || !canRemove(t.type)) return false;
    // A ramp goes first; the pond under it needs a second click.
    const rampRefund = removeRamp(g, x, y);
    if (rampRefund !== null) game.coins += rampRefund;
    else if (clearPellets(g, x, y)) {
      log(msg('pelletsGone', {}));
      renderer.sparkle(x, y, PELLET_REACH);
    } else {
      const evicted = evictResidents(game, x, y);
      const res = removeItem(g, x, y)!;
      game.coins += res.refund;
      for (const r of evicted) log(msg('evicted', { name: r.name, item: res.old }));
    }
  } else {
    if (game.coins < costOf(tool) || !checkPlace(tool, x, y).ok) return false;
    if (tool === 'fix') {
      fix(g, x, y);
      renderer.sparkle(x, y, 1.6);
    } else placeItem(g, x, y, tool);
    game.coins -= costOf(tool);
  }
  updatePlaque(dangers, hung);
  renderer.dirty = true;
  persist();
  refreshAll();
  return true;
}

/** What a click by day does besides the tools: it calls the rescue centre for a sick hedgehog, or cleans a feeder. */
function careFor({ sick, tile: { x, y } }: Gesture): boolean {
  if (!isDay()) return false;
  if (sick) {
    log(callCentre(game, sick.rec, RESCUE_NIGHTS));
    renderer.sparkle(sick.x, sick.y, 1.6);
  } else if (tool === 'inspect' && cleanFeeder(game.garden, x, y)) {
    log(msg('feederCleaned', {}));
    renderer.sparkle(x, y, 1.2);
    renderer.dirty = true;
  } else return false;
  persist();
  refreshAll();
  return true;
}

// ---------------------------------------------------------------- panels

function refreshHeader(): void {
  $('date').innerHTML = winter ? `${icon('snowflake')} ${tr().winter.months[winter.month]}` : dateLabel(game);
  $('date').title = winter ? '' : dateHint(game);
  $('coins').innerHTML = `${icon('coin', tr().gardens.coins)} ${game.coins}`;
}

/** A click in the list marks these hedgehogs, or none if they are the marked ones already. */
const hogList = new HogList($('hogList'), (ids) => {
  if (!night) return;
  select(ids.length === selected.size && ids.every((id) => selected.has(id)) ? [] : ids);
});

function select(ids: number[]): void {
  selected = new Set(ids);
  refreshSelected();
  refreshHogs();
}

function refreshHogs(): void {
  hogList.refresh(game, night, selected);
}

/** Says how many dangers there are, but not which: the player is to find them. */
function refreshDangers(): void {
  const count = allDangers(game.garden);
  const open = count.done < count.total;
  $('dangers').hidden = !open;
  if (!open) return;
  $('dangerCount').innerHTML = `${icon('magnifier')} ${tr().dangerCount(count)}`;
  $('dangerBar').style.width = `${(count.done / count.total) * 100}%`;
}

function refreshAll(): void {
  refreshHeader();
  refreshTools();
  refreshDangers();
  refreshHogs();
  $('dayPanel').hidden = !isDay();
  $('winterPanel').hidden = !winter;
  $('hogPanel').hidden = !!winter; // their weights are already those of the spring
  $('nightPanel').hidden = !night;
}

/** Choosing a speed also continues a night that the demo paused. */
function setSpeed(s: number): void {
  speed = s;
  frozen = false;
  buildSpeedButtons();
}

function buildSpeedButtons(): void {
  const el = $('speedBtns');
  el.innerHTML = '';
  for (const s of [1, 2, 4, 8]) {
    const b = document.createElement('button');
    b.className = 'ghost' + (s === speed ? ' sel' : '');
    b.textContent = `${s}×`;
    b.addEventListener('click', () => setSpeed(s));
    el.appendChild(b);
  }
}

function refreshSelected(): void {
  const el = $('selectedInfo');
  const m = tr().follow;
  const groups = hogGroups(game.hedgehogs);
  // Room for three lines, since long ones wrap, or for the largest family, so that the list below doesn't jump when they are marked.
  el.style.minHeight = `${1.3 * Math.max(3, ...groups.map((g) => g.length))}em`;
  if (!selected.size || !night) {
    el.textContent = m.hint;
    return;
  }
  const { actors } = night;
  const marked = groups
    .flat()
    .filter((r) => selected.has(r.id))
    .map((r) => ({ r, a: actors.find((o) => o.rec.id === r.id) }));
  const lines = marked.map(({ r, a }) => `<b>${r.name}</b>: ${statusTonight(r, a, actors)}`);
  const [{ a }] = marked;
  if (marked.length === 1 && a) {
    lines.push(m.tonight({ bugs: a.ate, meals: a.bowls, drank: a.drank }));
  }
  el.innerHTML = lines.join('<br>');
}

// ---------------------------------------------------------------- phases

function startNight(): void {
  if (!isDay()) return;
  frozen = false;
  dayMowers = new DayMowers(); // they set out again in the morning
  night = new Night(game, log, preyActivity(game));
  selected = new Set();
  log(msg('dusk', { date: gameDate(game) }));
  if (!night.actors.length) log(msg('quiet', {}));
  buildSpeedButtons();
  refreshAll();
}

/** Drop all state of a running night or winter: the night itself, the marked hedgehogs, the speed, the demo's pause. */
function leaveNight(): void {
  night = null;
  winter = null;
  selected = new Set();
  gesture = null; // a finger still down must not build when it is lifted by day
  speed = 1;
  acc = 0;
  frozen = false;
}

function finishNight(): void {
  const n = night!;
  leaveNight();
  renderer.snowed = false; // the demo's winter ends when it is played on
  const report = endNight(game, n);
  for (const l of report.lines) log(l);
  log(msg('morning', { coins: report.coins }));
  if (report.forecast) log(report.forecast);
  renderer.dirty = true; // the feeders are dirtier now
  persist();
  // Already behind the report, so that April doesn't show for a moment.
  if (report.seasonEnd) startWinter(report.seasonEnd.asleep);
  refreshAll();
  updateHover(); // the insects have grown back since the night's last tooltip
  showReport(report);
}

/** It runs as soon as no window lies over it. */
function startWinter(sleepers: readonly Sleeper[]): void {
  winter = new Winter(game.garden, sleepers, matchMedia('(prefers-reduced-motion: reduce)').matches);
  guests = new Guests();
  refreshWinter();
}

function refreshWinter(): void {
  if (!winter) return;
  refreshHeader();
  $('winterBar').style.width = `${winter.progress * 100}%`;
  const note = tr().winter.notes[winter.note];
  if ($('winterNote').textContent !== note) $('winterNote').textContent = note; // once each, for screen readers
}

/** At its end, or when the player skips it. */
function finishWinter(): void {
  if (!winter) return;
  const { sleepers } = winter;
  leaveNight();
  dayMowers = new DayMowers();
  refreshAll();
  updateHover();
  showSpring(sleepers);
}

function showSpring(sleepers: readonly Sleeper[]): void {
  const m = tr().winter;
  openSpring = sleepers;
  openReport = openPlaque = null;
  $('modalBody').innerHTML =
    `<h2>${icon('sprout')} ${m.spring}</h2>` +
    (sleepers.length ? `<p>${m.awake({ names: sleepers.map((s) => s.name).join(', ') })}</p>` : '') +
    `<p>${m.newYear({ year: game.year })}</p>`;
  $('modalOk').textContent = tr().page.goodMorning;
  $('modal').hidden = false;
}

/** The plaque in large, together with the reward. If a pond had no ramp then, the plaque goes up later without this window. */
function showPlaque(coins: number): void {
  const m = tr().plaque;
  openPlaque = coins;
  openReport = openSpring = null;
  $('modalBody').innerHTML = `<h2>${icon('plaque')} ${m.title}</h2><p>${m.text}</p><p>${m.coins({ coins })}</p>`;
  const picture = document.createElement('canvas');
  const ctx = picture.getContext('2d')!;
  const scale = Math.max(2, devicePixelRatio);
  picture.className = 'plaque';
  picture.width = 220 * scale; // its size on the page is in style.css
  picture.height = 150 * scale;
  drawPlaque(ctx, picture.width / 2, picture.height / 2, 10 * scale);
  $('modalBody').querySelector('h2')!.after(picture);
  $('modalOk').textContent = m.ok;
  $('modal').hidden = false;
}

const weights = (hogs: HogWeight[]): string => hogs.map((h) => `${h.name} (${tr().hogs.weight(h)})`).join(', ');

function showReport(rep: NightReport): void {
  const m = tr().report;
  let html = `<h2>${m.title({ night: rep.night })}</h2>`;
  if (rep.visitors.length) {
    html += `<table><tr><th>${m.hedgehog}</th><th>${m.bugs}</th><th>${m.meals}</th><th>${m.water}</th><th>${m.weight}</th></tr>`;
    for (const v of rep.visitors) {
      html +=
        `<tr><td>${v.hoglet ? `${icon('hoglet', tr().hogs.hoglet)} ` : ''}${v.name}</td><td>${v.ate}</td><td>${v.bowls}</td><td>${v.drank ? icon('drop', m.water) : '–'}</td>` +
        `<td>${v.weight} g <span class="${v.delta >= 0 ? 'pos' : 'neg'}">(${v.delta >= 0 ? '+' : ''}${v.delta})</span></td></tr>`;
    }
    html += '</table>';
  } else {
    html += `<p>${m.noVisitors}</p>`;
  }
  for (const l of rep.lines) html += `<p>${messageHtml(l)}</p>`;
  html += `<p>${m.earned({ coins: rep.coins })}</p>`;
  if (rep.forecast) html += `<p>${messageHtml(rep.forecast)}</p>`;
  if (rep.seasonEnd) {
    const s = rep.seasonEnd;
    html += `<h2>${icon('snowflake')} ${m.winter}</h2>`;
    html += `<p>${s.ready.length ? m.ready({ names: weights(s.ready), bonus: s.bonus }) : m.noneReady}</p>`;
    if (s.wintering.length) html += `<p>${m.wintering({ names: weights(s.wintering) })}</p>`;
    if (s.leaving.length) html += `<p>${m.leaving({ names: weights(s.leaving) })}</p>`;
    if (s.asleep.length) html += `<p>${m.asleep({ names: s.asleep.map((h) => h.name).join(', ') })}</p>`;
  }
  openReport = rep;
  openSpring = openPlaque = null;
  $('modalBody').innerHTML = html;
  $('modalOk').textContent = rep.seasonEnd ? tr().winter.enter : tr().page.goodMorning;
  $('modal').hidden = false;
}

/** Demo: play the winter up to the given fraction of it, then pause. */
function showDemoWinter(seed: number, until: number): void {
  withSeed(seed, () => {
    startWinter(demoSleepers);
    const steps = Math.floor((until * WINTER_LENGTH) / STEP);
    for (let i = 0; i < steps; i++) winter!.update(STEP);
  });
  refreshWinter();
  refreshAll();
}

/** Demo: play the night up to the given fraction of it, then pause. */
function showDemoNight(seed: number, until: number): void {
  withSeed(seed, () => {
    startNight();
    // Rounded down, so that a value just below 1 does not end the night.
    const steps = Math.floor((until * night!.duration) / STEP);
    for (let i = 0; i < steps; i++) night!.update(STEP);
  });
  frozen = true;
}

// ---------------------------------------------------------------- input

const mowersOut = (): readonly Mower[] => (winter ? [] : (night?.mowers ?? dayMowers.list));

// oxlint-disable-next-line complexity
function updateHover(): void {
  if (!pointer) {
    hover = null;
    tooltip.hidden = true;
    return;
  }
  const view = $('view').getBoundingClientRect();
  Object.assign(pointer, renderer.toTile(pointer.vx + view.left, pointer.vy + view.top, gesture?.building)); // the camera may have moved
  const tx = Math.floor(pointer.x);
  const ty = Math.floor(pointer.y);
  const tile = tileAt(game.garden, tx, ty);
  if (!tile) {
    hover = null;
    tooltip.hidden = true;
    return;
  }

  let ok: boolean | null = null;
  let reason = '';
  if (isDay() && tool === 'remove') ok = canRemove(tile.type);
  else if (isDay() && !isFree(tool)) {
    const res = checkPlace(tool, tx, ty);
    ok = res.ok && game.coins >= costOf(tool);
    reason = res.reason ? tr().place[res.reason] : ok ? '' : tr().notEnoughCoins;
  }
  const sick = sickAt(pointer.x, pointer.y);
  if (sick || (isDay() && tool === 'inspect' && tile.type === 'food' && isDirty(tile))) {
    ok = true;
    reason = '';
  } // a click helps here
  // While a finger builds, the tooltip would hide much of a small garden. It only says what is wrong.
  const fingerBuilds = pointer.touch && gesture?.building;
  if (fingerBuilds && gesture?.built) {
    ok = true;
    reason = '';
  }
  hover = { x: sick?.x ?? tx, y: sick?.y ?? ty, ok };
  if (fingerBuilds && !reason) {
    tooltip.hidden = true;
    return;
  }

  let html = winter ? describeWinterTile(game, tx, ty, winter) : describeTile(game, tx, ty, night);
  const awake = winter && winterHogAt(winter, pointer.x, pointer.y);
  const hog = night ? actorAt(pointer.x, pointer.y) : null;
  const guest = guests.at(pointer.x, pointer.y);
  const mower = mowersOut().find((m) => Math.hypot(m.x - pointer!.x, m.y - pointer!.y) < 0.6);
  if (awake) html = describeWinterHog(awake);
  else if (hog) html = `<b>${hog.rec.name}</b> (${hog.rec.weight} g)<br>${statusTonight(hog.rec, hog, night!.actors)}`;
  else if (sick) html = describeSick(sick);
  else if (guest) html = describeGuest(guest);
  else if (mower) html = describeMower(game, mower);
  const problem = `<span style="color:var(--bad)">${reason}</span>`;
  if (fingerBuilds) html = problem;
  else if (reason) html += `<br>${problem}`;
  tooltip.innerHTML = html;
  tooltip.hidden = false;
  placeTooltip(pointer);
}

/** Beside the mouse, but above a finger, which would cover it. */
function placeTooltip(p: Pointer): void {
  const view = $('view');
  let left = p.vx + 14;
  let top = p.vy + 14;
  let room = 250;
  if (p.touch) {
    tooltip.style.left = '0'; // measure it at its full width, not squeezed against the edge
    const { width, height } = tooltip.getBoundingClientRect();
    left = p.vx - width / 2;
    room = width;
    const above = p.vy - height - FINGER;
    top = view.getBoundingClientRect().top + above >= 0 ? above : p.vy + FINGER;
  }
  tooltip.style.left = `${Math.max(0, Math.min(left, view.clientWidth - room))}px`;
  tooltip.style.top = `${top}px`;
}

function actorAt(x: number, y: number): Actor | null {
  if (!night) return null;
  let best: Actor | null = null;
  let bd = 0.8 * 0.8;
  for (const a of night.actors) {
    if (!isVisible(a)) continue;
    const d = (a.x - x) ** 2 + (a.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/** The sick hedgehog that lies there by day. */
const sickAt = (x: number, y: number): SickHog | null =>
  (isDay() && sickByDay(game).find((s) => Math.hypot(s.x + 0.5 - x, s.y + 0.5 - y) < 0.8)) || null;

/** The hedgehog there, or the one whose drone is there: it is drawn a tile above. */
const winterHogAt = ({ hogs }: Winter, x: number, y: number): WinterHog | undefined =>
  hogs.find(
    (h) => Math.hypot(h.x - x, h.y - y) < 0.9 || (h.state === 'airlift' && Math.hypot(h.x - x, h.y - 1 - y) < 0.9),
  );

function setPointer(e: PointerEvent): void {
  const view = $('view').getBoundingClientRect();
  pointer = {
    ...renderer.toTile(e.clientX, e.clientY, gesture?.building),
    vx: e.clientX - view.left,
    vy: e.clientY - view.top,
    touch: e.pointerType === 'touch',
  };
}

/** Ends the gesture without a result, and hides marker and tooltip. */
function clearPointer(): void {
  pointer = null;
  gesture = null;
  updateHover();
}

const pointerTile = (p: { x: number; y: number }): TilePos => ({ x: Math.floor(p.x), y: Math.floor(p.y) });

/** Helps a hedgehog or uses the tool on the first tile, if that is still to be done. */
function buildFirst(g: Gesture): void {
  if (!g.waiting) return;
  g.waiting = false;
  if (careFor(g)) g.building = false; // and it builds nothing on the way
  else g.built = applyTool(g.tile.x, g.tile.y);
}

// One path for mouse, pen and finger. A gesture is known by its pointerId, not by isPrimary: that is the
// first finger on the whole page, which may be the thumb that holds the phone.
/** Each view has a canvas of its own: see ViewSwitch. */
function listenTo(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.pointerType === 'touch') {
      fingers.add(e.pointerId);
      // Two fingers on the garden zoom.
      if (fingers.size > 1) {
        clearPointer();
        return;
      }
    }
    gesture = null;
    setPointer(e); // a finger sends no move before it touches
    gesture = {
      id: e.pointerId,
      building: isDay() && tool !== 'inspect',
      tile: pointerTile(pointer!),
      from: pointer!,
      waiting: true,
      built: false,
      hog: actorAt(pointer!.x, pointer!.y),
      sick: sickAt(pointer!.x, pointer!.y),
    };
    if (!pointer!.touch) buildFirst(gesture);
    updateHover();
  });
  canvas.addEventListener('pointermove', (e) => {
    // Without a gesture, a mouse or pen still points at things; a finger doesn't.
    if (gesture ? gesture.id !== e.pointerId : e.pointerType === 'touch') return;
    setPointer(e);
    // While another mouse button is held, releasing the left one sends no pointerup.
    if (gesture && !(e.buttons & 1)) gesture = null;
    if (gesture && !gesture.building) {
      const { vx, vy } = gesture.from;
      if (Math.hypot(pointer!.vx - vx, pointer!.vy - vy) > TAP_SLIP) gesture.waiting = false; // no longer a tap
    } else if (gesture) {
      const to = pointerTile(pointer!);
      const path = tilesBetween(gesture.tile, to);
      if (path.length) buildFirst(gesture);
      if (gesture.building) for (const t of path) gesture.built = applyTool(t.x, t.y);
      gesture.tile = to;
    }
    updateHover();
  });
  // A finger always "leaves" when it is lifted; what remains visible then is decided in pointerup.
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch') clearPointer();
  });
}
// The browser took over the gesture, to scroll or to zoom.
window.addEventListener('pointercancel', (e) => {
  fingers.delete(e.pointerId);
  if (gesture?.id === e.pointerId) clearPointer();
});
window.addEventListener('pointerup', (e) => {
  fingers.delete(e.pointerId);
  if (gesture?.id !== e.pointerId) return;
  buildFirst(gesture);
  // Chosen on release, so that scrolling the page across the garden doesn't change who is followed.
  if (night) {
    const id = gesture.hog?.rec.id;
    select(id === undefined ? [] : [id]);
    if (id !== undefined) hogList.reveal(id, $('side'));
  }
  // After building, the marked tile goes with the finger. After a tap to look, the tooltip stays.
  if (pointer?.touch && gesture.building) clearPointer();
  gesture = null;
});
// A tap anywhere else closes a tooltip that a finger left open.
window.addEventListener('pointerdown', (e) => {
  if (pointer?.touch && !gesture && e.target !== renderer.canvas) clearPointer();
});

$('startNightBtn').addEventListener('click', startNight);
$('skipBtn').addEventListener('click', () => setSpeed(200));
$('modalOk').addEventListener('click', () => {
  $('modal').hidden = true;
  openReport = openSpring = openPlaque = null;
});
$('skipWinterBtn').addEventListener('click', finishWinter);
// Hides the browser's own bars. iPhones can't do this for a page.
$('fullBtn').hidden = !document.fullscreenEnabled;
$('fullBtn').addEventListener('click', () => {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  change.catch(() => {}); // refused by the browser: the game simply stays as it is
});

function refreshSoundButton(): void {
  const btn = $('soundBtn');
  const m = tr().page;
  btn.setAttribute('aria-pressed', String(sound.on));
  btn.setAttribute('aria-label', m.sound);
  btn.title = sound.on ? m.soundOff : m.soundOn;
}
$('soundBtn').addEventListener('click', () => {
  sound.toggle();
  refreshSoundButton();
});

/** The button names the view that it leads to. */
function refreshViewButton(): void {
  const btn = $('viewBtn');
  const m = tr().page;
  btn.textContent = renderer.is3d ? '2D' : '3D';
  btn.title = renderer.is3d ? m.showFlat : m.show3d;
  btn.setAttribute('aria-label', btn.title);
}

/** Works at any time, also during a night: the views only look at the game. */
async function changeView(): Promise<void> {
  const btn = $('viewBtn');
  if (btn.hasAttribute('aria-busy')) return; // still loading
  btn.setAttribute('aria-busy', 'true');
  const changed = await renderer.change();
  btn.removeAttribute('aria-busy');
  $('viewWarning').hidden = changed;
  if (!changed) return;
  clearPointer(); // it belongs to the canvas that is gone
  refreshViewButton();
}
$('viewBtn').addEventListener('click', () => void changeView());
$('viewWarning').addEventListener('click', () => {
  $('viewWarning').hidden = true;
});

/** Continues with another garden, or with the same one as it was last saved. A running night is lost. */
function playGarden(next: OpenGarden): void {
  ({ id: gardenId, game } = next);
  leaveNight();
  guests = new Guests();
  dayMowers = new DayMowers();
  $('modal').hidden = true;
  openReport = openSpring = openPlaque = null;
  clearPointer();
  renderer.dirty = true;
  renderer.clearSparkles();
  if (!game.log.length) {
    log(msg('freshGarden', {}));
    log(msg('dangers', {}));
  }
  persist();
  renderLog();
  refreshAll();
}
setupGardens({
  current: () => gardenId,
  atNight: () => night !== null,
  unsaved: () => (saved ? null : latest),
  saveAgain,
  play: playGarden,
});
setupAbout();
/** Whether a window lies over the game. A running night pauses then. */
const windowOpen = (): boolean => gardensOpen() || aboutOpen();
$('gardensBtn').addEventListener('click', () => {
  $('saveWarning').hidden = true;
});
$('saveWarning').addEventListener('click', () => $('gardensBtn').click());
// The browser asks before the page is closed.
window.addEventListener('beforeunload', (e) => {
  if (!saved) e.preventDefault();
});
$('gardensBtn').hidden = demo !== null; // the demo never touches the player's saves

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !windowOpen()) {
    tool = 'inspect';
    refreshTools();
  }
});

// Debugging on the dev server; the production build drops it. D shows or hides the debug view (?debug
// starts with it), T a window with a table, P pauses and plays on, N pauses and runs a single step of the simulation, C calls a cat, B a blackbird,
// M a cat that rides on the mower (by day).
if (import.meta.env.DEV) {
  const toggleDebug = () => {
    renderer.debug = renderer.debug ? null : drawDebug;
  };
  if (new URLSearchParams(location.search).has('debug')) toggleDebug();
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || windowOpen()) return;
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (winter && 'cbm'.includes(key)) return;
    if (key === 'd') toggleDebug();
    else if (key === 't') toggleDebugTable();
    else if (key === 'p') frozen = !frozen;
    else if (key === 'c') guests.call('cat');
    else if (key === 'b') guests.call('blackbird');
    else if (key === 'm' && !night && dayMowers.list.length) guests.callRider(dayMowers.list[0]);
    else if (key === 'n' && night) {
      frozen = true;
      acc = STEP; // frame() runs it
      uiTimer = 0;
    }
  });
}

// ---------------------------------------------------------------- language

/** Redraw every text after the language changed (and once at start-up). */
function applyLanguage(): void {
  translatePage();
  $('fullBtn').title = tr().page.fullscreen;
  refreshSoundButton();
  refreshViewButton();
  describeSaved();
  setNamePool(tr().hogNames);
  buildTools();
  renderLog();
  refreshAll();
  refreshSelected();
  updateHover();
  refreshWinter();
  if (openReport) showReport(openReport);
  if (openSpring) showSpring(openSpring);
  if (openPlaque !== null) showPlaque(openPlaque);
}

const langSelect = $<HTMLSelectElement>('langSelect');
for (const l of LANGS) langSelect.add(new Option(langName(l), l));
langSelect.value = getLang();
langSelect.addEventListener('change', () => setLang(langSelect.value as Lang));
onLangChange(applyLanguage);

// ---------------------------------------------------------------- loop

let last = performance.now();
let uiTimer = 0;
/** Animation time of the demo's still picture, in seconds. */
const FROZEN_TIME = 10;

// oxlint-disable-next-line complexity
function frame(now: number): void {
  requestAnimationFrame(frame);
  // After a change of the garden or of the canvas size at once: until then the canvas may be empty.
  if (!renderer.dirty && !frameDue(now - last, document.hasFocus())) return;
  const dt = frozen ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  if (night && !windowOpen()) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= STEP && steps < 4000) {
      night.update(STEP);
      guests.update(
        game.garden,
        STEP,
        { phase: night.phase, month: monthIndex(game), hedgehogs: night.actors.filter(isOut) },
        night.mowers,
      );
      acc -= STEP;
      steps++;
      if (night.done) break;
    }
    if (night.done) finishNight();
    uiTimer -= dt;
    if (night && uiTimer <= 0) {
      uiTimer = 0.25;
      $('nightBar').style.width = `${night.phase * 100}%`;
      refreshHogs();
      refreshSelected();
      updateHover();
    }
  } else if (winter) {
    if (!windowOpen() && $('modal').hidden) acc += dt;
    for (; acc >= STEP && !winter.done; acc -= STEP) winter.update(STEP);
    if (winter.done) finishWinter();
    else if ((uiTimer -= dt) <= 0) {
      uiTimer = 0.25;
      refreshWinter();
      updateHover();
    }
  } else if (!night && !windowOpen()) {
    dayMowers.update(
      game.garden,
      dt,
      sickByDay(game).map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })),
    );
    guests.update(game.garden, dt, null, dayMowers.list);
    uiTimer -= dt;
    if (uiTimer <= 0) {
      uiTimer = 0.25;
      if (pointer) updateHover(); // a guest or mower may move under a mouse that stands still
    }
  }
  // Behind a window the game stands still, and so does its picture.
  if (renderer.dirty || !windowOpen()) {
    renderer.draw(
      game,
      night,
      winter,
      guests.list,
      mowersOut(),
      isDay() ? sickByDay(game) : [],
      hover,
      selected,
      frozen ? FROZEN_TIME : now / 1000,
    );
    if (import.meta.env.DEV) updateDebugTable(game, night);
  }
  sound.update({
    game,
    night,
    guests: guests.list,
    rockets: winter?.rockets ?? [],
    speed,
    paused: frozen || windowOpen(),
  });
}

installIcons();
applyLanguage();
if (!game.log.length) {
  log(msg('welcome', {}));
  log(msg('tip', {}));
  log(msg('dangers', {}));
}
persist(); // shows at once if nothing can be saved
refreshAll();
if (demo && demo.winter !== null) showDemoWinter(demo.seed, demo.winter);
else if (demo && demo.night !== null) showDemoNight(demo.seed, demo.night);
requestAnimationFrame(frame);
if (open3d || renderer.wants3d()) void changeView();
