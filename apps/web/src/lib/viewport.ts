import type { Bounds, Point } from '@npf/core';

export const VIEW_SIZE = 720;
/** Beyond this many cells per side, grid lines would be too dense to read. */
const MAX_CELLS_PER_SIDE = 80;

/** A square world area mapped onto a VIEW_SIZE square, with y pointing up. */
export interface Viewport extends Bounds {
  readonly scale: number;
}

/** Fits the points with a margin. Independent of cell size, so changing it never moves drivers. */
export function fitViewport(points: readonly Point[]): Viewport {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const side = Math.max(maxX - minX, maxY - minY, 10) * 1.3;
  const left = (minX + maxX - side) / 2;
  const bottom = (minY + maxY - side) / 2;
  return {
    minX: left,
    maxX: left + side,
    minY: bottom,
    maxY: bottom + side,
    scale: VIEW_SIZE / side,
  };
}

/** The scenario's usual view, widened only when the query lies outside it. */
export function viewportFor(drivers: readonly Point[], home: Point, query: Point): Viewport {
  const usual = fitViewport([...drivers, home]);
  const isVisible =
    query.x >= usual.minX &&
    query.x <= usual.maxX &&
    query.y >= usual.minY &&
    query.y <= usual.maxY;
  return isVisible ? usual : fitViewport([...drivers, home, query]);
}

export function toScreen(view: Viewport, point: Point): Point {
  return { x: (point.x - view.minX) * view.scale, y: (view.maxY - point.y) * view.scale };
}

export function toWorld(view: Viewport, screen: Point): Point {
  return { x: view.minX + screen.x / view.scale, y: view.maxY - screen.y / view.scale };
}

/** Cell edges visible on one axis, or none when they would be too dense. */
export function gridLines(min: number, max: number, cellSize: number): number[] {
  if ((max - min) / cellSize > MAX_CELLS_PER_SIDE) return [];
  const lines: number[] = [];
  for (let i = Math.ceil(min / cellSize); i * cellSize <= max; i++) lines.push(i * cellSize);
  return lines;
}
