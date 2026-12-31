// The window that says what has happened: the morning report, the spring after the winter, and the plaque for a safe house.
import { $ } from './dom';
import type { HogWeight } from '../sim/season-end';
import type { NightReport } from '../sim/game';
import type { Session } from './session';
import type { Sleeper } from '../sim/winter';
import { drawPlaque } from '../art/house-art';
import { icon } from '../art/icons';
import { messageHtml } from './message-html';
import { tr } from '../lang/i18n';

const weights = (hogs: HogWeight[]): string => hogs.map((h) => `${h.name} (${tr().hogs.weight(h)})`).join(', ');

export class ReportWindow {
  /** The morning report while its window is open, so it can be redrawn in another language. */
  private openReport: NightReport | null = null;
  /** The same for the window after the winter: who woke up. */
  private openSpring: readonly Sleeper[] | null = null;
  /** The same for the window about the plaque: the coins that came with it. */
  private openPlaque: number | null = null;

  constructor(private readonly session: Session) {
    $('modalOk').addEventListener('click', () => this.close());
  }

  get isOpen(): boolean {
    return !$('modal').hidden;
  }

  close(): void {
    $('modal').hidden = true;
    this.openReport = this.openSpring = this.openPlaque = null;
  }

  /** After a change of the language. */
  redraw(): void {
    if (this.openReport) this.showReport(this.openReport);
    if (this.openSpring) this.showSpring(this.openSpring);
    if (this.openPlaque !== null) this.showPlaque(this.openPlaque);
  }

  showSpring(sleepers: readonly Sleeper[]): void {
    const m = tr().winter;
    this.openSpring = sleepers;
    this.openReport = this.openPlaque = null;
    $('modalBody').innerHTML =
      `<h2>${icon('sprout')} ${m.spring}</h2>` +
      (sleepers.length ? `<p>${m.awake({ names: sleepers.map((s) => s.name).join(', ') })}</p>` : '') +
      `<p>${m.newYear({ year: this.session.game.year })}</p>`;
    $('modalOk').textContent = tr().page.goodMorning;
    $('modal').hidden = false;
  }

  /** The plaque in large, together with the reward. If a pond had no ramp then, the plaque goes up later without this window. */
  showPlaque(coins: number): void {
    const m = tr().plaque;
    this.openPlaque = coins;
    this.openReport = this.openSpring = null;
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

  showReport(rep: NightReport): void {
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
    this.openReport = rep;
    this.openSpring = this.openPlaque = null;
    $('modalBody').innerHTML = html;
    $('modalOk').textContent = rep.seasonEnd ? tr().winter.enter : tr().page.goodMorning;
    $('modal').hidden = false;
  }
}
