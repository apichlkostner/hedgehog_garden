// Language selection and access to the current dictionary.
// Only UI code uses this: the simulation and game logic stay language-free.
import { de } from './de';
import { en, type Messages } from './en';
import type { Msg } from '../model/messages';

/** All available languages. To add one, create src/lang/xx.ts typed as Messages and list it here. */
const DICTS = { en, de } satisfies Record<string, Messages>;

export type Lang = keyof typeof DICTS;
export const LANGS = Object.keys(DICTS) as Lang[];

// A preference, not game state: kept outside GameState, so it is the same for all gardens.
const LANG_KEY = 'hedgehog-garden-lang';

const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in DICTS;

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage disabled */
  }
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = l.slice(0, 2).toLowerCase();
    if (isLang(base)) return base;
  }
  return 'en';
}

let lang: Lang = detectLang();
const listeners: (() => void)[] = [];

export const getLang = (): Lang => lang;

/** The messages of the current language. */
export const tr = (): Messages => DICTS[lang];

/** Turn a language-free message into text in the current language. Empty if an imported log has a broken one. */
export function formatMsg(m: Msg): string {
  // TypeScript cannot pair the key with its params type through a union; Msg guarantees they match.
  if (!Object.hasOwn(tr().log, m.key)) return '';
  try {
    return (tr().log[m.key] as (p: Msg['params']) => string)(m.params);
  } catch {
    return '';
  }
}

/** A language's own name ("Deutsch"), for the switcher. */
export const langName = (l: Lang): string => DICTS[l].langName;

export function setLang(l: Lang): void {
  if (l === lang) return;
  lang = l;
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {
    /* storage disabled */
  }
  for (const fn of listeners) fn();
}

export function onLangChange(fn: () => void): void {
  listeners.push(fn);
}

/** Fill the static page texts: every element with data-i18n="key" gets tr().page[key]. */
export function translatePage(): void {
  const page = tr().page;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const k = el.dataset.i18n as keyof typeof page;
    if (k in page) el.textContent = page[k];
  }
  document.documentElement.lang = lang;
  document.title = page.appTitle;
}
