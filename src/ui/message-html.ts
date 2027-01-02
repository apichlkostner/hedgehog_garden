// A message of the log or the morning report as HTML: its text with an icon in front.
// Not in icons.ts, because the dictionaries import that and formatMsg() needs the dictionaries.
import { type IconName, icon } from '../art/icons';
import { formatMsg } from '../lang/i18n';
import type { Msg, MsgKey } from '../model/messages';

/** One picture for all messages of a kind, so that the log is quick to scan. */
const LOG_ICONS: Record<Exclude<MsgKey, 'forecast'>, IconName | null> = {
  newHog: 'hedgehog',
  visitor: 'hedgehog',
  passedSafely: 'hedgehog',
  grownUp: 'hedgehog',
  hogletOut: 'hoglet',
  familyOut: 'hoglet',
  courting: 'love',
  mated: 'love',
  litter: 'hoglet',
  foundYoung: 'hoglet',
  dusk: 'moon',
  wakesUp: 'moon',
  morning: 'sun',
  thirstyLeft: 'drop',
  thirstyHome: 'drop',
  quarrel: 'exclamation',
  quarrelMet: 'exclamation',
  quarrels: 'exclamation',
  movedIn: 'house',
  evicted: 'house',
  fellIn: 'warning',
  mowerHurt: 'warning',
  trapHurt: 'warning',
  ateBait: 'warning',
  searchYoung: 'drone',
  droneRescue: 'drone',
  youngRescue: 'drone',
  signs: 'exclamation',
  fellIll: 'warning',
  centreCalled: 'heart',
  sickFound: 'drone',
  sickRescue: 'drone',
  feederDirty: 'warning',
  feederCleaned: 'drop',
  backAgain: 'heart',
  allBackAgain: 'heart',
  welcome: 'sprout',
  freshGarden: 'sprout',
  tip: 'bulb',
  dangers: 'magnifier',
  insectsDying: 'beetle',
  pelletsGone: 'trowel',
  trapGone: 'trowel',
  ratPoisonGone: 'trowel',
  houseSafe: 'plaque',
  plaqueGone: 'plaque',
  plaqueUp: 'plaque',
  firstTasksDone: 'sprout',
  quiet: null,
};

/** Empty if an imported log has a broken message. Its parameters never become part of the icon's name. */
export function messageHtml(m: Msg): string {
  const text = formatMsg(m);
  if (!text) return '';
  const name = m.key === 'forecast' ? (m.params.weather === 'rain' ? 'rain' : 'dry') : LOG_ICONS[m.key];
  return name ? `${icon(name)} ${text}` : text;
}
