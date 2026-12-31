// The header and the panel beside the garden: date and coins, the dangers left, the hedgehogs, and the progress of a night or winter.
import { $ } from './dom';
import type { GameState } from '../model/types';
import { HogList, statusTonight } from './hog-list';
import type { Session } from './session';
import type { Toolbox } from './toolbox';
import { allDangers } from '../model/garden';
import { gameDate } from '../sim/calendar';
import { hogGroups } from '../model/hedgehog';
import { icon } from '../art/icons';
import { tr } from '../lang/i18n';

const dateLabel = (g: GameState): string =>
  [
    tr().date(gameDate(g)),
    `${icon('thermometer')} ${tr().temperature({ degrees: g.temperature })}`,
    ...(g.weather === 'mild' ? [] : [`${icon(g.weather)} ${tr().weather[g.weather]}`]),
  ].join(' · ');
const dateHint = (g: GameState): string =>
  tr().temperatureHint + (g.weather === 'mild' ? '' : `\n${tr().weatherHint[g.weather]}`);

export class SidePanel {
  private readonly hogList: HogList;

  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
  ) {
    // A click in the list marks these hedgehogs, or none if they are the marked ones already.
    this.hogList = new HogList($('hogList'), (ids) => {
      const { night, selected } = session;
      if (!night) return;
      this.select(ids.length === selected.size && ids.every((id) => selected.has(id)) ? [] : ids);
    });
  }

  refreshAll(): void {
    const { session } = this;
    this.refreshHeader();
    this.toolbox.refresh();
    this.refreshDangers();
    this.refreshHogs();
    $('dayPanel').hidden = !session.isDay();
    $('winterPanel').hidden = !session.winter;
    $('hogPanel').hidden = !!session.winter; // their weights are already those of the spring
    $('nightPanel').hidden = !session.night;
  }

  private refreshHeader(): void {
    const { winter, game } = this.session;
    $('date').innerHTML = winter ? `${icon('snowflake')} ${tr().winter.months[winter.month]}` : dateLabel(game);
    $('date').title = winter ? '' : dateHint(game);
    $('coins').innerHTML = `${icon('coin', tr().gardens.coins)} ${game.coins}`;
  }

  /** Says how many dangers there are, but not which: the player is to find them. */
  private refreshDangers(): void {
    const count = allDangers(this.session.game.garden);
    const open = count.done < count.total;
    $('dangers').hidden = !open;
    if (!open) return;
    $('dangerCount').innerHTML = `${icon('magnifier')} ${tr().dangerCount(count)}`;
    $('dangerBar').style.width = `${(count.done / count.total) * 100}%`;
  }

  /** Marks these hedgehogs, in the garden and in the list. */
  select(ids: number[]): void {
    this.session.selected = new Set(ids);
    this.refreshSelected();
    this.refreshHogs();
  }

  /** Scrolls to a hedgehog's card. */
  reveal(id: number): void {
    this.hogList.reveal(id, $('side'));
  }

  private refreshHogs(): void {
    const { game, night, selected } = this.session;
    this.hogList.refresh(game, night, selected);
  }

  refreshSelected(): void {
    const { game, night, selected } = this.session;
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

  /** What changes in the course of a night. */
  refreshNight(): void {
    const { night } = this.session;
    if (!night) return;
    $('nightBar').style.width = `${night.phase * 100}%`;
    this.refreshHogs();
    this.refreshSelected();
  }

  /** What changes in the course of a winter. */
  refreshWinter(): void {
    const { winter } = this.session;
    if (!winter) return;
    this.refreshHeader();
    $('winterBar').style.width = `${winter.progress * 100}%`;
    const note = tr().winter.notes[winter.note];
    if ($('winterNote').textContent !== note) $('winterNote').textContent = note; // once each, for screen readers
  }

  /** Choosing a speed also continues a night that the demo paused. */
  setSpeed(s: number): void {
    this.session.speed = s;
    this.session.frozen = false;
    this.buildSpeedButtons();
  }

  buildSpeedButtons(): void {
    const el = $('speedBtns');
    el.innerHTML = '';
    for (const s of [1, 2, 4, 8]) {
      const b = document.createElement('button');
      b.className = 'ghost' + (s === this.session.speed ? ' sel' : '');
      b.textContent = `${s}×`;
      b.addEventListener('click', () => this.setSpeed(s));
      el.appendChild(b);
    }
  }
}
