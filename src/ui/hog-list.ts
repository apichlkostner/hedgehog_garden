// The list of hedgehogs in the side panel. At night a click chooses which of them are marked in the garden, by day it opens the album.
import { parseKey, tileAt } from '../model/garden';
import { nightsAtCentre } from '../sim/game';
import { health, illnessOf } from '../model/health';
import { type Need, buildOf, foodNeed, hibernationWeight, hogGroups, waterNeed } from '../model/hedgehog';
import { tr } from '../lang/i18n';
import { icon } from '../art/icons';
import { type Actor, isVisible } from '../sim/actor';
import type { Night } from '../sim/night';
import type { GameState, HedgehogRecord } from '../model/types';

/** What a hedgehog does tonight. Without an actor it isn't expected here. */
export function statusTonight(r: HedgehogRecord, a: Actor | undefined, actors: readonly Actor[]): string {
  const m = tr().hogs;
  if (r.awayNights) return m.atCentre({ nights: r.awayNights });
  if (!a) return m.elsewhere;
  return a.rescued && a.state === 'gone' ? m.atCentre({ nights: nightsAtCentre(a, actors) }) : tr().states[a.state];
}

/** A button of the list: a hedgehog's card, or the heading that stands for a whole family. */
interface Entry {
  ids: number[];
  button: HTMLButtonElement;
  html: string;
}

/** What stays together in the list: a single card, or a family with its heading. */
interface Block {
  ids: number[];
  buttons: HTMLButtonElement[];
}

/** How long the cards take to glide to a new place, in milliseconds. */
const GLIDE = 250;

/**
 * The blocks in the upper part of the list: those that are out. Who comes goes to the end, so that the cards
 * above stay where they are. `before` is the last result.
 */
export const outInOrder = <B>(blocks: readonly B[], isOut: (b: B) => boolean, before: readonly B[]): B[] => [
  ...before.filter(isOut),
  ...blocks.filter((b) => isOut(b) && !before.includes(b)),
];

export class HogList {
  private entries: Entry[] = [];
  private blocks: Block[] = [];
  /** The blocks in the upper part, tonight. */
  private out: Block[] = [];
  private readonly outHeading = document.createElement('h4');
  private readonly restHeading = document.createElement('h4');
  /** A mouse is on the list or a finger presses it: nothing may move under it. */
  private held = false;
  /** Which entries there are, in which order. Only a change of it replaces the buttons. */
  private layout: string | null = null;
  private night: Night | null = null;

  /** `onPick` gets the ids behind the clicked entry: one hedgehog, or a family. */
  constructor(
    private readonly el: HTMLElement,
    private readonly onPick: (ids: number[]) => void,
  ) {
    // A finger enters when it touches and leaves when it is lifted, or is cancelled when it starts to scroll.
    el.addEventListener('pointerenter', () => {
      this.held = true;
    });
    for (const end of ['pointerleave', 'pointercancel'])
      el.addEventListener(end, () => {
        this.held = false;
      });
  }

  refresh(game: GameState, night: Night | null, selected: ReadonlySet<number>): void {
    // Within the lower part the order holds all night: a visitor that moves in joins the residents in the morning.
    const fresh = !night || night !== this.night;
    if (fresh) this.arrange(hogGroups(game.hedgehogs));
    this.night = night;
    if (!this.entries.length) {
      this.el.innerHTML = `<p class="help">${tr().hogs.none}</p>`;
      return;
    }

    const records = new Map(game.hedgehogs.map((r) => [r.id, r]));
    const actors = new Map(night?.actors.map((a) => [a.rec.id, a]));
    for (const e of this.entries) {
      const r = records.get(e.ids[0])!;
      const a = actors.get(r.id);
      const isFamily = e.ids.length > 1;
      const html = isFamily ? tr().hogs.family({ name: r.name }) : cardHtml(game, r, night, a);
      if (html !== e.html) e.button.innerHTML = e.html = html;
      const here = !r.awayNights && (!night || (a && (a.appeared || a.rescued === 'sick') && a.state !== 'gone'));
      e.button.classList.toggle('out', !isFamily && !here);
      // By day it opens the album, and there is nothing to mark.
      if (night) e.button.setAttribute('aria-pressed', String(e.ids.every((id) => selected.has(id))));
      else e.button.removeAttribute('aria-pressed');
    }

    setText(this.outHeading, tr().hogs.outNow);
    setText(this.restHeading, tr().hogs.notOut);
    // A button also loses its click if it is moved while a key presses it.
    if (!fresh && (this.held || this.el.querySelector('button:active'))) return;
    const isOut = (b: Block): boolean =>
      b.ids.some((id) => {
        const a = actors.get(id);
        return !!a && isVisible(a);
      });
    const out = outInOrder(this.blocks, isOut, fresh ? [] : this.out);
    if (!fresh && out.length === this.out.length && out.every((b, i) => b === this.out[i])) return;
    this.out = out;
    this.place(!!night, !fresh);
  }

  /** Scrolls the panel, but never the page, until this hedgehog's card is in sight. */
  reveal(id: number, panel: HTMLElement): void {
    const button = this.entries.find((e) => e.ids.length === 1 && e.ids[0] === id)?.button;
    if (!button) return;
    stopGliding(button); // where it is going counts, not where it is
    const card = button.getBoundingClientRect();
    const { top, bottom } = panel.getBoundingClientRect();
    if (card.top < top) panel.scrollTop -= top - card.top + 8;
    else if (card.bottom > bottom) panel.scrollTop += card.bottom - bottom + 8;
  }

  /** Puts the buttons in order, at night in two parts with headings. Moves them rather than building new ones. */
  private place(atNight: boolean, animate: boolean): void {
    const glide = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rest = this.blocks.filter((b) => !this.out.includes(b));
    const nodes: HTMLElement[] = [];
    if (this.out.length) nodes.push(this.outHeading, ...this.out.flatMap((b) => b.buttons));
    if (atNight && rest.length) nodes.push(this.restHeading);
    nodes.push(...rest.flatMap((b) => b.buttons));

    const { children } = this.el;
    const from = new Map((glide ? [...children] : []).map((c) => [c, c.getBoundingClientRect().top]));
    const focused = document.activeElement;
    nodes.forEach((n, i) => {
      if (children[i] !== n) this.el.insertBefore(n, children[i] ?? null);
    });
    while (children.length > nodes.length) children[nodes.length].remove();
    // A button that is moved loses the focus.
    if (focused instanceof HTMLElement && focused !== document.activeElement && this.el.contains(focused)) {
      focused.focus({ preventScroll: true });
    }

    nodes.forEach(stopGliding);
    if (!glide) return;
    const to = nodes.map((n) => n.getBoundingClientRect().top);
    nodes.forEach((n, i) => {
      const dy = (from.get(n) ?? to[i]) - to[i];
      if (dy)
        n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
          duration: GLIDE,
          easing: 'ease-out',
        });
    });
  }

  /** The buttons are kept while their content changes: a replaced one would lose the focus, or a click halfway. */
  private arrange(groups: HedgehogRecord[][]): void {
    const layout = groups.map((g) => g.map((r) => r.id).join(' ')).join();
    if (layout === this.layout) return;
    this.layout = layout;
    this.entries = [];
    this.blocks = [];
    this.el.innerHTML = '';
    for (const group of groups) {
      const ids = group.map((r) => r.id);
      const cards = ids.map((id, i) => this.button(i ? 'hog young' : 'hog', [id]));
      this.blocks.push({ ids, buttons: ids.length > 1 ? [this.button('family', ids), ...cards] : cards });
    }
  }

  private button(className: string, ids: number[]): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = className;
    button.addEventListener('click', () => this.onPick(ids));
    this.entries.push({ ids, button, html: '' });
    return button;
  }
}

const setText = (el: HTMLElement, text: string): void => {
  if (el.textContent !== text) el.textContent = text;
};
const stopGliding = (el: HTMLElement): void => {
  for (const a of el.getAnimations()) a.cancel();
};

/** With U+FE0E, which asks for a plain character: some phones would show an emoji. */
const FEMALE = '♀\uFE0E';
const MALE = '♂\uFE0E';
export const sexSign = ({ sex }: HedgehogRecord): string => (sex === 'f' ? FEMALE : MALE);

/** The weight bar ends at this many times the winter goal, so the mark for the goal is in the same place on every card. */
const BAR_END = 1.4;

/**
 * How well fed and watered a hedgehog is, as bars with a word each. In the simulation hunger and thirst grow with the need; the
 * bars show the opposite, so that full is good, as with the weight. The words change where its behaviour does,
 * and once more shortly before it gives up for lack of water.
 */
export function needsHtml(hunger: number | null, thirst: number): string {
  const m = tr().hogs;
  const meter = (name: 'beetle' | 'drop', label: string, lack: number, need: Need, words: readonly string[]): string =>
    `<span class="need">${icon(name, label)}<span class="bar"><span class="fill need${need}" style="width:${Math.round((1 - lack) * 100)}%"></span></span>${words[need]}</span>`;
  return `<span class="needs">${hunger === null ? '' : meter('beetle', m.food, hunger, foodNeed(hunger), m.foodNeeds)}${meter(
    'drop',
    m.water,
    thirst,
    waterNeed(thirst),
    m.waterNeeds,
  )}</span>`;
}

function cardHtml(game: GameState, r: HedgehogRecord, night: Night | null, a: Actor | undefined): string {
  const m = tr().hogs;
  const role = r.hoglet
    ? `${icon('hoglet')} ${m.hoglet}`
    : r.nest
      ? m.livesIn({ item: tileAt(game.garden, ...parseKey(r.nest))!.type })
      : m.visitor;
  // Only what could be seen last night: a sick one elsewhere looks like any other.
  const state = r.last && !r.awayNights && !(a?.rescued && a.state === 'gone') ? health(r) : 'fit';
  const status =
    night || r.awayNights
      ? statusTonight(r, a, night?.actors ?? [])
      : state === 'sick'
        ? `${icon('warning')} ${m.lyingIll}`
        : m.visits({ n: r.visits });
  const signs = state === 'fit' ? '' : ` · ${m.signs[illnessOf(r)]}`;
  const goal = hibernationWeight(r);
  const pct = Math.min(1, r.weight / (goal * BAR_END)) * 100;
  const build = buildOf(r);
  const size = build === 'medium' ? '' : `, ${m.build[build]}`;
  const about = r.hoglet ? `${role}${size}` : `${m.age({ winters: r.winters })}${size} · ${role}`;
  // By day only a thirst that is left from the night.
  const needs =
    a?.appeared && isVisible(a)
      ? needsHtml(a.hunger, a.thirst)
      : !night && r.last && !r.awayNights && waterNeed(r.thirst)
        ? needsHtml(null, r.thirst)
        : '';
  return `<span class="top"><span class="name">${sexSign(r)} ${r.name}</span><span class="grams">${m.weight({ weight: r.weight, goal })}</span></span>
    <span class="meta">${about} · ${status}${signs}</span>${needs}
    <span class="bar"><span class="fill${r.weight >= goal ? ' ok' : ''}" style="width:${pct}%"></span><span class="mark" style="left:${100 / BAR_END}%"></span></span>`;
}
