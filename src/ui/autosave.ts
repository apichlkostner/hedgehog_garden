// Saves the garden being played, and warns if that is not possible.
import { $ } from './dom';
import type { GameState } from '../model/types';
import type { Session } from './session';
import { type OpenGarden, addGarden, hasGarden, saveGarden, setCurrent } from '../sim/saves';
import { tr } from '../lang/i18n';

export class Autosave {
  /** A copy of the garden from the last persist(). Never from the middle of a night, unlike the game of the session. */
  private latest: GameState;
  /** Whether `latest` is in the storage. */
  private saved = true;

  /** `gardenId`: in the list of saved ones. `active`: false in the demo, which never touches the player's saves. */
  constructor(
    private readonly session: Session,
    private gardenId: OpenGarden['id'],
    private readonly active: boolean,
  ) {
    this.latest = session.game;
  }

  get currentId(): number | null {
    return this.gardenId;
  }

  /** The garden as it was before the night, if it could not be saved; otherwise null. */
  get unsaved(): GameState | null {
    return this.saved ? null : this.latest;
  }

  /** From now on the session's game belongs to this garden. */
  changeTo(gardenId: OpenGarden['id']): void {
    this.gardenId = gardenId;
  }

  persist(): void {
    if (!this.active) return;
    this.latest = structuredClone(this.session.game);
    this.store();
  }

  private store(): boolean {
    const before = this.saved;
    this.saved = this.gardenId !== null && saveGarden(this.gardenId, this.latest);
    this.showSaved(before);
    return this.saved;
  }

  /** The warning appears once; the mark on the button stays until the garden is saved. */
  private showSaved(before: boolean): void {
    $('gardensBtn').classList.toggle('unsaved', !this.saved);
    if (this.saved !== before) $('saveWarning').hidden = this.saved;
    this.describeSaved();
  }

  /** The mark as text, for the mouse and for screen readers. */
  describeSaved(): void {
    $('gardensBtn').title = this.saved ? '' : tr().page.saveWarning;
  }

  /** Tries once more, after the player made room. A garden that is no longer in the list is added again. */
  saveAgain(): boolean {
    if (this.store()) return true;
    if (this.gardenId !== null && hasGarden(this.gardenId)) return false;
    const id = addGarden(this.latest);
    if (id === null) return false;
    this.gardenId = id;
    setCurrent(id);
    return this.store();
  }
}
