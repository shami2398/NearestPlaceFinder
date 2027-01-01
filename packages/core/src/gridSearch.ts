import {
  cellBounds,
  cellKey,
  cellOf,
  countCells,
  parseCellKey,
  ringLimits,
  ringOf,
  ringStrips,
  squaredCellLowerBound,
  squaredRangesLowerBound,
  type CellRange,
} from './cellGeometry';
import { createMetrics, evaluateDriver, reportedKthDistance } from './evaluateDriver';
import type { GridIndex } from './gridIndex';
import { KNearestHeap } from './kNearestHeap';
import type { CellBound, StopReason, TraceRecorder } from './trace/events';
import type { Cell, Driver, Point, SearchMetrics, SearchResult } from './types';
import { assertValidK, assertValidPoint } from './validation';

/** Lookups always allowed before falling back to a sweep, even on tiny indexes. */
const MIN_LOOKUP_BUDGET = 256;

interface OccupiedCell {
  readonly cell: Cell;
  readonly key: string;
  readonly drivers: readonly Driver[];
  readonly squaredLowerBound: number;
}

/**
 * K-nearest search by ring expansion with branch-and-bound.
 *
 * Why stopping is safe: a ring's lower bound is the minimum possible distance to
 * any of its cells inside the occupied range. Clamping a cell of ring r + 1 one
 * step towards the query gives a cell of ring r, still in that range and no
 * farther away, so ring bounds never decrease. Once a ring's bound is strictly
 * greater than the Kth distance, so is the bound of every occupied cell in that
 * ring and all later ones. Cells pruned earlier stay pruned because the Kth
 * distance only shrinks. Hence every unvisited occupied cell is too far away.
 *
 * All comparisons are strict: a cell exactly at the Kth distance may hold a tied
 * driver with a smaller id, so it must still be explored.
 */
export function gridSearch(
  index: GridIndex,
  query: Point,
  k: number,
  record?: TraceRecorder,
): SearchResult {
  assertValidPoint(query, 'Query');
  assertValidK(k);

  const { cellSize, occupiedRange } = index;
  const heap = new KNearestHeap(k);
  const metrics = createMetrics();
  const centre = cellOf(query, cellSize);
  const visitedKeys = new Set<string>(); // Only filled while tracing.

  record?.({ type: 'SEARCH_STARTED', algorithm: 'grid', query, k });
  record?.({ type: 'QUERY_CELL_IDENTIFIED', cell: centre, bounds: cellBounds(centre, cellSize) });

  const processCells = (cells: readonly OccupiedCell[]): void => {
    for (const { cell, key, drivers, squaredLowerBound } of cells) {
      const ring = ringOf(centre, cell);
      const lowerBound = Math.sqrt(squaredLowerBound);
      if (squaredLowerBound > heap.squaredKthDistance) {
        metrics.prunedCells++;
        record?.({
          type: 'CELL_PRUNED',
          cell,
          ring,
          lowerBound,
          kthDistance: Math.sqrt(heap.squaredKthDistance),
        });
        continue;
      }
      metrics.visitedCells++;
      if (record) {
        visitedKeys.add(key);
        record({
          type: 'CELL_EXPLORED',
          cell,
          ring,
          lowerBound,
          kthDistance: reportedKthDistance(heap),
          driverCount: drivers.length,
        });
      }
      for (const driver of drivers) evaluateDriver(driver, query, heap, metrics, record);
    }
  };

  if (occupiedRange) {
    const lookupBudget = Math.max(MIN_LOOKUP_BUDGET, index.cells.size);
    const { first, last } = ringLimits(centre, occupiedRange);

    for (let ring = first; ring <= last; ring++) {
      const strips = ringStrips(centre, ring, occupiedRange);
      const squaredRingBound = squaredRangesLowerBound(query, strips, cellSize);
      if (squaredRingBound > heap.squaredKthDistance) break;

      // Sparse data can leave huge numbers of empty cells between drivers. Once
      // probing them would cost more than listing the occupied cells, list those.
      if (metrics.cellLookups + countCells(strips) > lookupBudget) {
        const cells = remainingOccupiedCells(index, query, centre, ring);
        record?.({
          type: 'OCCUPIED_SWEEP_STARTED',
          fromRing: ring,
          kthDistance: reportedKthDistance(heap),
          occupiedCells: cells.map(toCellBound),
        });
        processCells(cells);
        break;
      }

      const cells = lookUpCells(index, query, strips, metrics);
      record?.({
        type: 'RING_STARTED',
        ring,
        lowerBound: Math.sqrt(squaredRingBound),
        kthDistance: reportedKthDistance(heap),
        occupiedCells: cells.map(toCellBound),
      });
      processCells(cells);
    }
  }

  if (record) {
    record({
      type: 'SEARCH_STOPPED',
      reason: stopReason(index, metrics),
      kthDistance: reportedKthDistance(heap),
      nearestUnvisitedCell: findNearestUnvisitedCell(index, query, visitedKeys),
    });
  }
  const neighbours = heap.toNeighbours();
  record?.({ type: 'RESULT_FINALIZED', neighbours });
  return { neighbours, metrics };
}

const toCellBound = ({ cell, squaredLowerBound }: OccupiedCell): CellBound => ({
  cell,
  lowerBound: Math.sqrt(squaredLowerBound),
});

/** Closest cells first, so the Kth distance shrinks early and prunes more. */
function byLowerBound(a: OccupiedCell, b: OccupiedCell): number {
  return (
    a.squaredLowerBound - b.squaredLowerBound || a.cell.cy - b.cell.cy || a.cell.cx - b.cell.cx
  );
}

function lookUpCells(
  index: GridIndex,
  query: Point,
  strips: readonly CellRange[],
  metrics: SearchMetrics,
): OccupiedCell[] {
  const found: OccupiedCell[] = [];
  for (const strip of strips) {
    for (let cy = strip.minCy; cy <= strip.maxCy; cy++) {
      for (let cx = strip.minCx; cx <= strip.maxCx; cx++) {
        metrics.cellLookups++;
        const key = cellKey(cx, cy);
        const drivers = index.cells.get(key);
        if (!drivers) continue;
        const cell = { cx, cy };
        const squaredLowerBound = squaredCellLowerBound(query, cell, index.cellSize);
        found.push({ cell, key, drivers, squaredLowerBound });
      }
    }
  }
  return found.sort(byLowerBound);
}

function remainingOccupiedCells(
  index: GridIndex,
  query: Point,
  centre: Cell,
  fromRing: number,
): OccupiedCell[] {
  const found: OccupiedCell[] = [];
  for (const [key, drivers] of index.cells) {
    const cell = parseCellKey(key);
    if (ringOf(centre, cell) < fromRing) continue;
    const squaredLowerBound = squaredCellLowerBound(query, cell, index.cellSize);
    found.push({ cell, key, drivers, squaredLowerBound });
  }
  return found.sort(byLowerBound);
}

function stopReason(index: GridIndex, metrics: SearchMetrics): StopReason {
  if (index.cells.size === 0) return 'NO_DRIVERS';
  return metrics.visitedCells === index.cells.size
    ? 'ALL_OCCUPIED_CELLS_VISITED'
    : 'LOWER_BOUND_EXCEEDS_KTH';
}

/**
 * Exact minimum over every unvisited occupied cell. It costs O(occupied cells),
 * so only traced runs compute it, as evidence; the search relies on ring bounds.
 */
function findNearestUnvisitedCell(
  index: GridIndex,
  query: Point,
  visitedKeys: ReadonlySet<string>,
): CellBound | null {
  let nearest: OccupiedCell | null = null;
  for (const [key, drivers] of index.cells) {
    if (visitedKeys.has(key)) continue;
    const cell = parseCellKey(key);
    const squaredLowerBound = squaredCellLowerBound(query, cell, index.cellSize);
    const candidate = { cell, key, drivers, squaredLowerBound };
    if (!nearest || byLowerBound(candidate, nearest) < 0) nearest = candidate;
  }
  return nearest && toCellBound(nearest);
}
