// The weight of a hedgehog over its whole life, as a line with a gap for each winter, and its goal for each of these winters.
import { SEASON_MONTHS, SEASON_NIGHTS, NIGHTS_PER_MONTH, gameDate } from '../sim/calendar';
import { hibernationWeight } from '../model/hedgehog';
import { element } from './dom';
import { tr } from '../lang/i18n';
import type { HedgehogRecord } from '../model/types';

/** What it weighed after a night, which is counted from 0 in each year. */
export interface Weighing {
  year: number;
  night: number;
  weight: number;
}

/** `nightsOver`: how many nights the garden had seen when it was last weighed, counted from its first year. */
export function weighingsOf({ weights }: Pick<HedgehogRecord, 'weights'>, nightsOver: number): Weighing[] {
  const first = nightsOver - weights.length;
  return weights
    .map((weight, i) => ({
      year: Math.floor((first + i) / SEASON_NIGHTS) + 1,
      night: (first + i) % SEASON_NIGHTS,
      weight,
    }))
    .filter(({ year }) => year > 0); // an imported file may hold more weights than there were nights
}

/** The winter goal it had in an earlier year. `now` is the year that its present age belongs to. */
export const goalIn = (year: number, hedgehog: HedgehogRecord, now: number): number =>
  hibernationWeight({ ...hedgehog, winters: Math.max(0, hedgehog.winters - (now - year)) });

// All sizes in pixels.
const HEIGHT = 190;
const MARGIN = { left: 40, right: 10, top: 10, bottom: 22 };
/** Room for a winter, in nights. */
const WINTER_GAP = 3;
/** Below this width for a year its months are not named. */
const ROOM_FOR_MONTHS = 200;
const ROOM_FOR_YEAR = 48;
/** Grams between two lines of the grid; the larger one for heavy hedgehogs. */
const GRID_STEPS = [250, 500];
const HEAVY = 1000;

interface Scale {
  x: (year: number, night: number) => number;
  y: (weight: number) => number;
  years: number[];
  yearWidth: number;
  top: number;
  step: number;
}

function scaleFor(weighings: readonly Weighing[], goals: readonly number[], lastYear: number, width: number): Scale {
  const firstYear = weighings[0].year;
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const nights = years.length * (SEASON_NIGHTS + WINTER_GAP) - WINTER_GAP;
  const nightWidth = (width - MARGIN.left - MARGIN.right) / nights;
  const most = Math.max(...goals, ...weighings.map(({ weight }) => weight));
  const step = GRID_STEPS[most > HEAVY ? 1 : 0];
  const top = Math.ceil(most / step) * step;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  return {
    x: (year, night) => MARGIN.left + ((year - firstYear) * (SEASON_NIGHTS + WINTER_GAP) + night) * nightWidth,
    y: (weight) => MARGIN.top + plotHeight * (1 - weight / top),
    years,
    yearWidth: SEASON_NIGHTS * nightWidth,
    top,
    step,
  };
}

/** `now` is the year of its last weight, or the present one. */
export function weightChart(hedgehog: HedgehogRecord, nightsOver: number, now: number, width: number): HTMLElement {
  const text = tr().album;
  const weighings = weighingsOf(hedgehog, nightsOver);
  if (!weighings.length) return element('p', 'note', text.notWeighed);

  const goals = new Map<number, number>();
  for (let year = weighings[0].year; year <= now; year++) goals.set(year, goalIn(year, hedgehog, now));
  const scale = scaleFor(weighings, [...goals.values()], now, width);

  const svg = shape('svg', { class: 'weights', viewBox: `0 0 ${width} ${HEIGHT}`, tabindex: 0, role: 'img' });
  svg.setAttribute('aria-label', text.weightSoFar);
  svg.append(...gridLines(scale, width), ...timeLabels(scale), ...goalLines(scale, goals));
  for (const year of scale.years) {
    const ofYear = weighings.filter((weighing) => weighing.year === year);
    if (ofYear.length) svg.append(shape('path', { class: 'weight', d: pathOf(ofYear, scale) }));
  }

  const readout = element('p', 'readout');
  readout.setAttribute('aria-live', 'polite');
  addPointer(svg, weighings, scale, width, readout);

  const chart = element('div', 'chart');
  chart.append(legend(goals.get(now)!), svg, readout);
  return chart;
}

function shape(name: string, attributes: Record<string, string | number>, text = ''): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  el.textContent = text;
  return el;
}

/** A night's weight stands in the middle of the night's width. */
const middleOf = ({ year, night }: Weighing, scale: Scale): number => scale.x(year, night + 0.5);

/** A single weight becomes a dot: a line of no length with round ends. */
function pathOf(weighings: readonly Weighing[], scale: Scale): string {
  const points = weighings.map((w) => `${middleOf(w, scale).toFixed(1)},${scale.y(w.weight).toFixed(1)}`);
  return `M${points.join('L')}${points.length === 1 ? 'h0' : ''}`;
}

function gridLines({ y, top, step }: Scale, width: number): SVGElement[] {
  const lines: SVGElement[] = [];
  for (let weight = 0; weight <= top; weight += step) {
    lines.push(
      shape('line', { class: 'grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: y(weight), y2: y(weight) }),
      shape('text', { x: MARGIN.left - 6, y: y(weight) + 4, 'text-anchor': 'end' }, String(weight)),
    );
  }
  return lines;
}

/** The months of a short life, the years of a long one. */
function timeLabels({ x, years, yearWidth }: Scale): SVGElement[] {
  const text = tr().album;
  const label = (at: number, content: string): SVGElement =>
    shape('text', { x: at, y: HEIGHT - 6, 'text-anchor': 'middle' }, content);
  if (yearWidth >= ROOM_FOR_MONTHS) {
    return years.flatMap((year) =>
      Array.from({ length: SEASON_MONTHS }, (_, month) =>
        label(x(year, (month + 0.5) * NIGHTS_PER_MONTH), text.months[month].slice(0, 3)),
      ),
    );
  }
  const every = Math.ceil(ROOM_FOR_YEAR / yearWidth);
  return years.filter((_, i) => i % every === 0).map((year) => label(x(year, SEASON_NIGHTS / 2), text.year({ year })));
}

const goalLines = ({ x, y }: Scale, goals: ReadonlyMap<number, number>): SVGElement[] =>
  [...goals].map(([year, goal]) =>
    shape('line', { class: 'goal', x1: x(year, 0), x2: x(year, SEASON_NIGHTS), y1: y(goal), y2: y(goal) }),
  );

function legend(goal: number): HTMLElement {
  const text = tr().album;
  const row = element('div', 'legend');
  row.append(element('span', 'key weight', text.weight), element('span', 'key goal', text.goal({ goal })));
  return row;
}

/** Shows one weight in words: the last one, or the one under the pointer, or chosen with the arrow keys. */
function addPointer(
  svg: SVGElement,
  weighings: readonly Weighing[],
  scale: Scale,
  width: number,
  readout: HTMLElement,
): void {
  const line = shape('line', { class: 'pointer', y1: MARGIN.top, y2: HEIGHT - MARGIN.bottom });
  const dot = shape('circle', { class: 'dot', r: 4 });
  svg.append(line, dot);
  const last = weighings.length - 1;
  let shown = last;

  const show = (index: number): void => {
    shown = Math.max(0, Math.min(last, index));
    const weighing = weighings[shown];
    const x = middleOf(weighing, scale);
    line.setAttribute('x1', String(x));
    line.setAttribute('x2', String(x));
    dot.setAttribute('cx', String(x));
    dot.setAttribute('cy', String(scale.y(weighing.weight)));
    const grams = element('b', '', tr().album.grams(weighing));
    readout.replaceChildren(grams, ` · ${tr().album.day(gameDate(weighing))}`);
  };
  const showNearest = (e: PointerEvent): void => {
    const box = svg.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * width;
    const distances = weighings.map((weighing) => Math.abs(middleOf(weighing, scale) - x));
    show(distances.indexOf(Math.min(...distances)));
  };

  svg.addEventListener('pointerdown', showNearest);
  svg.addEventListener('pointermove', showNearest);
  svg.addEventListener('pointerleave', () => show(last));
  svg.addEventListener('keydown', ({ key }) => {
    if (key === 'ArrowLeft') show(shown - 1);
    if (key === 'ArrowRight') show(shown + 1);
  });
  show(last);
}
