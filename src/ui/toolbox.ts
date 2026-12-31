// The tools in the side panel: their buttons, which one is chosen, and what it costs.
import { $ } from './dom';
import { FIX, ITEMS, type PlaceCheck, canFix, canPlace } from '../model/garden';
import type { ItemType } from '../model/types';
import type { Session } from './session';
import { type Tool, toolIcon } from '../art/tool-icons';
import { tr } from '../lang/i18n';

/** What the player can buy and use on a tile. */
export type Buildable = Exclude<Tool, 'inspect' | 'remove'>;

/** The buttons in order. */
const TOOLS: Tool[] = ['inspect', 'remove', 'fix', ...(Object.keys(ITEMS) as ItemType[])];

const isFree = (tool: Tool): tool is 'inspect' | 'remove' => tool === 'inspect' || tool === 'remove';

export function costOf(tool: Tool): number {
  if (isFree(tool)) return 0;
  return tool === 'fix' ? FIX.cost : ITEMS[tool].cost;
}

const toolInfo = (tool: Tool): { name: string; desc: string } =>
  isFree(tool) || tool === 'fix' ? tr().tools[tool] : tr().tiles[tool];

export class Toolbox {
  tool: Tool = 'inspect';

  constructor(private readonly session: Session) {}

  /** Whether it can be built there, whatever it costs. */
  checkPlace(tool: Buildable, x: number, y: number): PlaceCheck {
    const { garden } = this.session.game;
    return tool === 'fix' ? canFix(garden, x, y) : canPlace(garden, x, y, tool);
  }

  choose(tool: Tool): void {
    this.tool = tool;
    this.refresh();
  }

  /** Makes the buttons, anew after a change of the language. */
  build(): void {
    $('tools').replaceChildren(...TOOLS.map((tool) => this.button(tool)));
    this.refresh();
  }

  private button(tool: Tool): HTMLButtonElement {
    const { name } = toolInfo(tool);
    const cost = costOf(tool);
    const button = document.createElement('button');
    button.className = 'tool';
    button.dataset.tool = tool;
    button.setAttribute('aria-label', isFree(tool) ? name : `${name}, ${cost}`); // phones show no name
    button.innerHTML = `<span class="nm">${name}</span>` + (isFree(tool) ? '' : `<span class="cost">${cost}</span>`);
    button.prepend(toolIcon(tool));
    button.addEventListener('click', () => this.choose(tool));
    return button;
  }

  refresh(): void {
    const { coins } = this.session.game;
    for (const button of document.querySelectorAll<HTMLButtonElement>('.tool')) {
      const tool = button.dataset.tool as Tool; // see button()
      button.classList.toggle('sel', tool === this.tool);
      button.disabled = costOf(tool) > coins;
    }
    if (costOf(this.tool) > coins) this.tool = 'inspect';
    const { name, desc } = toolInfo(this.tool);
    $('toolHelp').innerHTML = `<b>${name}:</b> ${desc}`; // the name is only visible on phones
    // Decides whether a finger on the garden builds or scrolls the page (touch-action in style.css).
    $('view').classList.toggle('building', this.session.isDay() && this.tool !== 'inspect');
  }
}
