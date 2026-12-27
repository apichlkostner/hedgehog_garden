// The list of hedgehogs in the side panel. At night a click chooses which of them are marked in the garden.
import { parseKey, tileAt } from './garden';
import { RESCUE_NIGHTS } from './game';
import { MAX_WEIGHT, hibernationWeight, hogGroups } from './hedgehog';
import { tr } from './i18n';
import type { Actor, Night } from './night';
import type { GameState, HedgehogRecord } from './types';

/** What a hedgehog does tonight. Without an actor it isn't expected here. */
export function statusTonight(r: HedgehogRecord, a: Actor | undefined): string {
  const m = tr().hogs;
  if (r.awayNights) return m.atCentre({ nights: r.awayNights });
  if (!a) return m.elsewhere;
  return a.rescued && a.state === 'gone' ? m.atCentre({ nights: RESCUE_NIGHTS }) : tr().states[a.state];
}

/** A button of the list: a hedgehog's card, or the heading that stands for a whole family. */
interface Entry {
  ids: number[];
  button: HTMLButtonElement;
  html: string;
}

export class HogList {
  private entries: Entry[] = [];
  /** Which entries there are, in which order. Only a change of it replaces the buttons. */
  private layout: string | null = null;
  private night: Night | null = null;

  /** `onPick` gets the ids behind the clicked entry: one hedgehog, or a family. */
  constructor(private readonly el: HTMLElement, private readonly onPick: (ids: number[]) => void) {}

  refresh(game: GameState, night: Night | null, selected: ReadonlySet<number>): void {
    // The order holds for the whole night: a visitor that moves in goes up to the residents in the morning.
    if (!night || night !== this.night) this.arrange(hogGroups(game.hedgehogs));
    this.night = night;
    if (!this.entries.length) { this.el.innerHTML = `<p class="help">${tr().hogs.none}</p>`; return; }

    const records = new Map(game.hedgehogs.map((r) => [r.id, r]));
    const actors = new Map(night?.actors.map((a) => [a.rec.id, a]));
    for (const e of this.entries) {
      const r = records.get(e.ids[0])!, a = actors.get(r.id);
      const isFamily = e.ids.length > 1;
      const html = isFamily ? tr().hogs.family({ name: r.name }) : cardHtml(game, r, night, a);
      if (html !== e.html) e.button.innerHTML = e.html = html;
      const here = !r.awayNights && (!night || (a && a.appeared && a.state !== 'gone'));
      e.button.classList.toggle('out', !isFamily && !here);
      e.button.disabled = !night;
      e.button.setAttribute('aria-pressed', String(e.ids.every((id) => selected.has(id))));
    }
  }

  /** Scrolls the panel, but never the page, until this hedgehog's card is in sight. */
  reveal(id: number, panel: HTMLElement): void {
    const card = this.entries.find((e) => e.ids.length === 1 && e.ids[0] === id)?.button.getBoundingClientRect();
    if (!card) return;
    const { top, bottom } = panel.getBoundingClientRect();
    if (card.top < top) panel.scrollTop -= top - card.top + 8;
    else if (card.bottom > bottom) panel.scrollTop += card.bottom - bottom + 8;
  }

  /** The buttons stay in place while their content changes: a replaced one would lose the focus, or a click halfway. */
  private arrange(groups: HedgehogRecord[][]): void {
    const layout = groups.map((g) => g.map((r) => r.id).join(' ')).join();
    if (layout === this.layout) return;
    this.layout = layout;
    this.entries = [];
    this.el.innerHTML = '';
    for (const group of groups) {
      if (group.length > 1) this.add('family', group.map((r) => r.id));
      group.forEach((r, i) => this.add(i ? 'hog young' : 'hog', [r.id]));
    }
  }

  private add(className: string, ids: number[]): void {
    const button = document.createElement('button');
    button.className = className;
    button.addEventListener('click', () => this.onPick(ids));
    this.el.appendChild(button);
    this.entries.push({ ids, button, html: '' });
  }
}

function cardHtml(game: GameState, r: HedgehogRecord, night: Night | null, a: Actor | undefined): string {
  const m = tr().hogs;
  const role = r.hoglet ? m.hoglet : r.nest ? m.livesIn({ item: tileAt(game.garden, ...parseKey(r.nest))!.type }) : m.visitor;
  const status = night || r.awayNights ? statusTonight(r, a) : m.visits({ n: r.visits });
  const pct = (r.weight / MAX_WEIGHT) * 100;
  const mark = (hibernationWeight(r) / MAX_WEIGHT) * 100;
  const hunger = a && a.appeared ? ` · ${m.hunger({ pct: Math.round(a.hunger * 100) })}` : '';
  return `<span class="top"><span class="name">${r.sex === 'f' ? '♀' : '♂'} ${r.name}</span><span>${r.weight} g</span></span>
    <span class="meta">${role} · ${status}${hunger}</span>
    <span class="bar"><span class="fill${r.weight >= hibernationWeight(r) ? ' ok' : ''}" style="width:${pct}%"></span><span class="mark" style="left:${mark}%"></span></span>`;
}
