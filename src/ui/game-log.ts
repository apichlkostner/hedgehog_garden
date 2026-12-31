// The log below the garden: what has happened, with the newest at the end.
import { $ } from './dom';
import type { Msg } from '../model/messages';
import type { Session } from './session';
import { messageHtml } from './message-html';

export class GameLog {
  constructor(private readonly session: Session) {}

  write(message: Msg): void {
    const { game } = this.session;
    game.log.push({ night: game.night, year: game.year, message });
    if (game.log.length > 150) game.log.splice(0, game.log.length - 150);
    this.render();
  }

  render(): void {
    const el = $('log');
    el.innerHTML = this.session.game.log
      .slice(-60)
      .map((e) => `<div>${e.message ? messageHtml(e.message) : (e.msg ?? '')}</div>`)
      .join('');
    el.scrollTop = el.scrollHeight;
  }
}
