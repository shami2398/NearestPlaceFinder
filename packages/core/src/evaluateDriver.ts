import { squaredDistance } from './distance';
import type { KNearestHeap } from './kNearestHeap';
import type { TraceRecorder } from './trace/events';
import type { Driver, Point, SearchMetrics } from './types';

/** Euclidean Kth distance for trace events, or null while the heap is not full. */
export function reportedKthDistance(heap: KNearestHeap): number | null {
  const squared = heap.squaredKthDistance;
  return squared === Infinity ? null : Math.sqrt(squared);
}

export function createMetrics(): SearchMetrics {
  return {
    driversExamined: 0,
    distanceCalculations: 0,
    visitedCells: 0,
    prunedCells: 0,
    cellLookups: 0,
  };
}

/** Per-driver step shared by both algorithms, so filtering and distances cannot diverge. */
export function evaluateDriver(
  driver: Driver,
  query: Point,
  heap: KNearestHeap,
  metrics: SearchMetrics,
  record?: TraceRecorder,
): void {
  metrics.driversExamined++;
  if (driver.status !== 'available') {
    record?.({ type: 'DRIVER_SKIPPED', driverId: driver.id });
    return;
  }

  metrics.distanceCalculations++;
  const squared = squaredDistance(driver, query);
  const kthBefore = record ? reportedKthDistance(heap) : null;
  const accepted = heap.offer({ driver, squaredDistance: squared });
  if (!record) return;

  record({
    type: 'DISTANCE_CALCULATED',
    driverId: driver.id,
    distance: Math.sqrt(squared),
    kthDistance: kthBefore,
    accepted,
  });
  if (accepted) {
    record({
      type: 'TOP_K_UPDATED',
      candidates: heap
        .toNeighbours()
        .map((neighbour) => ({ driverId: neighbour.driver.id, distance: neighbour.distance })),
      kthDistance: reportedKthDistance(heap),
    });
  }
}
