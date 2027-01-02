// The window with the help: the controls, and how the game works. It also leads to the tour.
import { $, element, section } from './dom';
import type { Control } from '../lang/en';
import { startTour } from './tour';
import { tr } from '../lang/i18n';

const dialog = $<HTMLDialogElement>('help');

/** `isDay`: the tour shows the tools, which are only there by day. */
export function setupHelp(isDay: () => boolean): void {
  $('helpBtn').addEventListener('click', () => {
    fill();
    $('tourBtn').hidden = !isDay();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  $('helpClose').addEventListener('click', () => dialog.close());
  $('tourBtn').addEventListener('click', () => {
    dialog.close();
    startTour();
  });
}

/** Writes the text in the current language. It can't change while the window is open. */
function fill(): void {
  const { controls, topics } = tr().help;
  $('helpBody').replaceChildren(
    ...controls.flatMap(({ heading, keys }) => [element('h3', '', heading), controlList(keys)]),
    ...topics.flatMap((topic) => section(topic)),
  );
}

/** What to do, and what it is good for. */
function controlList(keys: readonly Control[]): HTMLElement {
  const list = element('dl', '');
  list.append(...keys.flatMap(([key, effect]) => [element('dt', '', key), element('dd', '', effect)]));
  return list;
}
