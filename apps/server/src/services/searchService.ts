import { bruteForceSearch, gridSearch, type Point, type SearchResult } from '@npf/core';
import type { DriverStore } from './driverStore';

export interface TimedSearch {
  readonly result: SearchResult;
  /** Measured time of the search alone, excluding HTTP handling and index building. */
  readonly executionTimeMs: number;
}

export interface TimedGridSearch extends TimedSearch {
  readonly index: { readonly reused: boolean; readonly buildTimeMs: number };
}

function timed(search: () => SearchResult): TimedSearch {
  const start = performance.now();
  const result = search();
  return { result, executionTimeMs: performance.now() - start };
}

export function searchWithBruteForce(store: DriverStore, query: Point, k: number): TimedSearch {
  const drivers = store.all();
  return timed(() => bruteForceSearch(drivers, query, k));
}

export function searchWithGrid(
  store: DriverStore,
  query: Point,
  k: number,
  cellSize: number,
): TimedGridSearch {
  const start = performance.now();
  const { index, reused } = store.gridIndex(cellSize);
  const buildTimeMs = reused ? 0 : performance.now() - start;
  return { ...timed(() => gridSearch(index, query, k)), index: { reused, buildTimeMs } };
}
