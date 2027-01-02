// The tour for new players: one card after the other, each beside the part of the page it is about.
import { $ } from './dom';
import { type Box, type Size, cardPlace } from './card-place';
import { tr } from '../lang/i18n';

/** Pixels of light around what the card is about. */
const GLOW = 4;

/** The parts of the page in order, each with its text. The first card is about the whole game. */
const STOPS = [
  { text: 'welcome', target: null },
  { text: 'garden', target: 'view' },
  { text: 'tools', target: 'tools' },
  { text: 'tasks', target: 'tasks' },
  { text: 'night', target: 'startNightBtn' },
  { text: 'help', target: 'helpBtn' },
] as const;
type Stop = (typeof STOPS)[number];

const dialog = $<HTMLDialogElement>('tour');
let stops: Stop[] = [];
let current = 0;

export function setupTour(): void {
  $('tourNext').addEventListener('click', () => go(1));
  $('tourBack').addEventListener('click', () => go(-1));
  $('tourSkip').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', scrollBack);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true); // also when only the side panel scrolls
}

/** The tour has scrolled to what it showed. The game begins at the top, with the garden and the tools. */
function scrollBack(): void {
  $('side').scrollTop = 0;
  window.scrollTo(0, 0);
}

/** Only by day, when the tools are there. */
export function startTour(): void {
  stops = STOPS.filter(({ target }) => target === null || isShown($(target)));
  current = 0;
  dialog.showModal();
  show();
}

const isShown = (part: HTMLElement): boolean => part.getClientRects().length > 0;

function go(by: number): void {
  current += by;
  if (current < stops.length) show();
  else dialog.close();
}

function show(): void {
  const { text, target } = stops[current];
  const { heading, text: body } = tr().tour[text];
  const isLast = current === stops.length - 1;
  $('tourTitle').textContent = heading;
  $('tourText').textContent = body;
  $('tourCount').textContent = `${current + 1} / ${stops.length}`;
  $('tourBack').hidden = current === 0;
  $('tourSkip').hidden = isLast;
  $('tourNext').textContent = isLast ? tr().page.tourEnd : tr().page.tourNext;
  if (target) $(target).scrollIntoView({ block: 'center' });
  place();
  $('tourTitle').focus(); // so that a screen reader reads the new card
}

/** Puts the light on the current part of the page, and the card beside it. */
function place(): void {
  if (!dialog.open) return;
  const { target } = stops[current];
  const card = $('tourCard');
  const screen = { width: innerWidth, height: innerHeight };
  const lit = target ? $(target).getBoundingClientRect() : middleOf(screen);
  const glow = target ? GLOW : 0;
  setBox($('tourLight'), {
    left: lit.left - glow,
    top: lit.top - glow,
    width: lit.width + 2 * glow,
    height: lit.height + 2 * glow,
  });
  const size = { width: card.offsetWidth, height: card.offsetHeight };
  const { left, top } = target ? cardPlace(lit, size, screen) : centred(size, screen);
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

function setBox({ style }: HTMLElement, { left, top, width, height }: Box): void {
  style.left = `${left}px`;
  style.top = `${top}px`;
  style.width = `${width}px`;
  style.height = `${height}px`;
}

/** Nothing is lit: a point that the card covers. */
const middleOf = ({ width, height }: Size): Box => ({ left: width / 2, top: height / 2, width: 0, height: 0 });

const centred = (card: Size, screen: Size): { left: number; top: number } => ({
  left: (screen.width - card.width) / 2,
  top: (screen.height - card.height) / 2,
});
