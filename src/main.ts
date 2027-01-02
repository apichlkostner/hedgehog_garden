// Puts the page together: the parts in ui/, the change between day, night and winter, the buttons, the language and the debug keys.
import './style.css';
import { $, windowOpen } from './ui/dom';
import { setupAbout } from './ui/about-window';
import { setupHelp } from './ui/help-window';
import { setupTour, startTour } from './ui/tour';
import { drawDebug, toggleDebugTable, updateDebugTable } from './dev/debug';
import { demoGame, demoGuests, demoSleepers, openDemo, withSeed } from './dev/demo';
import { gameDate, preyActivity } from './sim/calendar';
import { endNight } from './sim/game';
import { openAlbum, setupAlbum } from './ui/album-window';
import { setupGardens } from './ui/gardens-window';
import { Autosave } from './ui/autosave';
import { GameLog } from './ui/game-log';
import { GardenInput } from './ui/garden-input';
import { Gardening } from './ui/gardening';
import { Guests } from './sim/guests';
import { MainLoop } from './ui/main-loop';
import { Pointing } from './ui/pointing';
import { ReportWindow } from './ui/report-window';
import { Session } from './ui/session';
import { SidePanel } from './ui/side-panel';
import { Toolbox } from './ui/toolbox';
import { setNamePool } from './model/hedgehog';
import { type Lang, LANGS, getLang, langName, onLangChange, setLang, tr, translatePage } from './lang/i18n';
import { installIcons } from './art/icons';
import { msg } from './model/messages';
import { DayMowers } from './sim/mower';
import { Night, STEP } from './sim/night';
import { ViewSwitch } from './ui/view-switch';
import { type OpenGarden, openCurrent, readList } from './sim/saves';
import { Sound } from './sound/sound';
import { type Sleeper, WINTER_LENGTH, Winter } from './sim/winter';

/** Demo mode for graphics checks. The production build drops it. */
const demo = import.meta.env.DEV ? openDemo(location.search) : null;
/** `?3d` opens the view in three dimensions, whatever the player has chosen. Only on the dev server. */
const open3d = import.meta.env.DEV && new URLSearchParams(location.search).has('3d');

/** Nobody has played in this browser yet. Read before openCurrent(), which adds the first garden. */
const isFirstVisit = !demo && !readList().gardens.length;
/** The garden being played, and its id in the list of saved ones. The demo has none. */
const opened: OpenGarden = demo ? { id: null, game: demoGame(demo) } : openCurrent();
const session = new Session(opened.game);
session.frozen = demo !== null;
if (demo?.guests) session.guests.list = demoGuests(demo.night);

const canvas = $<HTMLCanvasElement>('canvas');
const renderer = new ViewSwitch(canvas, (added) => input.listenTo(added), !demo && !open3d);
renderer.snowed = demo?.month === 12;
const sound = new Sound();
const autosave = new Autosave(session, opened.id, !demo);
const log = new GameLog(session);
const toolbox = new Toolbox(session);
const panel = new SidePanel(session, toolbox);
const report = new ReportWindow(session);
const pointing = new Pointing(session, toolbox, renderer);
const gardening = new Gardening(session, toolbox, log, renderer, {
  changed() {
    autosave.persist();
    panel.refreshAll();
  },
  stillBuilding: () => pointing.gesture !== null,
  reportOpen: () => report.isOpen,
  showPlaque: (coins) => report.showPlaque(coins),
});
const input = new GardenInput(session, toolbox, gardening, pointing, panel, renderer);
input.listenTo(canvas);

// ---------------------------------------------------------------- phases

function startNight(): void {
  if (!session.isDay()) return;
  const { game } = session;
  session.frozen = false;
  session.dayMowers = new DayMowers(); // they set out again in the morning
  session.night = new Night(game, (message) => log.write(message), preyActivity(game));
  session.selected = new Set();
  log.write(msg('dusk', { date: gameDate(game) }));
  if (!session.night.actors.length) log.write(msg('quiet', {}));
  panel.buildSpeedButtons();
  panel.refreshAll();
}

/** Drops all state of a running night or winter. */
function leaveNight(): void {
  session.leaveNight();
  pointing.gesture = null; // a finger still down must not build when it is lifted by day
}

function finishNight(): void {
  const night = session.night!;
  leaveNight();
  renderer.snowed = false; // the demo's winter ends when it is played on
  const result = endNight(session.game, night);
  for (const line of result.lines) log.write(line);
  log.write(msg('morning', { coins: result.coins }));
  if (result.forecast) log.write(result.forecast);
  renderer.dirty = true; // the feeders are dirtier now
  autosave.persist();
  // Already behind the report, so that April doesn't show for a moment.
  if (result.seasonEnd) startWinter(result.seasonEnd.asleep);
  panel.refreshAll();
  pointing.update(); // the insects have grown back since the night's last tooltip
  report.showReport(result);
}

/** It runs as soon as no window lies over it. */
function startWinter(sleepers: readonly Sleeper[]): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  session.winter = new Winter(session.game.garden, sleepers, calm);
  session.guests = new Guests();
  panel.refreshWinter();
}

/** At its end, or when the player skips it. */
function finishWinter(): void {
  if (!session.winter) return;
  const { sleepers } = session.winter;
  leaveNight();
  session.dayMowers = new DayMowers();
  panel.refreshAll();
  pointing.update();
  report.showSpring(sleepers);
}

/** Continues with another garden, or with the same one as it was last saved. A running night is lost. */
function playGarden({ id, game }: OpenGarden): void {
  autosave.changeTo(id);
  session.game = game;
  leaveNight();
  session.guests = new Guests();
  session.dayMowers = new DayMowers();
  report.close();
  pointing.clear();
  renderer.dirty = true;
  renderer.clearSparkles();
  if (!game.log.length) {
    log.write(msg('freshGarden', {}));
    log.write(msg('dangers', {}));
  }
  autosave.persist();
  log.render();
  panel.refreshAll();
}

/** Demo: play the winter up to the given fraction of it, then pause. */
function showDemoWinter(seed: number, until: number): void {
  withSeed(seed, () => {
    startWinter(demoSleepers);
    const steps = Math.floor((until * WINTER_LENGTH) / STEP);
    for (let i = 0; i < steps; i++) session.winter!.update(STEP);
  });
  panel.refreshWinter();
  panel.refreshAll();
}

/** Demo: play the night up to the given fraction of it, then pause. */
function showDemoNight(seed: number, until: number): void {
  withSeed(seed, () => {
    startNight();
    // Rounded down, so that a value just below 1 does not end the night.
    const steps = Math.floor((until * session.night!.duration) / STEP);
    for (let i = 0; i < steps; i++) session.night!.update(STEP);
  });
  session.frozen = true;
  panel.refreshPause();
}

// ---------------------------------------------------------------- buttons

/** Skips a night: it is over within a few frames. */
const SKIP_SPEED = 200;

$('startNightBtn').addEventListener('click', startNight);
for (const id of ['pauseBtn', 'pauseWinterBtn']) $(id).addEventListener('click', () => panel.togglePause());
$('skipBtn').addEventListener('click', () => panel.setSpeed(SKIP_SPEED));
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
  const button = $('soundBtn');
  const text = tr().page;
  button.setAttribute('aria-pressed', String(sound.on));
  button.setAttribute('aria-label', text.sound);
  button.title = sound.on ? text.soundOff : text.soundOn;
}
$('soundBtn').addEventListener('click', () => {
  sound.toggle();
  refreshSoundButton();
});

/** The button names the view that it leads to. */
function refreshViewButton(): void {
  const button = $('viewBtn');
  const text = tr().page;
  button.textContent = renderer.is3d ? '2D' : '3D';
  button.title = renderer.is3d ? text.showFlat : text.show3d;
  button.setAttribute('aria-label', button.title);
}

/** Works at any time, also during a night: the views only look at the game. */
async function changeView(): Promise<void> {
  const button = $('viewBtn');
  if (button.hasAttribute('aria-busy')) return; // still loading
  button.setAttribute('aria-busy', 'true');
  const changed = await renderer.change();
  button.removeAttribute('aria-busy');
  $('viewWarning').hidden = changed;
  if (!changed) return;
  pointing.clear(); // it belongs to the canvas that is gone
  refreshViewButton();
}
$('viewBtn').addEventListener('click', () => void changeView());
$('viewWarning').addEventListener('click', () => {
  $('viewWarning').hidden = true;
});

setupGardens({
  current: () => autosave.currentId,
  atNight: () => session.night !== null,
  unsaved: () => autosave.unsaved,
  saveAgain: () => autosave.saveAgain(),
  play: playGarden,
});
setupAlbum(() => session.game);
setupAbout();
setupHelp({ isDay: () => session.isDay(), startTour });
setupTour();
$('gardensBtn').addEventListener('click', () => {
  $('saveWarning').hidden = true;
});
$('saveWarning').addEventListener('click', () => $('gardensBtn').click());
// The browser asks before the page is closed.
window.addEventListener('beforeunload', (e) => {
  if (autosave.unsaved) e.preventDefault();
});
$('gardensBtn').hidden = demo !== null; // the demo never touches the player's saves

/** Whether a key is meant for the game, and not for a shortcut of the browser, a text field or a window over the game. */
function isForGame(e: KeyboardEvent): boolean {
  const isShortcut = e.ctrlKey || e.metaKey || e.altKey;
  const isTyping = e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement;
  return !isShortcut && !isTyping && !windowOpen() && !report.isOpen;
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !windowOpen()) {
    if (report.isOpen) report.close();
    else toolbox.choose('inspect');
  }
  if (e.key.toLowerCase() === 'p' && !e.repeat && isForGame(e)) panel.togglePause();
});

// ---------------------------------------------------------------- language

/** Redraw every text after the language changed (and once at start-up). */
function applyLanguage(): void {
  translatePage();
  $('fullBtn').title = tr().page.fullscreen;
  $('helpBtn').title = tr().page.help;
  $('helpBtn').setAttribute('aria-label', tr().page.help);
  refreshSoundButton();
  refreshViewButton();
  autosave.describeSaved();
  setNamePool(tr().hogNames);
  toolbox.build();
  log.render();
  panel.refreshAll();
  panel.refreshSelected();
  pointing.update();
  panel.refreshWinter();
  report.redraw();
}

const langSelect = $<HTMLSelectElement>('langSelect');
for (const lang of LANGS) langSelect.add(new Option(langName(lang), lang));
langSelect.value = getLang();
langSelect.addEventListener('change', () => setLang(langSelect.value as Lang));
onLangChange(applyLanguage);

// ---------------------------------------------------------------- loop

const loop = new MainLoop(session, renderer, panel, pointing, report, sound, {
  finishNight,
  finishWinter,
  drawn() {
    if (import.meta.env.DEV) updateDebugTable(session.game, session.night);
  },
});

/** What the debug keys do. */
const DEBUG_KEYS: Readonly<Record<string, () => void>> = {
  /** Shows or hides the debug view. */
  d: toggleDebug,
  /** Opens or closes a window with a table. */
  t: toggleDebugTable,
  /** By day, stops and starts the animals: the demo opens with a still picture. At night P pauses for every player. */
  p() {
    if (session.isDay()) session.frozen = !session.frozen;
  },
  /** Pauses, and runs a single step of the simulation. */
  n() {
    if (!session.night) return;
    loop.singleStep();
    panel.refreshPause();
  },
  /** Calls a cat, a blackbird, a squirrel (German: Eichhörnchen), or sparrows. */
  c() {
    if (!session.winter) session.guests.call('cat');
  },
  b() {
    if (!session.winter) session.guests.call('blackbird');
  },
  e() {
    if (!session.winter) session.guests.call('squirrel');
  },
  s() {
    if (!session.winter) session.guests.call('sparrow');
  },
  /** By day, calls a cat that rides on the mower. */
  m() {
    const [mower] = session.dayMowers.list;
    if (session.isDay() && mower) session.guests.callRider(mower);
  },
};

function toggleDebug(): void {
  renderer.debug = renderer.debug ? null : drawDebug;
}

function pressDebugKey(e: KeyboardEvent): void {
  if (isForGame(e)) DEBUG_KEYS[e.key.toLowerCase()]?.();
}

// Only on the dev server; the production build drops it. `?debug` starts with the debug view.
if (import.meta.env.DEV) {
  if (new URLSearchParams(location.search).has('debug')) toggleDebug();
  window.addEventListener('keydown', pressDebugKey);
}

installIcons();
applyLanguage();
if (!session.game.log.length) {
  log.write(msg('welcome', {}));
  log.write(msg('tip', {}));
  log.write(msg('dangers', {}));
}
autosave.persist(); // shows at once if nothing can be saved
panel.refreshAll();
if (demo && demo.winter !== null) showDemoWinter(demo.seed, demo.winter);
else if (demo && demo.night !== null) showDemoNight(demo.seed, demo.night);
if (demo?.album) openAlbum();
loop.start();
if (open3d || renderer.wants3d()) void changeView();
// Where nothing can be saved, every visit looks like the first one. The help still leads to the tour.
if (isFirstVisit && opened.id !== null) startTour();
