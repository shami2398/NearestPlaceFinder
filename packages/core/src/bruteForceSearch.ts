import { createMetrics, evaluateDriver, reportedKthDistance } from './evaluateDriver';
import { KNearestHeap } from './kNearestHeap';
import type { TraceRecorder } from './trace/events';
import type { Driver, Point, SearchResult } from './types';
import { assertValidK, assertValidPoint } from './validation';

/**
 * Baseline: examines every driver. O(n log K) time and O(K) space.
 * Drivers are assumed valid (GridIndex validates the same list); re-checking all
 * of them per query would unfairly slow the baseline in benchmarks.
 */
export function bruteForceSearch(
  drivers: readonly Driver[],
  query: Point,
  k: number,
  record?: TraceRecorder,
): SearchResult {
  assertValidPoint(query, 'Query');
  assertValidK(k);

  const heap = new KNearestHeap(k);
  const metrics = createMetrics();
  record?.({ type: 'SEARCH_STARTED', algorithm: 'brute-force', query, k });

  for (const driver of drivers) evaluateDriver(driver, query, heap, metrics, record);

  record?.({
    type: 'SEARCH_STOPPED',
    reason: drivers.length === 0 ? 'NO_DRIVERS' : 'ALL_DRIVERS_SCANNED',
    kthDistance: reportedKthDistance(heap),
    nearestUnvisitedCell: null,
  });
  const neighbours = heap.toNeighbours();
  record?.({ type: 'RESULT_FINALIZED', neighbours });
  return { neighbours, metrics };
}
