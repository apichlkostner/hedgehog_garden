// The album in the browser's history, with a history that forgets its oldest entries like that of a browser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addToHistory, leaveHistory, replaceInHistory } from '../src/ui/album-history';

const KEPT = 50;

/** Only what the album uses. A jump past the ends does nothing, as in a browser. */
class FakeHistory {
  private entries: unknown[] = [null]; // the garden
  private index = 0;

  get state(): unknown {
    return this.entries[this.index];
  }
  pushState(state: unknown): void {
    this.entries = [...this.entries.slice(0, this.index + 1), state].slice(-KEPT);
    this.index = this.entries.length - 1;
  }
  replaceState(state: unknown): void {
    this.entries[this.index] = state;
  }
  go(steps: number): void {
    if (this.index + steps in this.entries) this.index += steps;
  }
}

let browser: FakeHistory;

beforeEach(() => {
  browser = new FakeHistory();
  vi.stubGlobal('history', browser);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the way back through the album', () => {
  it('leads to the garden after any number of pages', () => {
    for (let id = 0; id < 200; id++) addToHistory(id, 0);
    expect(browser.state).toMatchObject({ albumPage: 199 });
    leaveHistory();
    expect(browser.state).toBeNull();
  });

  it('leads past the neighbours in the list, to the page before and where it was scrolled', () => {
    addToHistory(null, 0);
    addToHistory(1, 120);
    for (let id = 2; id < 200; id++) replaceInHistory(id);
    browser.go(-1);
    expect(browser.state).toMatchObject({ albumPage: null, scrollTop: 120 });
    leaveHistory();
    expect(browser.state).toBeNull();
  });
});
