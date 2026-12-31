// The window that says what has happened: the morning report, the spring after the winter, and the plaque for a safe house.
import { $ } from './dom';
import type { HogWeight, SeasonSummary } from '../sim/season-end';
import type { NightReport } from '../sim/game';
import type { Session } from './session';
import type { Sleeper } from '../sim/winter';
import { drawPlaque } from '../art/house-art';
import { icon } from '../art/icons';
import { messageHtml } from './message-html';
import { tr } from '../lang/i18n';

/** The picture of the plaque in pixels of the page, as in style.css, and how much larger the plaque is than in the garden. */
const PLAQUE_WIDTH = 220;
const PLAQUE_HEIGHT = 150;
const PLAQUE_SIZE = 10;

export class ReportWindow {
  /** Shows the open window once more, in the language that is chosen by then. Null while it is closed. */
  private showAgain: (() => void) | null = null;

  constructor(private readonly session: Session) {
    $('modalOk').addEventListener('click', () => this.close());
  }

  get isOpen(): boolean {
    return !$('modal').hidden;
  }

  close(): void {
    $('modal').hidden = true;
    this.showAgain = null;
  }

  /** After a change of the language. */
  redraw(): void {
    this.showAgain?.();
  }

  /** `button`: the text of the button that closes it. */
  private open(html: string, button: string, showAgain: () => void): void {
    this.showAgain = showAgain;
    $('modalBody').innerHTML = html;
    $('modalOk').textContent = button;
    $('modal').hidden = false;
  }

  /** After the winter: who woke up. */
  showSpring(sleepers: readonly Sleeper[]): void {
    const text = tr().winter;
    const names = sleepers.map(({ name }) => name).join(', ');
    let html = `<h2>${icon('sprout')} ${text.spring}</h2>`;
    if (sleepers.length) html += `<p>${text.awake({ names })}</p>`;
    html += `<p>${text.newYear({ year: this.session.game.year })}</p>`;
    this.open(html, tr().page.goodMorning, () => this.showSpring(sleepers));
  }

  /** The plaque in large, together with the reward. If a pond had no ramp then, the plaque goes up later without this window. */
  showPlaque(coins: number): void {
    const text = tr().plaque;
    const heading = `<h2>${icon('plaque')} ${text.title}</h2>`;
    const html = `${heading}<p>${text.text}</p><p>${text.coins({ coins })}</p>`;
    this.open(html, text.ok, () => this.showPlaque(coins));
    $('modalBody').querySelector('h2')!.after(plaquePicture()); // the heading above
  }

  /** The morning report, after the season's last night with its result. */
  showReport(report: NightReport): void {
    const { seasonEnd, forecast } = report;
    const text = tr().report;
    let html = `<h2>${text.title({ night: report.night })}</h2>`;
    html += report.visitors.length ? visitorTable(report.visitors) : `<p>${text.noVisitors}</p>`;
    html += report.lines.map((line) => `<p>${messageHtml(line)}</p>`).join('');
    html += `<p>${text.earned({ coins: report.coins })}</p>`;
    if (forecast) html += `<p>${messageHtml(forecast)}</p>`;
    if (seasonEnd) html += seasonHtml(seasonEnd);
    const button = seasonEnd ? tr().winter.enter : tr().page.goodMorning;
    this.open(html, button, () => this.showReport(report));
  }
}

function plaquePicture(): HTMLCanvasElement {
  const picture = document.createElement('canvas');
  const scale = Math.max(2, devicePixelRatio);
  picture.className = 'plaque';
  picture.width = PLAQUE_WIDTH * scale;
  picture.height = PLAQUE_HEIGHT * scale;
  drawPlaque(picture.getContext('2d')!, picture.width / 2, picture.height / 2, PLAQUE_SIZE * scale);
  return picture;
}

/** What each hedgehog ate and drank, and its weight. */
function visitorTable(visitors: NightReport['visitors']): string {
  const text = tr().report;
  const headings = [text.hedgehog, text.bugs, text.meals, text.water, text.weight];
  const rows = visitors.map((visitor) => {
    const { name, weight, delta } = visitor;
    const gained = delta >= 0;
    const change = `<span class="${gained ? 'pos' : 'neg'}">(${gained ? '+' : ''}${delta})</span>`;
    const cells = [
      visitor.hoglet ? `${icon('hoglet', tr().hogs.hoglet)} ${name}` : name,
      visitor.ate,
      visitor.bowls,
      visitor.drank ? icon('drop', text.water) : '–',
      `${weight} g ${change}`,
    ];
    return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
  });
  return `<table><tr>${headings.map((heading) => `<th>${heading}</th>`).join('')}</tr>${rows.join('')}</table>`;
}

/** The result of a season: who is ready for the winter, who spends it at the centre, who leaves, and who sleeps in the garden. */
function seasonHtml({ ready, wintering, leaving, asleep, bonus }: SeasonSummary): string {
  const text = tr().report;
  const lines = [ready.length ? text.ready({ names: weights(ready), bonus }) : text.noneReady];
  if (wintering.length) lines.push(text.wintering({ names: weights(wintering) }));
  if (leaving.length) lines.push(text.leaving({ names: weights(leaving) }));
  if (asleep.length) lines.push(text.asleep({ names: asleep.map(({ name }) => name).join(', ') }));
  return `<h2>${icon('snowflake')} ${text.winter}</h2>` + lines.map((line) => `<p>${line}</p>`).join('');
}

const weights = (hedgehogs: HogWeight[]): string =>
  hedgehogs.map((hedgehog) => `${hedgehog.name} (${tr().hogs.weight(hedgehog)})`).join(', ');
