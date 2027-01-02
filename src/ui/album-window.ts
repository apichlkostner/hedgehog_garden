// The photo album: everyone the garden has ever known, and a page for each with its life so far. A page is never refreshed, since the
// game stands still while the album is open.
import { $, element } from './dom';
import { addToHistory, followHistory, leaveHistory, replaceInHistory } from './album-history';
import { type OpenPage, familyTree, photoCard } from './family-tree';
import { buildOf, hibernationWeight, hogGroups } from '../model/hedgehog';
import { gameDate, nightsPlayed, SEASON_NIGHTS } from '../sim/calendar';
import { parseKey, tileAt } from '../model/garden';
import { findHedgehog } from '../model/kinship';
import { photoOf } from './photos';
import { sexSign } from './hog-list';
import { tr } from '../lang/i18n';
import { weightChart } from './weight-chart';
import type { GameState, HedgehogRecord } from '../model/types';

/** Pixels of the photo on a hedgehog's own page. */
const LARGE_PHOTO = 640;

const dialog = $<HTMLDialogElement>('album');
let currentGame: () => GameState;
/** Whose page is open; null for the overview. */
let shown: number | null = null;

export function setupAlbum(game: () => GameState): void {
  currentGame = game;
  $('albumBtn').addEventListener('click', () => openAlbum());
  $('albumClose').addEventListener('click', () => dialog.close());
  $('albumAll').addEventListener('click', () => turnTo(null));
  $('albumBack').addEventListener('click', () => history.back());
  $('albumPrevious').addEventListener('click', () => turnBy(-1));
  $('albumNext').addEventListener('click', () => turnBy(1));
  dialog.addEventListener('close', leaveHistory); // also after the Escape key
  followHistory(showAgain, () => dialog.close());
}

/** Opens the page of a hedgehog, or the overview. */
export function openAlbum(id: number | null = null): void {
  dialog.showModal(); // first, because the chart needs to know how wide the window is
  turnTo(id);
}

/** In the order of the photos: those of the list beside the garden, then those that left, the last ones first. */
const inOrder = ({ hedgehogs, former }: GameState): HedgehogRecord[] => [
  ...hogGroups(hedgehogs).flat(),
  ...[...former].reverse(),
];

/** To a neighbour in the list. The way back leads to where the player came from, not through all those looked at on the way. */
function turnBy(pages: number): void {
  const all = inOrder(currentGame());
  const next = all.findIndex(({ id }) => id === shown) + pages;
  const { id } = all[(next + all.length) % all.length];
  replaceInHistory(id);
  show(id);
}

const openPage: OpenPage = (id) => turnTo(id);

function turnTo(id: number | null): void {
  addToHistory(id, dialog.scrollTop);
  show(id);
}

/** A page from the history, scrolled as it was. Going forward can lead into the closed album. */
function showAgain(id: number | null, scrollTop: number): void {
  if (!dialog.open) dialog.showModal();
  show(id);
  dialog.scrollTop = scrollTop;
}

/** The names are typed into files that can be imported, so they are only ever set as textContent. */
function show(id: number | null): void {
  const game = currentGame();
  const hedgehog = findHedgehog(game, id);
  shown = hedgehog?.id ?? null;
  $('albumTitle').textContent = hedgehog ? `${sexSign(hedgehog)} ${hedgehog.name}` : tr().page.album;
  $('albumPaging').hidden = !hedgehog;
  $('albumPrevious').hidden = $('albumNext').hidden = inOrder(game).length < 2;
  $('albumBody').replaceChildren(...(hedgehog ? pageOf(game, hedgehog) : overview(game)));
  dialog.scrollTop = 0;
  $('albumTitle').focus(); // the button that was clicked may be gone
}

/** The year at whose end it left, or null if it is still around. */
const yearItLeft = ({ former }: GameState, { id }: HedgehogRecord): number | null =>
  former.find((hedgehog) => hedgehog.id === id)?.leftYear ?? null;

function overview(game: GameState): HTMLElement[] {
  const text = tr().album;
  const noteOf = (hedgehog: HedgehogRecord): string => {
    const year = yearItLeft(game, hedgehog);
    return year === null ? ageOf(hedgehog) : text.leftIn({ year });
  };
  const part = (heading: string, hedgehogs: readonly HedgehogRecord[]): HTMLElement[] => {
    if (!hedgehogs.length) return [];
    const photos = element('div', 'photos');
    photos.append(...hedgehogs.map((hedgehog) => photoCard(hedgehog, noteOf(hedgehog), openPage)));
    return [element('h3', '', heading), photos];
  };
  const all = inOrder(game);
  return [
    ...part(text.here, all.slice(0, game.hedgehogs.length)),
    ...part(text.former, all.slice(game.hedgehogs.length)),
  ];
}

const ageOf = ({ hoglet, winters }: HedgehogRecord): string => (hoglet ? tr().hogs.hoglet : tr().hogs.age({ winters }));

function pageOf(game: GameState, hedgehog: HedgehogRecord): HTMLElement[] {
  const text = tr().album;
  const yearLeft = yearItLeft(game, hedgehog);
  const portrait = element('div', 'portrait');
  portrait.append(photoOf(hedgehog, LARGE_PHOTO), element('div', 'name', hedgehog.name));
  const nightsOver = yearLeft === null ? nightsPlayed(game) : yearLeft * SEASON_NIGHTS;
  const { clientWidth } = $('albumBody');
  return [
    portrait,
    element('p', 'character', text.character(hedgehog)),
    facts(game, hedgehog, yearLeft),
    element('h3', '', text.weightSoFar),
    weightChart(hedgehog, nightsOver, yearLeft ?? game.year, clientWidth),
    element('h3', '', text.familyTree),
    familyTree(game, hedgehog, openPage),
  ];
}

function facts({ garden }: GameState, hedgehog: HedgehogRecord, yearLeft: number | null): HTMLElement {
  const text = tr().album;
  const { hogs } = tr();
  const list = element('dl', 'facts');
  const add = (name: string, value: string): void => list.append(element('dt', '', name), element('dd', '', value));

  const looks = [text.sex[hedgehog.sex], ageOf(hedgehog), hogs.build[buildOf(hedgehog)]];
  add(tr().report.hedgehog, looks.join(', '));
  const firstDay = text.day(gameDate({ year: hedgehog.firstYear, night: hedgehog.firstSeen }));
  // Everyone with a known mother was born in this garden.
  add(hedgehog.mother === null ? text.firstSeen : text.birthday, firstDay);
  if (yearLeft !== null) add(text.left, text.leftFor({ year: yearLeft }));
  else add(text.home, homeOf(garden, hedgehog));
  add(text.visits, String(hedgehog.visits));
  add(text.weight, hogs.weight({ weight: hedgehog.weight, goal: hibernationWeight(hedgehog) }));
  return list;
}

function homeOf(garden: GameState['garden'], { nest }: HedgehogRecord): string {
  const tile = nest && tileAt(garden, ...parseKey(nest));
  return tile ? tr().hogs.livesIn({ item: tile.type }) : tr().hogs.visitor;
}
