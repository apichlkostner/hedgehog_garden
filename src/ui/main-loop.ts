// The main loop: it runs the night, the winter or the animals by day, draws the garden and plays the sound.
import { windowOpen } from './dom';
import type { GardenView } from '../art/view';
import type { Pointing } from './pointing';
import type { ReportWindow } from './report-window';
import { type Night, STEP } from '../sim/night';
import type { Session } from './session';
import type { SidePanel } from './side-panel';
import type { Sound } from '../sound/sound';
import type { Winter } from '../sim/winter';
import { frameDue } from './pace';
import { isOut } from '../sim/actor';
import { monthIndex } from '../sim/calendar';
import { lyingAt, sickByDay } from '../sim/illness';

/** What the loop needs from the rest of the page. */
export interface LoopHost {
  finishNight(): void;
  finishWinter(): void;
  /** After every picture. */
  drawn(): void;
}

/** Animation time at the start, in seconds, and so of the demo's still picture. */
const FIRST_TIME = 10;
/** The most that the game goes on with one frame, in seconds. After a longer pause, as in a hidden tab, the rest is lost. */
const LONGEST_FRAME = 0.1;
/** The most steps of a night in one frame, so that skipping one doesn't block the page. */
const MOST_STEPS = 4000;
/** Seconds from one refresh of the panels to the next. */
const REFRESH_EVERY = 0.25;

export class MainLoop {
  private last = performance.now();
  /** Animation time in seconds. It stands still while the game is paused, and so does the picture. */
  private time = FIRST_TIME;
  /** Seconds until the panels are refreshed. */
  private untilRefresh = 0;

  constructor(
    private readonly session: Session,
    private readonly view: GardenView,
    private readonly panel: SidePanel,
    private readonly pointing: Pointing,
    private readonly report: ReportWindow,
    private readonly sound: Sound,
    private readonly host: LoopHost,
  ) {}

  start(): void {
    requestAnimationFrame(this.frame);
  }

  /** Pauses, and runs a single step of the night with the next frame. */
  singleStep(): void {
    this.session.frozen = true;
    this.session.timeToPlay = STEP;
    this.untilRefresh = 0;
  }

  private readonly frame = (now: number): void => {
    const { session, view } = this;
    requestAnimationFrame(this.frame);
    // After a change of the garden or of the canvas size at once: until then the canvas may be empty.
    if (!view.dirty && !frameDue(now - this.last, document.hasFocus())) return;
    const elapsed = Math.min(LONGEST_FRAME, (now - this.last) / 1000);
    this.last = now;
    const seconds = session.frozen ? 0 : elapsed;
    this.time += seconds;
    this.playOn(seconds);
    if (session.frozen) this.refreshPointing(elapsed);
    // Behind a window the game stands still, and so does its picture.
    if (view.dirty || !windowOpen()) this.draw();
    this.playSound();
  };

  /** Lets the game go on by so many seconds. */
  private playOn(seconds: number): void {
    const { night, winter } = this.session;
    if (windowOpen() && !winter) return; // playWinter() looks for itself
    this.untilRefresh -= seconds;
    if (winter) this.playWinter(winter, seconds);
    else if (night) this.playNight(night, seconds);
    else this.playDay(seconds);
  }

  private playNight(night: Night, seconds: number): void {
    const { session } = this;
    session.timeToPlay += seconds * session.speed;
    for (let steps = 0; steps < MOST_STEPS && session.timeToPlay >= STEP && !night.done; steps++) {
      this.stepNight(night);
      session.timeToPlay -= STEP;
    }
    if (night.done) {
      this.host.finishNight();
      return;
    }
    if (!this.refreshDue()) return;
    this.panel.refreshNight();
    this.pointing.update();
  }

  private stepNight(night: Night): void {
    const { game, guests } = this.session;
    night.update(STEP);
    const view = { phase: night.phase, month: monthIndex(game), hedgehogs: night.actors.filter(isOut) };
    guests.update(game.garden, STEP, view, night.mowers);
  }

  /** It waits until all windows are closed, also the one with the report. */
  private playWinter(winter: Winter, seconds: number): void {
    const { session } = this;
    if (!windowOpen() && !this.report.isOpen) session.timeToPlay += seconds;
    for (; session.timeToPlay >= STEP && !winter.done; session.timeToPlay -= STEP) winter.update(STEP);
    if (winter.done) {
      this.host.finishWinter();
      return;
    }
    if (!this.refreshDue()) return;
    this.panel.refreshWinter();
    this.pointing.update();
  }

  /** By day only the guests and the mowers move. */
  private playDay(seconds: number): void {
    const { game, guests, dayMowers } = this.session;
    dayMowers.update(game.garden, seconds, sickByDay(game).map(lyingAt));
    guests.update(game.garden, seconds, null, dayMowers.list);
    if (!this.refreshDue()) return;
    if (this.pointing.pointer) this.pointing.update(); // one of them may move under a mouse that stands still
  }

  /** While the game is paused, the camera can still move under a mouse that stands still. */
  private refreshPointing(seconds: number): void {
    if (windowOpen()) return;
    this.untilRefresh -= seconds;
    if (this.pointing.pointer && this.refreshDue()) this.pointing.update();
  }

  /** Whether the panels and the tooltip are to be brought up to date: a few times per second is enough. */
  private refreshDue(): boolean {
    if (this.untilRefresh > 0) return false;
    this.untilRefresh = REFRESH_EVERY;
    return true;
  }

  private draw(): void {
    const { session, pointing, time } = this;
    const { game, night, winter, guests, selected } = session;
    this.view.draw({
      game,
      night,
      winter,
      guests: guests.list,
      mowers: session.mowersOut(),
      sick: session.isDay() ? sickByDay(game) : [],
      hover: pointing.hover,
      selected,
      time,
    });
    this.host.drawn();
  }

  private playSound(): void {
    const { game, night, winter, guests, speed, frozen } = this.session;
    this.sound.update({
      game,
      night,
      guests: guests.list,
      rockets: winter?.rockets ?? [],
      speed,
      paused: frozen || windowOpen(),
    });
  }
}
