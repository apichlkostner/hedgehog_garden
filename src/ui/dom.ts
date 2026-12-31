// Small helpers for the elements of the page, shared by the files in ui/ and main.ts.

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether a window lies over the game: the one with the gardens or the one about the game. The game pauses then. */
export const windowOpen = (): boolean => document.querySelector('dialog[open]') !== null;
