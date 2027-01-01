import { cellKey, cellOf, type CellRange } from './cellGeometry';
import type { Driver } from './types';
import { assertValidCellSize, assertValidDrivers } from './validation';

/**
 * Immutable HashMap grid. Each driver is stored in exactly one cell. Unavailable
 * drivers are indexed too and filtered at query time, so a status change would
 * not require moving anything between cells.
 */
export class GridIndex {
  readonly cells: ReadonlyMap<string, readonly Driver[]>;
  /** Bounding range of the occupied cells, or null when there are no drivers. */
  readonly occupiedRange: CellRange | null;

  constructor(
    drivers: readonly Driver[],
    readonly cellSize: number,
  ) {
    assertValidCellSize(cellSize);
    assertValidDrivers(drivers);

    const cells = new Map<string, Driver[]>();
    let minCx = Infinity;
    let maxCx = -Infinity;
    let minCy = Infinity;
    let maxCy = -Infinity;
    for (const driver of drivers) {
      const { cx, cy } = cellOf(driver, cellSize);
      const key = cellKey(cx, cy);
      const bucket = cells.get(key);
      if (bucket) bucket.push(driver);
      else cells.set(key, [driver]);
      minCx = Math.min(minCx, cx);
      maxCx = Math.max(maxCx, cx);
      minCy = Math.min(minCy, cy);
      maxCy = Math.max(maxCy, cy);
    }
    this.cells = cells;
    this.occupiedRange = drivers.length === 0 ? null : { minCx, maxCx, minCy, maxCy };
  }
}
