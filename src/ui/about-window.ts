// The window that says who made the game, that AI helped, and which data is processed.
import { $, paragraph, section } from './dom';
import { CONTACT, GITHUB_PRIVACY_URL } from './contact';
import { tr } from '../lang/i18n';

const dialog = $<HTMLDialogElement>('about');

export function setupAbout(): void {
  $('aboutBtn').addEventListener('click', () => {
    fill();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  $('aboutClose').addEventListener('click', () => dialog.close());
}

/** Writes the text in the current language. It can't change while the window is open. */
function fill(): void {
  const m = tr().about;
  const github = link(GITHUB_PRIVACY_URL, m.githubPrivacy);
  // The files are in public/.
  const three = link('three-licence.txt', m.licences.three);
  const nunito = link('nunito-licence.txt', m.licences.nunito);
  const fredoka = link('fredoka-licence.txt', m.licences.fredoka);
  const caveat = link('caveat-licence.txt', m.licences.caveat);
  // In a new tab, so that a running night is not lost.
  for (const a of [github, three, nunito, fredoka, caveat]) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  $('aboutBody').replaceChildren(
    ...section(m.maker, `${m.contact} `, link(`mailto:${CONTACT.email}`, CONTACT.email)),
    ...section(m.ai),
    ...section(m.software, three, ', ', nunito, ', ', fredoka, ', ', caveat),
    ...section(m.storage),
    ...section(m.hosting, github),
    ...section(m.mail),
    ...section(m.rights, m.rights.others),
    paragraph(m.asOf),
  );
}

function link(href: string, text: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  return a;
}
