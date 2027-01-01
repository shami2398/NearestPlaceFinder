import { cellKey, type Cell, type CellBound, type TraceEvent } from '@npf/core';

export type CellState =
  /** Found in the current ring, but not decided yet. */
  | 'waiting'
  | 'explored'
  | 'pruned'
  /** The nearest occupied cell the finished search never needed. */
  | 'unvisited';

export interface CellView extends CellBound {
  readonly key: string;
  readonly state: CellState;
}

export interface Candidate {
  readonly driverId: string;
  readonly distance: number;
}

export type LiveMetrics = Record<
  'driversExamined' | 'distanceCalculations' | 'visitedCells' | 'prunedCells',
  number
>;

export type StopEvent = Extract<TraceEvent, { type: 'SEARCH_STOPPED' }>;

/** Everything shown at one step of a search. */
export interface Frame {
  /** The event this step shows. */
  readonly event: TraceEvent;
  readonly queryCell: Cell | null;
  readonly ring: number | null;
  readonly cells: ReadonlyMap<string, CellView>;
  /** The cell being explored or pruned. */
  readonly activeCellKey: string | null;
  /** The driver being measured or skipped. */
  readonly activeDriverId: string | null;
  readonly examinedIds: ReadonlySet<string>;
  /** Best drivers so far, nearest first. */
  readonly candidates: readonly Candidate[];
  readonly kthDistance: number | null;
  readonly metrics: LiveMetrics;
  /** The stopping decision, once it has been made. */
  readonly stop: StopEvent | null;
  readonly isFinished: boolean;
}

/**
 * Rebuilds the state after the first `step` events (1 to events.length). It only
 * uses what those events say, so stepping backwards is exact and the picture
 * cannot show anything the search did not do.
 */
export function replay(events: readonly TraceEvent[], step: number): Frame {
  const cells = new Map<string, CellView>();
  const examinedIds = new Set<string>();
  const metrics: LiveMetrics = {
    driversExamined: 0,
    distanceCalculations: 0,
    visitedCells: 0,
    prunedCells: 0,
  };
  let queryCell: Cell | null = null;
  let ring: number | null = null;
  let activeCellKey: string | null = null;
  let activeDriverId: string | null = null;
  let candidates: readonly Candidate[] = [];
  let kthDistance: number | null = null;
  let stop: StopEvent | null = null;
  let isFinished = false;

  const setCell = ({ cell, lowerBound }: CellBound, state: CellState): string => {
    const key = cellKey(cell.cx, cell.cy);
    cells.set(key, { key, cell, lowerBound, state });
    return key;
  };

  for (const event of events.slice(0, step)) {
    switch (event.type) {
      case 'SEARCH_STARTED':
        break;
      case 'QUERY_CELL_IDENTIFIED':
        queryCell = event.cell;
        break;
      case 'RING_STARTED':
      case 'OCCUPIED_SWEEP_STARTED':
        ring = event.type === 'RING_STARTED' ? event.ring : null;
        activeCellKey = null;
        activeDriverId = null;
        for (const bound of event.occupiedCells) setCell(bound, 'waiting');
        break;
      case 'CELL_EXPLORED':
        metrics.visitedCells++;
        activeCellKey = setCell(event, 'explored');
        activeDriverId = null;
        break;
      case 'CELL_PRUNED':
        metrics.prunedCells++;
        activeCellKey = setCell(event, 'pruned');
        activeDriverId = null;
        break;
      case 'DRIVER_SKIPPED':
        metrics.driversExamined++;
        examinedIds.add(event.driverId);
        activeDriverId = event.driverId;
        break;
      case 'DISTANCE_CALCULATED':
        metrics.driversExamined++;
        metrics.distanceCalculations++;
        examinedIds.add(event.driverId);
        activeDriverId = event.driverId;
        break;
      case 'TOP_K_UPDATED':
        candidates = event.candidates;
        kthDistance = event.kthDistance;
        break;
      case 'SEARCH_STOPPED':
        stop = event;
        ring = null;
        activeCellKey = null;
        activeDriverId = null;
        // May already be drawn as pruned, which says more about it.
        if (event.nearestUnvisitedCell) {
          const { cx, cy } = event.nearestUnvisitedCell.cell;
          if (!cells.has(cellKey(cx, cy))) setCell(event.nearestUnvisitedCell, 'unvisited');
        }
        break;
      case 'RESULT_FINALIZED':
        isFinished = true;
        break;
    }
  }

  const event = events[step - 1];
  if (!event) throw new RangeError(`Step ${step} is outside 1 to ${events.length}`);
  return {
    event,
    queryCell,
    ring,
    cells,
    activeCellKey,
    activeDriverId,
    examinedIds,
    candidates,
    kthDistance,
    metrics,
    stop,
    isFinished,
  };
}
