// Small helpers for the elements of the page, shared by the files in ui/ and main.ts.

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether a window lies over the game: the gardens, the album, the help, the tour or the one about the game. The game pauses then. */
export const windowOpen = (): boolean => document.querySelector('dialog[open]') !== null;

/** A new element with a text. The text is never read as HTML, so it may hold names. */
export function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** Says what a button without words does: in its tooltip, and to screen readers. */
export function nameButton(button: HTMLElement, text: string): void {
  button.title = text;
  button.setAttribute('aria-label', text);
}

/** A heading and its text, and a last line if there is one. */
export function section(s: { heading: string; text: string }, ...lastLine: (string | Node)[]): HTMLElement[] {
  return [element('h3', '', s.heading), paragraph(s.text), ...(lastLine.length ? [paragraph(...lastLine)] : [])];
}

export function paragraph(...content: (string | Node)[]): HTMLElement {
  const p = document.createElement('p');
  p.append(...content);
  return p;
}
