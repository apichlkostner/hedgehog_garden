// The family tree of a hedgehog: its grandparents and parents above it, its siblings and children below.
import { type Ancestors, type Family, familyOf } from '../model/kinship';
import { element } from './dom';
import { photoOf } from './photos';
import { sexSign } from './hog-list';
import { tr } from '../lang/i18n';
import type { GameState, HedgehogRecord } from '../model/types';

/** Pixels of a small photo, for sharp screens about twice its size on the page. */
const SMALL_PHOTO = 220;

export type OpenPage = (id: number) => void;

/** A small photo with a name and a line below it. It opens the hedgehog's page. */
export function photoCard(
  hedgehog: HedgehogRecord,
  note: string,
  open: OpenPage,
  name = `${sexSign(hedgehog)} ${hedgehog.name}`,
): HTMLButtonElement {
  const card = document.createElement('button');
  card.className = 'photo';
  card.append(photoOf(hedgehog, SMALL_PHOTO), element('span', 'name', name));
  if (note) card.append(element('span', 'note', note));
  card.addEventListener('click', () => open(hedgehog.id));
  return card;
}

export function familyTree(game: GameState, hedgehog: HedgehogRecord, open: OpenPage): HTMLElement {
  const text = tr().album;
  const family = familyOf(game, hedgehog);
  const tree = element('div', 'tree');
  if (family.mothersSide.parent || family.fathersSide.parent) tree.append(ancestors(family, open), ownPhoto(hedgehog));
  else tree.append(element('p', 'note', text.cameFromOutside));
  const relatives = (heading: string, list: readonly HedgehogRecord[]): void => {
    if (!list.length) return;
    const row = element('div', 'photos');
    row.append(...list.map((relative) => photoCard(relative, '', open)));
    tree.append(element('h4', '', heading), row);
  };
  relatives(text.siblings, family.siblings);
  relatives(text.children, family.children);
  return tree;
}

/** Where the lines from the parents meet. Its page is open already, so it is no button. */
function ownPhoto(hedgehog: HedgehogRecord): HTMLElement {
  const card = element('div', 'photo own');
  card.append(photoOf(hedgehog, SMALL_PHOTO), element('span', 'name', hedgehog.name));
  return card;
}

/** The mother's side on the left, the father's on the right. */
function ancestors({ mothersSide, fathersSide }: Family, open: OpenPage): HTMLElement {
  const text = tr().album;
  const sides = element('div', 'couple');
  sides.append(sideOf(mothersSide, text.mother, open), sideOf(fathersSide, text.father, open));
  return sides;
}

/** A parent, and its own parents above it if anyone knows them. */
function sideOf({ parent, mother, father }: Ancestors, relation: string, open: OpenPage): HTMLElement {
  const text = tr().album;
  const side = element('div', 'side');
  if (mother || father) {
    const couple = element('div', 'couple');
    couple.append(photoOrGap(mother, text.grandmother, open), photoOrGap(father, text.grandfather, open));
    side.append(couple);
  }
  side.append(photoOrGap(parent, relation, open));
  return side;
}

function photoOrGap(hedgehog: HedgehogRecord | null, relation: string, open: OpenPage): HTMLElement {
  // The relation already says whether it is female or male.
  if (hedgehog) return photoCard(hedgehog, relation, open, hedgehog.name);
  const gap = element('div', 'photo unknown');
  gap.append(
    element('span', 'empty', '?'),
    element('span', 'name', tr().album.unknown),
    element('span', 'note', relation),
  );
  return gap;
}
