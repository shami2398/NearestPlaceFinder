import type { Bounds, Point } from './types';

/**
 * Searches compare squared distances: the ordering is the same as for Euclidean
 * distance, without a square root per driver. Results report the true distance.
 */
export function squaredDistance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Squared distance from a point to the closest point of a rectangle (0 when inside). */
export function squaredDistanceToBounds(point: Point, bounds: Bounds): number {
  const dx = Math.max(bounds.minX - point.x, 0, point.x - bounds.maxX);
  const dy = Math.max(bounds.minY - point.y, 0, point.y - bounds.maxY);
  return dx * dx + dy * dy;
}
