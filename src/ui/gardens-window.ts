// The window with the player's gardens: open, start, rename, copy, export, import and delete them.
import { gameDate } from '../sim/calendar';
import { tr } from '../lang/i18n';
import { icon } from '../art/icons';
import {
  type GardenEntry,
  type OpenGarden,
  addGarden,
  deleteGarden,
  duplicateGarden,
  exportText,
  openCurrent,
  openNew,
  parseImport,
  readGarden,
  readList,
  renameGarden,
  setCurrent,
} from '../sim/saves';
import type { GameState } from '../model/types';

/** What the window needs from the running game. */
export interface GardensHost {
  /** The id of the garden being played, or null if it can't be saved. */
  current(): number | null;
  atNight(): boolean;
  /** The garden being played as it was before the night, if it could not be saved; otherwise null. */
  unsaved(): GameState | null;
  /** Tries once more to save it. False if that failed again. */
  saveAgain(): boolean;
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
  $('gardensBtn').addEventListener('click', () => {
    refresh();
    dialog.showModal();
  });
  $('gardensClose').addEventListener('click', () => dialog.close());
  $('gardenNew').addEventListener('click', startNew);
  $('gardenSave').addEventListener('click', () => refresh(host.saveAgain() ? '' : tr().gardens.full));
  $('gardenRescue').addEventListener('click', () => {
    const game = host.unsaved();
    if (game)
      download(
        game,
        readList().gardens.find((g) => g.id === host.current()),
      );
  });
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
  const unsaved = host.unsaved() !== null;
  $('unsavedBox').hidden = !unsaved;
  $('unsavedNote').innerHTML = `${icon('warning')} ${gardens.length ? m.unsaved : m.noStorage}`;
  $('gardensNote').textContent = host.atNight() ? m.nightNote : '';
  $('gardensError').textContent = error;
}

function gardenCard(g: GardenEntry): HTMLElement {
  const m = tr().gardens;
  const game = readGarden(g.id);
  const current = g.id === host.current();
  const card = element('div', current ? 'garden current' : 'garden');
  card.append(element('div', 'name', nameOf(g)));
  const meta = element('div', 'meta');
  // Only numbers and texts of the game, no names: this is HTML.
  meta.innerHTML = game
    ? `${tr().date(gameDate(game))} · ${icon('coin', m.coins)} ${game.coins} · ${icon('hedgehog', m.hedgehogs)} ${game.hedgehogs.length}`
    : `${icon('warning')} ${m.unreadable}`;
  card.append(meta);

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
  // The save of a garden that could not be saved is out of date.
  if (game && !(current && host.unsaved())) {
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

/** Asks before leaving a garden that could not be saved. */
const mayLeave = (): boolean => !host.unsaved() || confirm(tr().gardens.confirmLeave);

function open(id: number): void {
  const again = id === host.current();
  const game = (again && host.unsaved()) || readGarden(id);
  if (!game) {
    refresh();
    return;
  } // deleted in another tab
  if (!again && !mayLeave()) return;
  setCurrent(id);
  host.play({ id, game });
  dialog.close();
}

function startNew(): void {
  if (mayLeave()) playAdded(openNew());
}

function playAdded(garden: OpenGarden): void {
  // Don't leave a garden that is saved for one that can't be.
  if (garden.id === null && host.current() !== null) {
    refresh(tr().gardens.full);
    return;
  }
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
  const game = readGarden(g.id);
  if (game) download(game, g);
  else refresh(); // deleted in another tab
}

function download(game: GameState, g?: GardenEntry): void {
  const text = exportText(game, g?.name);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `hedgehog-garden${g ? `-${nameOf(g).replace(/[^\p{L}\p{N}]+/gu, '-')}` : ''}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // some browsers read it only after a while
}

/** Always adds a garden, so an import can't overwrite anything. */
async function importFile(file: File): Promise<void> {
  const garden = parseImport(await file.text().catch(() => ''));
  if (!garden) {
    refresh(tr().gardens.badFile);
    return;
  }
  if (!mayLeave()) return;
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
