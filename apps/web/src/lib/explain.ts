import type { Cell, Driver, Point, TraceEvent } from '@npf/core';
import type { Candidate, StopEvent } from './replay';

export interface Explanation {
  readonly title: string;
  readonly text: string;
}

const MAX_LISTED = 5;

/** Up to two decimals, without trailing zeros. For coordinates. */
const short = (value: number): string => String(Number(value.toFixed(2)));

/** Two distances with enough decimals that different values never look equal. */
export function comparable(a: number, b: number): [string, string] {
  for (const digits of [2, 4, 6, 9, 12]) {
    const texts: [string, string] = [a.toFixed(digits), b.toFixed(digits)];
    if (a === b || texts[0] !== texts[1]) return texts;
  }
  return [String(a), String(b)];
}

const cellName = ({ cx, cy }: Cell): string => `(${cx}, ${cy})`;
const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;

function list(candidates: readonly Candidate[]): string {
  const shown = candidates.slice(0, MAX_LISTED).map((c) => `${c.driverId} ${c.distance.toFixed(2)}`);
  const hidden = candidates.length - shown.length;
  return shown.join(', ') + (hidden > 0 ? ` and ${hidden} more` : '');
}

const NOT_ENOUGH = 'Fewer than K candidates are held';

/** Describes one event in plain words, using only the numbers the search reported. */
export function explain(
  event: TraceEvent,
  query: Point,
  k: number,
  driversById: ReadonlyMap<string, Driver>,
): Explanation {
  switch (event.type) {
    case 'SEARCH_STARTED':
      return {
        title: 'Start',
        text:
          `Find the ${k === 1 ? 'nearest available driver' : `${k} nearest available drivers`} to ` +
          `(${short(query.x)}, ${short(query.y)}) ` +
          (event.algorithm === 'grid'
            ? 'by searching outwards from the query, one ring of cells at a time.'
            : 'by checking every driver in the dataset.'),
      };

    case 'QUERY_CELL_IDENTIFIED': {
      const { minX, maxX, minY, maxY } = event.bounds;
      return {
        title: `Query cell ${cellName(event.cell)}`,
        text:
          `Dividing by the cell size puts the query in cell ${cellName(event.cell)}, which covers ` +
          `x from ${short(minX)} to ${short(maxX)} and y from ${short(minY)} to ${short(maxY)}. This is ring 0.`,
      };
    }

    case 'RING_STARTED': {
      const found =
        event.occupiedCells.length === 0
          ? 'It has no occupied cells, so there is nothing to scan.'
          : `It has ${plural(event.occupiedCells.length, 'occupied cell')}, checked nearest first.`;
      if (event.kthDistance === null) {
        return {
          title: `Ring ${event.ring}`,
          text: `${NOT_ENOUGH}, so the search looks at ring ${event.ring}. ${found}`,
        };
      }
      const [bound, kth] = comparable(event.lowerBound, event.kthDistance);
      return {
        title: `Ring ${event.ring}`,
        text:
          `K candidates are held, but ring ${event.ring} could be as close as ${bound}, which is ` +
          `not beyond the Kth distance of ${kth}. Stopping now would not be safe. ${found}`,
      };
    }

    case 'OCCUPIED_SWEEP_STARTED':
      return {
        title: 'Switch to occupied cells',
        text:
          `The drivers are so spread out that checking whole rings would mostly find empty cells. ` +
          `The remaining ${plural(event.occupiedCells.length, 'occupied cell')} are ranked by distance instead.`,
      };

    case 'CELL_EXPLORED': {
      const title = `Explore cell ${cellName(event.cell)}`;
      const scan = `Scan its ${plural(event.driverCount, 'driver')}.`;
      if (event.kthDistance === null) {
        return { title, text: `${NOT_ENOUGH}, so this cell must be checked. ${scan}` };
      }
      const [bound, kth] = comparable(event.lowerBound, event.kthDistance);
      return {
        title,
        text:
          event.lowerBound === event.kthDistance
            ? `The cell could hold a driver exactly at the Kth distance of ${kth}, which would win a tie if its id is smaller. ${scan}`
            : `The cell could hold a driver as close as ${bound}, nearer than the Kth distance of ${kth}. ${scan}`,
      };
    }

    case 'CELL_PRUNED': {
      const [bound, kth] = comparable(event.lowerBound, event.kthDistance);
      return {
        title: `Prune cell ${cellName(event.cell)}`,
        text: `Nothing in this cell can be closer than ${bound}, which is farther than the Kth distance of ${kth}. Its drivers are not checked.`,
      };
    }

    case 'DRIVER_SKIPPED':
      return {
        title: `Skip ${event.driverId}`,
        text: `${event.driverId} is unavailable, so no distance is calculated.`,
      };

    case 'DISTANCE_CALCULATED': {
      const { driverId, distance, kthDistance, accepted } = event;
      const { x, y } = driversById.get(driverId)!;
      const formula =
        `√((${short(x)} − ${short(query.x)})² + (${short(y)} − ${short(query.y)})²)`.replaceAll(
          '− -',
          '+ ',
        );
      const measured = `${formula} = ${distance.toFixed(2)}.`;
      const title = `Measure ${driverId}: ${distance.toFixed(2)}`;
      if (kthDistance === null) {
        return { title, text: `${measured} ${NOT_ENOUGH}, so it is added.` };
      }
      if (distance === kthDistance) {
        return {
          title,
          text: `${measured} That ties with the Kth candidate. The smaller id wins, so ${driverId} ${accepted ? 'replaces it' : 'is not kept'}.`,
        };
      }
      const [own, kth] = comparable(distance, kthDistance);
      const subject = own === distance.toFixed(2) ? 'That' : `More exactly, ${own}`;
      return {
        title,
        text: accepted
          ? `${measured} ${subject} is nearer than the Kth distance of ${kth}, so it replaces the farthest candidate.`
          : `${measured} ${subject} is farther than the Kth distance of ${kth}, so it is not kept.`,
      };
    }

    case 'TOP_K_UPDATED':
      return {
        title: 'Update candidates',
        text:
          `Nearest so far: ${list(event.candidates)}. ` +
          (event.kthDistance === null
            ? `That is ${event.candidates.length} of ${k}, so there is no Kth distance yet.`
            : `The Kth distance is now ${event.kthDistance.toFixed(2)}.`),
      };

    case 'SEARCH_STOPPED':
      return { title: 'Stop', text: explainStop(event) };

    case 'RESULT_FINALIZED':
      return {
        title: 'Result',
        text:
          event.neighbours.length === 0
            ? 'There are no available drivers.'
            : `Nearest: ${list(event.neighbours.map((n) => ({ driverId: n.driver.id, distance: n.distance })))}.` +
              (event.neighbours.length < k
                ? ` Only ${plural(event.neighbours.length, 'driver')} available, fewer than K = ${k}.`
                : ''),
      };
  }
}

/** The stopping decision, shown both as a step and in the finished view. */
export function explainStop(event: StopEvent): string {
  const { reason, kthDistance, nearestUnvisitedCell } = event;
  if (reason === 'NO_DRIVERS') return 'The dataset is empty.';
  if (reason === 'ALL_DRIVERS_SCANNED') return 'Every driver was checked.';
  if (!nearestUnvisitedCell || kthDistance === null) return 'Every occupied cell was visited.';
  const [bound, kth] = comparable(nearestUnvisitedCell.lowerBound, kthDistance);
  return `The nearest unvisited occupied cell, ${cellName(nearestUnvisitedCell.cell)}, is at least ${bound} away. The Kth distance is ${kth}, so no remaining cell can improve the result.`;
}
