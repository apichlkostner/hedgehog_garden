// The way through the album lies in the browser's history. So the back button of the mouse, the browser or the phone leads to the
// page before, and from the first page back to the garden, instead of leaving the game.

interface AlbumEntry {
  /** Whose page it is; null for the overview. */
  albumPage: number | null;
  /** How many entries back the garden is. */
  depth: number;
  /** How far the page was scrolled when it was left for another one. */
  scrollTop: number;
}

const currentEntry = (): AlbumEntry | null => history.state as AlbumEntry | null; // nothing else in the game sets a state

/** Adds a page after the current one, and remembers how far that one was scrolled. */
export function addToHistory(albumPage: number | null, scrollTop: number): void {
  const from = currentEntry();
  if (from) history.replaceState({ ...from, scrollTop } satisfies AlbumEntry, '');
  history.pushState({ albumPage, depth: (from?.depth ?? 0) + 1, scrollTop: 0 } satisfies AlbumEntry, '');
}

/** Goes back to the garden, past all pages. Does nothing if that is where the history stands. */
export function leaveHistory(): void {
  const entry = currentEntry();
  if (entry) history.go(-entry.depth);
}

/** `show` is called when the player goes back or forward to a page, `close` when it is the garden. */
export function followHistory(show: (albumPage: number | null, scrollTop: number) => void, close: () => void): void {
  leaveHistory(); // the entry survives a reload, but the album is closed then
  window.addEventListener('popstate', () => {
    const entry = currentEntry();
    if (entry) show(entry.albumPage, entry.scrollTop);
    else close();
  });
}
