// Small helpers for the elements of the page, shared by the files in ui/ and main.ts.

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether a window lies over the game: the gardens, the album or the one about the game. The game pauses then. */
export const windowOpen = (): boolean => document.querySelector('dialog[open]') !== null;

/** A new element with a text. The text is never read as HTML, so it may hold names. */
export function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}
