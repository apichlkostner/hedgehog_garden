// Measures how crowded a season is: pass `onStep` to runSeason() and read `figures()` afterwards.
import { type Actor, distance, isOut } from '../src/sim/actor';
import { DAWN, type Night } from '../src/sim/night';

/** Two grown hedgehogs this close have met, in tiles. The next meeting counts once they were further apart than APART. */
const MET = 1;
const APART = 2.5;

export interface CrowdFigures {
  /** The most hedgehogs out at once, averaged over the nights. Hoglets that follow their mother are not counted. */
  outAtOnce: number;
  /** How many are out on average before dawn. */
  outOnAverage: number;
  /** Meetings of grown hedgehogs per night. */
  meetings: number;
}

export function crowdRecorder(): { onStep: (night: Night) => void; figures: () => CrowdFigures } {
  let last: Night | null = null;
  let nights = 0;
  let peaks = 0;
  let peak = 0;
  let meetings = 0;
  let steps = 0;
  let total = 0;
  let near = new Set<string>();
  return {
    onStep: (night) => {
      if (night !== last) {
        last = night;
        nights++;
        peaks += peak;
        peak = 0;
        near = new Set();
      }
      const out = night.actors.filter((a) => isOut(a) && !a.mother);
      peak = Math.max(peak, out.length);
      if (night.phase < DAWN) {
        steps++;
        total += out.length;
      }
      const grown = out.filter((a: Actor) => !a.rec.hoglet);
      grown.forEach((a, i) => {
        for (const b of grown.slice(0, i)) {
          const pair = `${a.rec.id} ${b.rec.id}`;
          const d = distance(a, b);
          if (d > APART) near.delete(pair);
          else if (d < MET && !near.has(pair)) {
            near.add(pair);
            meetings++;
          }
        }
      });
    },
    figures: () => ({ outAtOnce: (peaks + peak) / nights, outOnAverage: total / steps, meetings: meetings / nights }),
  };
}
