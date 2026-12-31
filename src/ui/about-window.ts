// The window that says who made the game, that AI helped, and which data is processed.
import { CONTACT, GITHUB_PRIVACY_URL } from './contact';
import { tr } from '../lang/i18n';

const dialog = document.getElementById('about') as HTMLDialogElement;

/** The game pauses while the window is open. */
export const aboutOpen = (): boolean => dialog.open;

export function setupAbout(): void {
  document.getElementById('aboutBtn')!.addEventListener('click', () => {
    fill();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  document.getElementById('aboutClose')!.addEventListener('click', () => dialog.close());
}

/** Writes the text in the current language. It can't change while the window is open. */
function fill(): void {
  const m = tr().about;
  const github = link(GITHUB_PRIVACY_URL, m.githubPrivacy);
  const licence = link('three-licence.txt', m.licence); // in public/
  // In a new tab, so that a running night is not lost.
  for (const a of [github, licence]) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  document
    .getElementById('aboutBody')!
    .replaceChildren(
      ...section(m.maker, `${m.contact} `, link(`mailto:${CONTACT.email}`, CONTACT.email)),
      ...section(m.ai),
      ...section(m.software, licence),
      ...section(m.storage),
      ...section(m.hosting, github),
      ...section(m.mail),
      ...section(m.rights, m.rights.others),
      paragraph(m.asOf),
    );
}

/** A heading and its text, and a last line if there is one. */
function section(s: { heading: string; text: string }, ...lastLine: (string | Node)[]): HTMLElement[] {
  const heading = document.createElement('h3');
  heading.textContent = s.heading;
  return [heading, paragraph(s.text), ...(lastLine.length ? [paragraph(...lastLine)] : [])];
}

function paragraph(...content: (string | Node)[]): HTMLElement {
  const p = document.createElement('p');
  p.append(...content);
  return p;
}

function link(href: string, text: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  return a;
}
