// The garden being played, and all that is going on in it at the moment. Only `game` is saved.
import { DayMowers, type Mower } from '../sim/mower';
import { Guests } from '../sim/guests';
import type { GameState } from '../model/types';
import type { Night } from '../sim/night';
import type { Winter } from '../sim/winter';

export class Session {
  night: Night | null = null;
  /** The winter after a season's last night, only to watch: `game` is already in April. */
  winter: Winter | null = null;
  /** Animals passing through, by day and by night. */
  guests = new Guests();
  /** The mowers on the lawn by day. At night they are part of `night`. */
  dayMowers = new DayMowers();
  /** The ids of the hedgehogs marked tonight, in the garden and in the list. Some may not be out. */
  selected: ReadonlySet<number> = new Set();
  speed = 1;
  /** Simulation time not yet stepped, in seconds (see MainLoop). */
  timeToPlay = 0;
  /** No simulation, animations stopped: how the demo opens, or paused with a debug key. Playing on ends it. */
  frozen = false;

  constructor(public game: GameState) {}

  /** By day, when the garden can be changed. */
  isDay(): boolean {
    return !this.night && !this.winter;
  }

  mowersOut(): readonly Mower[] {
    return this.winter ? [] : (this.night?.mowers ?? this.dayMowers.list);
  }

  /** Drops all state of a running night or winter: the night itself, the marked hedgehogs, the speed, the demo's pause. */
  leaveNight(): void {
    this.night = null;
    this.winter = null;
    this.selected = new Set();
    this.speed = 1;
    this.timeToPlay = 0;
    this.frozen = false;
  }
}
