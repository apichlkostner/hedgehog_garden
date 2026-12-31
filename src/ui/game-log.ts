// The log below the garden: what has happened, with the newest at the end.
import { $ } from './dom';
import type { Msg } from '../model/messages';
import type { Session } from './session';
import { messageHtml } from './message-html';

/** How many entries are saved, and how many of them are shown. */
const KEPT = 150;
const SHOWN = 60;

export class GameLog {
  constructor(private readonly session: Session) {}

  write(message: Msg): void {
    const { game } = this.session;
    game.log.push({ night: game.night, year: game.year, message });
    if (game.log.length > KEPT) game.log.splice(0, game.log.length - KEPT);
    this.render();
  }

  render(): void {
    const el = $('log');
    el.innerHTML = this.session.game.log
      .slice(-SHOWN)
      .map(({ message, msg: text }) => `<div>${message ? messageHtml(message) : (text ?? '')}</div>`)
      .join('');
    el.scrollTop = el.scrollHeight;
  }
}
