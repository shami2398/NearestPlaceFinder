import { squaredDistanceToBounds } from './distance';
import type { Bounds, Cell, Point } from './types';

export const cellKey = (cx: number, cy: number): string => `${cx},${cy}`;

export function parseCellKey(key: string): Cell {
  const comma = key.indexOf(',');
  return { cx: Number(key.slice(0, comma)), cy: Number(key.slice(comma + 1)) };
}

/**
 * floor(value / cellSize), corrected when division rounding lands one cell off.
 * This guarantees index * cellSize <= value < (index + 1) * cellSize in the same
 * floating-point arithmetic used by cellBounds, so a cell's lower bound can never
 * overestimate the distance to a driver stored in it.
 */
function cellIndex(value: number, cellSize: number): number {
  const index = Math.floor(value / cellSize);
  if (value < index * cellSize) return index - 1;
  if (value >= (index + 1) * cellSize) return index + 1;
  return index;
}

export function cellOf(point: Point, cellSize: number): Cell {
  return { cx: cellIndex(point.x, cellSize), cy: cellIndex(point.y, cellSize) };
}

/** Inclusive rectangle of cells. */
export interface CellRange {
  readonly minCx: number;
  readonly maxCx: number;
  readonly minCy: number;
  readonly maxCy: number;
}

export function rangeBounds(range: CellRange, cellSize: number): Bounds {
  return {
    minX: range.minCx * cellSize,
    maxX: (range.maxCx + 1) * cellSize,
    minY: range.minCy * cellSize,
    maxY: (range.maxCy + 1) * cellSize,
  };
}

export function cellBounds({ cx, cy }: Cell, cellSize: number): Bounds {
  return rangeBounds({ minCx: cx, maxCx: cx, minCy: cy, maxCy: cy }, cellSize);
}

/** Smallest possible squared distance from the query to anything in the cell. */
export function squaredCellLowerBound(query: Point, cell: Cell, cellSize: number): number {
  return squaredDistanceToBounds(query, cellBounds(cell, cellSize));
}

/** Ring number of a cell around a centre (Chebyshev distance). */
export function ringOf(centre: Cell, cell: Cell): number {
  return Math.max(Math.abs(cell.cx - centre.cx), Math.abs(cell.cy - centre.cy));
}

/** First and last rings around the centre that touch the occupied range. */
export function ringLimits(centre: Cell, occupied: CellRange): { first: number; last: number } {
  return {
    first: Math.max(
      0,
      occupied.minCx - centre.cx,
      centre.cx - occupied.maxCx,
      occupied.minCy - centre.cy,
      centre.cy - occupied.maxCy,
    ),
    last: Math.max(
      Math.abs(occupied.minCx - centre.cx),
      Math.abs(occupied.maxCx - centre.cx),
      Math.abs(occupied.minCy - centre.cy),
      Math.abs(occupied.maxCy - centre.cy),
    ),
  };
}

/**
 * A ring as at most four non-overlapping strips, clipped to the occupied range.
 * Clipping matters: space where no driver exists contributes neither lookups
 * nor a misleadingly small lower bound.
 */
export function ringStrips({ cx, cy }: Cell, ring: number, occupied: CellRange): CellRange[] {
  const strips: CellRange[] =
    ring === 0
      ? [{ minCx: cx, maxCx: cx, minCy: cy, maxCy: cy }]
      : [
          { minCx: cx - ring, maxCx: cx + ring, minCy: cy - ring, maxCy: cy - ring },
          { minCx: cx - ring, maxCx: cx + ring, minCy: cy + ring, maxCy: cy + ring },
          { minCx: cx - ring, maxCx: cx - ring, minCy: cy - ring + 1, maxCy: cy + ring - 1 },
          { minCx: cx + ring, maxCx: cx + ring, minCy: cy - ring + 1, maxCy: cy + ring - 1 },
        ];
  return strips
    .map((strip) => ({
      minCx: Math.max(strip.minCx, occupied.minCx),
      maxCx: Math.min(strip.maxCx, occupied.maxCx),
      minCy: Math.max(strip.minCy, occupied.minCy),
      maxCy: Math.min(strip.maxCy, occupied.maxCy),
    }))
    .filter((strip) => strip.minCx <= strip.maxCx && strip.minCy <= strip.maxCy);
}

export function countCells(ranges: readonly CellRange[]): number {
  return ranges.reduce(
    (total, r) => total + (r.maxCx - r.minCx + 1) * (r.maxCy - r.minCy + 1),
    0,
  );
}

/** Smallest possible squared distance to any cell in the ranges (Infinity if none). */
export function squaredRangesLowerBound(
  query: Point,
  ranges: readonly CellRange[],
  cellSize: number,
): number {
  return ranges.reduce(
    (best, range) => Math.min(best, squaredDistanceToBounds(query, rangeBounds(range, cellSize))),
    Infinity,
  );
}
