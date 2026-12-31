// The main loop: it runs the night, the winter or the animals by day, draws the garden and plays the sound.
import { windowOpen } from './dom';
import type { GardenView } from '../art/view';
import type { Pointing } from './pointing';
import type { ReportWindow } from './report-window';
import { STEP } from '../sim/night';
import type { Session } from './session';
import type { SidePanel } from './side-panel';
import type { Sound } from '../sound/sound';
import { frameDue } from './pace';
import { isOut } from '../sim/actor';
import { monthIndex } from '../sim/calendar';
import { sickByDay } from '../sim/illness';

/** What the loop needs from the rest of the page. */
export interface LoopHost {
  finishNight(): void;
  finishWinter(): void;
  /** After every picture. */
  drawn(): void;
}

/** Animation time of the demo's still picture, in seconds. */
const FROZEN_TIME = 10;

export class MainLoop {
  private last = performance.now();
  private uiTimer = 0;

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
    this.session.acc = STEP;
    this.uiTimer = 0;
  }

  // oxlint-disable-next-line complexity
  private frame = (now: number): void => {
    const { session, view, panel, pointing } = this;
    requestAnimationFrame(this.frame);
    // After a change of the garden or of the canvas size at once: until then the canvas may be empty.
    if (!view.dirty && !frameDue(now - this.last, document.hasFocus())) return;
    const dt = session.frozen ? 0 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { game, night, winter, guests } = session;
    if (night && !windowOpen()) {
      session.acc += dt * session.speed;
      let steps = 0;
      while (session.acc >= STEP && steps < 4000) {
        night.update(STEP);
        guests.update(
          game.garden,
          STEP,
          { phase: night.phase, month: monthIndex(game), hedgehogs: night.actors.filter(isOut) },
          night.mowers,
        );
        session.acc -= STEP;
        steps++;
        if (night.done) break;
      }
      if (night.done) this.host.finishNight();
      this.uiTimer -= dt;
      if (session.night && this.uiTimer <= 0) {
        this.uiTimer = 0.25;
        panel.refreshNight();
        pointing.update();
      }
    } else if (winter) {
      if (!windowOpen() && !this.report.isOpen) session.acc += dt;
      for (; session.acc >= STEP && !winter.done; session.acc -= STEP) winter.update(STEP);
      if (winter.done) this.host.finishWinter();
      else if ((this.uiTimer -= dt) <= 0) {
        this.uiTimer = 0.25;
        panel.refreshWinter();
        pointing.update();
      }
    } else if (!night && !windowOpen()) {
      session.dayMowers.update(
        game.garden,
        dt,
        sickByDay(game).map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })),
      );
      guests.update(game.garden, dt, null, session.dayMowers.list);
      this.uiTimer -= dt;
      if (this.uiTimer <= 0) {
        this.uiTimer = 0.25;
        if (pointing.pointer) pointing.update(); // a guest or mower may move under a mouse that stands still
      }
    }
    // Behind a window the game stands still, and so does its picture.
    if (view.dirty || !windowOpen()) {
      view.draw(
        game,
        session.night,
        session.winter,
        session.guests.list,
        session.mowersOut(),
        session.isDay() ? sickByDay(game) : [],
        pointing.hover,
        session.selected,
        session.frozen ? FROZEN_TIME : now / 1000,
      );
      this.host.drawn();
    }
    this.sound.update({
      game,
      night: session.night,
      guests: session.guests.list,
      rockets: session.winter?.rockets ?? [],
      speed: session.speed,
      paused: session.frozen || windowOpen(),
    });
  };
}
