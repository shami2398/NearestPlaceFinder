import { describe, expect, it } from 'vitest';
import {
  bruteForceSearch,
  generateDrivers,
  GridIndex,
  gridSearch,
  type Driver,
  type TraceEvent,
} from '../src/index';

/**
 * Counts work from outside the search. A search must read `status` once per driver
 * it examines, and `x` once per distance it computes, so property reads give a
 * count that does not depend on the search's own counters.
 */
function observe(drivers: readonly Driver[]) {
  const reads = { status: 0, x: 0 };
  const observed = drivers.map(
    (d): Driver => ({
      id: d.id,
      y: d.y,
      get x() {
        reads.x++;
        return d.x;
      },
      get status() {
        reads.status++;
        return d.status;
      },
    }),
  );
  return { observed, reads };
}

describe.each(['uniform', 'clustered'] as const)('search metrics on %s data', (distribution) => {
  const drivers = generateDrivers({
    seed: 2026,
    count: 1000,
    bounds: { minX: 0, maxX: 1000, minY: 0, maxY: 1000 },
    distribution,
    availableRatio: 0.8,
  });
  const available = drivers.filter((d) => d.status === 'available').length;
  const query = { x: 480, y: 530 };

  it('brute force examines every driver and measures only the available ones', () => {
    const { observed, reads } = observe(drivers);
    const { metrics } = bruteForceSearch(observed, query, 10);
    expect(metrics.driversExamined).toBe(1000);
    expect(metrics.distanceCalculations).toBe(available);
    expect(available).toBeLessThan(1000);
    expect(reads).toEqual({ status: 1000, x: available });
  });

  it('grid counters match the reads seen from outside and the trace', () => {
    const { observed, reads } = observe(drivers);
    const index = new GridIndex(observed, 25);
    reads.status = 0; // Building the index validates and places drivers; ignore those reads.
    reads.x = 0;
    const { metrics } = gridSearch(index, query, 10);
    expect(reads).toEqual({ status: metrics.driversExamined, x: metrics.distanceCalculations });

    const events: TraceEvent[] = [];
    gridSearch(index, query, 10, (e) => events.push(e));
    const count = (type: TraceEvent['type']) => events.filter((e) => e.type === type).length;
    const inExploredCells = events.reduce(
      (sum, e) => sum + (e.type === 'CELL_EXPLORED' ? e.driverCount : 0),
      0,
    );
    expect(metrics.driversExamined).toBe(inExploredCells);
    expect(metrics.distanceCalculations).toBe(count('DISTANCE_CALCULATED'));
    expect(metrics.driversExamined - metrics.distanceCalculations).toBe(count('DRIVER_SKIPPED'));
    expect(metrics.visitedCells).toBe(count('CELL_EXPLORED'));
    expect(metrics.prunedCells).toBe(count('CELL_PRUNED'));
  });
});
