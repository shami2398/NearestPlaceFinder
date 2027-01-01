export interface Point {
  readonly x: number;
  readonly y: number;
}

export type DriverStatus = 'available' | 'unavailable';

export interface Driver extends Point {
  readonly id: string;
  readonly status: DriverStatus;
}

export interface Neighbour {
  readonly driver: Driver;
  readonly distance: number;
}

/** Integer coordinates of a grid cell. */
export interface Cell {
  readonly cx: number;
  readonly cy: number;
}

export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** Work counters. Wall-clock time is measured by callers, so searches stay deterministic. */
export interface SearchMetrics {
  /** Every driver looked at, including unavailable ones. */
  driversExamined: number;
  /** Available drivers whose exact distance was computed. */
  distanceCalculations: number;
  /** Occupied cells whose drivers were scanned (0 for brute force). */
  visitedCells: number;
  /** Occupied cells that were looked up, then rejected by their lower bound. */
  prunedCells: number;
  /** Hash-map lookups, including those that found an empty cell. */
  cellLookups: number;
}

export interface SearchResult {
  readonly neighbours: readonly Neighbour[];
  readonly metrics: Readonly<SearchMetrics>;
}
