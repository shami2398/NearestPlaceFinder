import type { Bounds, Cell, Neighbour, Point } from '../types';

export interface CellBound {
  readonly cell: Cell;
  /** Minimum possible distance from the query to the cell. */
  readonly lowerBound: number;
}

export type StopReason =
  /** Every unvisited occupied cell is strictly farther than the Kth distance. */
  | 'LOWER_BOUND_EXCEEDS_KTH'
  | 'ALL_OCCUPIED_CELLS_VISITED'
  | 'ALL_DRIVERS_SCANNED'
  | 'NO_DRIVERS';

/**
 * Emitted by the real searches as they run. Distances are Euclidean, and
 * kthDistance is null while fewer than K candidates are held (Infinity would
 * not survive JSON).
 */
export type TraceEvent =
  | {
      readonly type: 'SEARCH_STARTED';
      readonly algorithm: 'brute-force' | 'grid';
      readonly query: Point;
      readonly k: number;
    }
  | { readonly type: 'QUERY_CELL_IDENTIFIED'; readonly cell: Cell; readonly bounds: Bounds }
  | {
      readonly type: 'RING_STARTED';
      readonly ring: number;
      readonly lowerBound: number;
      readonly kthDistance: number | null;
      readonly occupiedCells: readonly CellBound[];
    }
  | {
      /** Rings became too sparse, so remaining occupied cells are ranked directly. */
      readonly type: 'OCCUPIED_SWEEP_STARTED';
      readonly fromRing: number;
      readonly kthDistance: number | null;
      readonly occupiedCells: readonly CellBound[];
    }
  | {
      readonly type: 'CELL_EXPLORED';
      readonly cell: Cell;
      readonly ring: number;
      readonly lowerBound: number;
      readonly kthDistance: number | null;
      readonly driverCount: number;
    }
  | {
      readonly type: 'CELL_PRUNED';
      readonly cell: Cell;
      readonly ring: number;
      readonly lowerBound: number;
      readonly kthDistance: number;
    }
  | { readonly type: 'DRIVER_SKIPPED'; readonly driverId: string }
  | {
      readonly type: 'DISTANCE_CALCULATED';
      readonly driverId: string;
      readonly distance: number;
      readonly kthDistance: number | null;
      readonly accepted: boolean;
    }
  | {
      readonly type: 'TOP_K_UPDATED';
      readonly candidates: readonly { readonly driverId: string; readonly distance: number }[];
      readonly kthDistance: number | null;
    }
  | {
      readonly type: 'SEARCH_STOPPED';
      readonly reason: StopReason;
      readonly kthDistance: number | null;
      /** Closest occupied cell never visited: the evidence that stopping is safe. */
      readonly nearestUnvisitedCell: CellBound | null;
    }
  | { readonly type: 'RESULT_FINALIZED'; readonly neighbours: readonly Neighbour[] };

/** Receives events. Searches do no tracing work at all when it is absent. */
export type TraceRecorder = (event: TraceEvent) => void;
