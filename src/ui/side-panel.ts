// The header and the panel beside the garden: date and coins, the dangers left, the hedgehogs, and the progress of a night or winter.
import { $, element, nameButton } from './dom';
import type { Actor } from '../sim/actor';
import type { GameState, HedgehogRecord } from '../model/types';
import { HogList, statusTonight } from './hog-list';
import type { Session } from './session';
import type { Toolbox } from './toolbox';
import { everyone } from '../model/kinship';
import { openAlbum } from './album-window';
import { allDangers } from '../model/garden';
import { firstTasks } from '../sim/first-tasks';
import { gameDate } from '../sim/calendar';
import { hogGroups } from '../model/hedgehog';
import { icon } from '../art/icons';
import { tr } from '../lang/i18n';

/** The speeds of a night to choose from. */
const SPEEDS = [1, 2, 4, 8];

function dateLabel(game: GameState): string {
  const { temperature, weather } = game;
  const parts = [tr().date(gameDate(game)), `${icon('thermometer')} ${tr().temperature({ degrees: temperature })}`];
  if (weather !== 'mild') parts.push(`${icon(weather)} ${tr().weather[weather]}`);
  return parts.join(' · ');
}

function dateHint({ weather }: GameState): string {
  return weather === 'mild' ? tr().temperatureHint : `${tr().temperatureHint}\n${tr().weatherHint[weather]}`;
}

export class SidePanel {
  private readonly hogList: HogList;

  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
  ) {
    // At night a click in the list marks these hedgehogs, or none if they are the marked ones already.
    this.hogList = new HogList($('hogList'), (ids) => {
      const { night, selected } = session;
      if (!night) {
        openAlbum(ids[0]);
        return;
      }
      const areMarked = ids.length === selected.size && ids.every((id) => selected.has(id));
      this.select(areMarked ? [] : ids);
    });
  }

  refreshAll(): void {
    const { session } = this;
    this.refreshHeader();
    this.toolbox.refresh();
    this.refreshTasks();
    this.refreshDangers();
    this.refreshHogs();
    $('dayPanel').hidden = !session.isDay();
    $('winterPanel').hidden = !session.winter;
    $('hogPanel').hidden = !!session.winter; // their weights are already those of the spring
    $('nightPanel').hidden = !session.night;
    this.refreshPause();
  }

  private refreshHeader(): void {
    const { winter, game } = this.session;
    $('date').innerHTML = winter ? `${icon('snowflake')} ${tr().winter.months[winter.month]}` : dateLabel(game);
    $('date').title = winter ? '' : dateHint(game);
    $('coins').innerHTML = `${icon('coin', tr().gardens.coins)} ${game.coins}`;
  }

  private refreshTasks(): void {
    const tasks = firstTasks(this.session.game);
    $('tasks').hidden = !tasks.length;
    const lines = tasks.map(({ task, done }) => element('li', done ? 'done' : 'open', tr().tasks[task]));
    $('taskList').replaceChildren(...lines);
  }

  /** Says how many dangers there are, but not which: the player is to find them. */
  private refreshDangers(): void {
    const count = allDangers(this.session.game.garden);
    const allSafe = count.done >= count.total;
    $('dangers').hidden = allSafe;
    if (allSafe) return;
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
    $('albumBtn').hidden = !everyone(game).length;
  }

  /** What the marked hedgehogs do. */
  refreshSelected(): void {
    const { game, night, selected } = this.session;
    const panel = $('selectedInfo');
    const text = tr().follow;
    const groups = hogGroups(game.hedgehogs);
    // Room for three lines, since long ones wrap, or for the largest family, so that the list below doesn't jump when they are marked.
    const lineCount = Math.max(3, ...groups.map((group) => group.length));
    panel.style.minHeight = `${1.3 * lineCount}em`;
    if (!selected.size || !night) {
      panel.textContent = text.hint;
      return;
    }
    const { actors } = night;
    const marked = groups.flat().filter(({ id }) => selected.has(id));
    const actorOf = ({ id }: HedgehogRecord): Actor | undefined => actors.find(({ rec }) => rec.id === id);
    const lines = marked.map((record) => `<b>${record.name}</b>: ${statusTonight(record, actorOf(record), actors)}`);
    const single = marked.length === 1 && actorOf(marked[0]);
    if (single) lines.push(text.tonight({ bugs: single.ate, meals: single.bowls, drank: single.drank }));
    panel.innerHTML = lines.join('<br>');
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
  setSpeed(speed: number): void {
    this.session.speed = speed;
    this.setPaused(false);
    this.buildSpeedButtons();
  }

  /** Pauses a night or winter, or plays on at the same speed. By day there is nothing to pause. */
  togglePause(): void {
    const { session } = this;
    if (session.isDay()) return;
    this.setPaused(!session.frozen);
  }

  setPaused(paused: boolean): void {
    this.session.frozen = paused;
    this.refreshPause();
  }

  private refreshPause(): void {
    const { frozen } = this.session;
    const text = tr().page;
    for (const button of [$('pauseBtn'), $('pauseWinterBtn')]) {
      button.classList.toggle('sel', frozen);
      nameButton(button, frozen ? text.playOn : text.pause);
    }
  }

  buildSpeedButtons(): void {
    const buttons = SPEEDS.map((speed) => {
      const button = document.createElement('button');
      button.className = speed === this.session.speed ? 'ghost sel' : 'ghost';
      button.textContent = `${speed}×`;
      button.addEventListener('click', () => this.setSpeed(speed));
      return button;
    });
    $('speedBtns').replaceChildren(...buttons);
  }
}
