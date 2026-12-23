// The window with the player's gardens: open, start, rename, copy, export, import and delete them.
import { gameDate } from './game';
import { tr } from './i18n';
import {
  type GardenEntry, type OpenGarden, addGarden, deleteGarden, duplicateGarden, exportGarden, openCurrent, openNew,
  parseImport, readGarden, readList, renameGarden, setCurrent,
} from './saves';

/** What the window needs from the running game. */
export interface GardensHost {
  /** The id of the garden being played, or null if it can't be saved. */
  current(): number | null;
  atNight(): boolean;
  /** Plays another garden, or the same one again as it was last saved. */
  play(garden: OpenGarden): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const dialog = $<HTMLDialogElement>('gardens');
let host: GardensHost;

/** The game pauses while the window is open. */
export const gardensOpen = (): boolean => dialog.open;

export function setupGardens(h: GardensHost): void {
  host = h;
  $('gardensBtn').addEventListener('click', () => { refresh(); dialog.showModal(); });
  $('gardensClose').addEventListener('click', () => dialog.close());
  $('gardenNew').addEventListener('click', startNew);
  const input = $<HTMLInputElement>('gardenFile');
  $('gardenImport').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void importFile(file);
    input.value = ''; // so that the same file can be chosen again
  });
}

const nameOf = (g: GardenEntry): string => g.name ?? tr().gardens.unnamed({ id: g.id });

/** Rebuilds the list. The names are typed by players, so they are only ever set as textContent. */
function refresh(error = ''): void {
  const m = tr().gardens;
  const { gardens } = readList();
  $('gardenList').replaceChildren(...gardens.map(gardenCard));
  $('gardensNote').textContent = !gardens.length ? m.noStorage : host.atNight() ? m.nightNote : '';
  $('gardensError').textContent = error;
}

function gardenCard(g: GardenEntry): HTMLElement {
  const m = tr().gardens;
  const game = readGarden(g.id);
  const current = g.id === host.current();
  const card = element('div', current ? 'garden current' : 'garden');
  card.append(element('div', 'name', nameOf(g)));
  card.append(element('div', 'meta', game
    ? `${tr().date(gameDate(game))} · 🪙 ${game.coins} · 🦔 ${game.hedgehogs.length}`
    : m.unreadable));

  const row = element('div', 'row');
  const button = (text: string, action: () => void): void => {
    const b = element('button', 'ghost', text);
    b.addEventListener('click', action);
    row.append(b);
  };
  if (game) {
    if (!current) button(m.open, () => open(g.id));
    else if (host.atNight()) button(m.backToEvening, () => open(g.id));
  }
  button(m.rename, () => rename(g));
  if (game) {
    button(m.duplicate, () => duplicate(g));
    button(m.exportFile, () => exportFile(g));
  }
  button(m.remove, () => remove(g));
  card.append(row);
  return card;
}

function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function open(id: number): void {
  const game = readGarden(id);
  if (!game) { refresh(); return; } // deleted in another tab
  setCurrent(id);
  host.play({ id, game });
  dialog.close();
}

function startNew(): void {
  playAdded(openNew());
}

function playAdded(garden: OpenGarden): void {
  // Don't leave a garden that is saved for one that can't be.
  if (garden.id === null && host.current() !== null) { refresh(tr().gardens.full); return; }
  host.play(garden);
  dialog.close();
}

function rename(g: GardenEntry): void {
  const name = prompt(tr().gardens.newName, nameOf(g));
  if (name === null) return;
  // Confirming the made-up name unchanged keeps it translated.
  if (name.trim() !== nameOf(g)) renameGarden(g.id, name);
  refresh();
}

function duplicate(g: GardenEntry): void {
  const m = tr().gardens;
  refresh(duplicateGarden(g.id, m.copyOf({ name: nameOf(g) })) === null ? m.full : '');
}

/** Offers the garden as a download. */
function exportFile(g: GardenEntry): void {
  const text = exportGarden(g.id);
  if (text === null) { refresh(); return; } // deleted in another tab
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `hedgehog-garden-${nameOf(g).replace(/[^\p{L}\p{N}]+/gu, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // some browsers read it only after a while
}

/** Always adds a garden, so an import can't overwrite anything. */
async function importFile(file: File): Promise<void> {
  const garden = parseImport(await file.text().catch(() => ''));
  if (!garden) { refresh(tr().gardens.badFile); return; }
  const id = addGarden(garden.game, garden.name);
  if (id !== null) setCurrent(id);
  playAdded({ id, game: garden.game });
}

function remove(g: GardenEntry): void {
  if (!confirm(tr().gardens.confirmRemove({ name: nameOf(g) }))) return;
  const current = g.id === host.current();
  deleteGarden(g.id);
  if (current) host.play(openCurrent());
  refresh();
}
