// The tools in the side panel: their buttons, which one is chosen, and what it costs.
import { $ } from './dom';
import { FIX, ITEMS, type PlaceCheck, canFix, canPlace } from '../model/garden';
import type { ItemType } from '../model/types';
import type { Session } from './session';
import { type Tool, toolIcon } from '../art/tool-icons';
import { tr } from '../lang/i18n';

/** What the player can buy and use on a tile. */
type Buildable = Exclude<Tool, 'inspect' | 'remove'>;

/** The buttons in order. */
const TOOLS: Tool[] = ['inspect', 'remove', 'fix', ...(Object.keys(ITEMS) as ItemType[])];

const toolInfo = (t: Tool): { name: string; desc: string } =>
  isFree(t) || t === 'fix' ? tr().tools[t] : tr().tiles[t];

export const isFree = (t: Tool): t is 'inspect' | 'remove' => t === 'inspect' || t === 'remove';
export const costOf = (t: Tool): number => (isFree(t) ? 0 : t === 'fix' ? FIX.cost : ITEMS[t].cost);

export class Toolbox {
  tool: Tool = 'inspect';

  constructor(private readonly session: Session) {}

  checkPlace(t: Buildable, x: number, y: number): PlaceCheck {
    const { garden } = this.session.game;
    return t === 'fix' ? canFix(garden, x, y) : canPlace(garden, x, y, t);
  }

  choose(tool: Tool): void {
    this.tool = tool;
    this.refresh();
  }

  /** Makes the buttons, anew after a change of the language. */
  build(): void {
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
      btn.addEventListener('click', () => this.choose(t));
      el.appendChild(btn);
    }
    this.refresh();
  }

  refresh(): void {
    const { coins } = this.session.game;
    for (const btn of document.querySelectorAll<HTMLButtonElement>('.tool')) {
      const t = btn.dataset.tool as Tool;
      btn.classList.toggle('sel', t === this.tool);
      btn.disabled = costOf(t) > coins;
    }
    if (costOf(this.tool) > coins) this.tool = 'inspect';
    const { name, desc } = toolInfo(this.tool);
    $('toolHelp').innerHTML = `<b>${name}:</b> ${desc}`; // the name is only visible on phones
    // Decides whether a finger on the garden builds or scrolls the page (touch-action in style.css).
    $('view').classList.toggle('building', this.session.isDay() && this.tool !== 'inspect');
  }
}
