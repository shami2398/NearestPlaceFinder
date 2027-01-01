import type { Driver, Point, SearchResult } from '../src/index';

export interface Expected {
  readonly id: string;
  readonly squared: number;
}

/**
 * Reference answer written without any code from src: filter, full sort, slice.
 * A mistake in the shared distance or ordering code would make both searches
 * agree with each other, but not with this.
 */
export function oracle(drivers: readonly Driver[], query: Point, k: number): Expected[] {
  const found: Expected[] = [];
  for (const d of drivers) {
    if (d.status === 'unavailable') continue;
    found.push({ id: d.id, squared: (query.x - d.x) ** 2 + (query.y - d.y) ** 2 });
  }
  found.sort((a, b) => (a.squared === b.squared ? (a.id > b.id ? 1 : -1) : a.squared - b.squared));
  return found.slice(0, k);
}

/** Describes the first difference in ids, order, squared distance or status; null if none. */
export function findMismatch(
  result: SearchResult,
  expected: readonly Expected[],
  query: Point,
): string | null {
  if (result.neighbours.length !== expected.length) {
    return `returned ${result.neighbours.length} drivers, expected ${expected.length}`;
  }
  for (const [i, { driver, distance }] of result.neighbours.entries()) {
    const want = expected[i]!;
    const squared = (query.x - driver.x) ** 2 + (query.y - driver.y) ** 2;
    if (driver.status !== 'available') return `#${i}: ${driver.id} is unavailable`;
    if (driver.id !== want.id) return `#${i}: got ${driver.id}, expected ${want.id}`;
    if (squared !== want.squared) return `#${i}: squared distance ${squared} vs ${want.squared}`;
    if (distance !== Math.sqrt(want.squared)) return `#${i}: reported distance ${distance}`;
  }
  return null;
}
