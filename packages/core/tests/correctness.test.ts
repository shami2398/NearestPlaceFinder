import { describe, expect, it } from 'vitest';
import {
  bruteForceSearch,
  createRandom,
  generateDrivers,
  GridIndex,
  gridSearch,
  type Driver,
  type Point,
  type TraceEvent,
} from '../src/index';
import { squaredCellLowerBound } from '../src/cellGeometry';
import { compareCandidates } from '../src/kNearestHeap';
import { squaredDistance } from '../src/distance';

/** Independent oracle: full sort, sharing only the distance and ordering policy. */
function sortedIds(drivers: readonly Driver[], query: Point, k: number): string[] {
  return drivers
    .filter((d) => d.status === 'available')
    .map((driver) => ({ driver, squaredDistance: squaredDistance(driver, query) }))
    .sort(compareCandidates)
    .slice(0, k)
    .map((c) => c.driver.id);
}

function checkQuery(drivers: readonly Driver[], index: GridIndex, query: Point, k: number) {
  const events: TraceEvent[] = [];
  const grid = gridSearch(index, query, k, (e) => events.push(e));
  const context = JSON.stringify({ query, k, cellSize: index.cellSize, n: drivers.length });

  expect(grid.neighbours.map((n) => n.driver.id), context).toEqual(sortedIds(drivers, query, k));
  expect(bruteForceSearch(drivers, query, k).neighbours, context).toEqual(grid.neighbours);
  expect(gridSearch(index, query, k), context).toEqual(grid); // Tracing changes nothing.

  // The stopping rule: every unvisited occupied cell is strictly beyond the Kth distance.
  const stopped = events.find((e) => e.type === 'SEARCH_STOPPED')!;
  if (stopped.nearestUnvisitedCell) {
    expect(stopped.kthDistance, context).not.toBeNull();
    // Compare squared values, as the search does: taking square roots can round two
    // values that differ in the last bit to the same number.
    const bound = squaredCellLowerBound(query, stopped.nearestUnvisitedCell.cell, index.cellSize);
    const kth = squaredDistance(query, grid.neighbours.at(-1)!.driver);
    expect(bound, context).toBeGreaterThan(kth);
  }
  return { grid, events };
}

describe('randomised comparison with brute force', () => {
  it.each(['uniform', 'clustered'] as const)('%s data: 2,000 queries', (distribution) => {
    const random = createRandom(distribution === 'uniform' ? 1 : 2);
    for (let dataset = 0; dataset < 100; dataset++) {
      const size = 10 ** (random() * 4 - 1); // 0.1 to 1,000, straddling the origin
      const drivers = generateDrivers({
        seed: dataset,
        count: Math.floor(random() * 300),
        bounds: { minX: -size, maxX: size, minY: -size, maxY: size },
        distribution,
        availableRatio: random(),
      });
      const index = new GridIndex(drivers, size * 10 ** (random() * 3 - 2)); // tiny to huge cells
      for (let i = 0; i < 20; i++) {
        // Queries reach 50% beyond the data on every side.
        const query = { x: (random() * 3 - 1.5) * size, y: (random() * 3 - 1.5) * size };
        checkQuery(drivers, index, query, 1 + Math.floor(random() * 20));
      }
    }
  });

  it('integer lattices, full of exact ties and boundary points: 3,000 queries', () => {
    const random = createRandom(3);
    const lattice = () => Math.floor(random() * 13) - 6;
    for (let dataset = 0; dataset < 150; dataset++) {
      const drivers = Array.from({ length: 80 }, (_, i): Driver => ({
        id: `D${Math.floor(random() * 1e9)}-${i}`,
        x: lattice(),
        y: lattice(),
        status: random() < 0.85 ? 'available' : 'unavailable',
      }));
      const index = new GridIndex(drivers, 1 + Math.floor(random() * 5));
      for (let i = 0; i < 20; i++) {
        checkQuery(drivers, index, { x: lattice(), y: lattice() }, 1 + Math.floor(random() * 12));
      }
    }
  });

  it('decimal cell sizes that floating point cannot represent: 2,000 queries', () => {
    const random = createRandom(4);
    const tenth = () => (Math.floor(random() * 41) - 20) / 10;
    for (let dataset = 0; dataset < 100; dataset++) {
      const drivers = Array.from({ length: 60 }, (_, i): Driver => ({
        id: `D${i}`,
        x: tenth(),
        y: tenth(),
        status: 'available',
      }));
      const index = new GridIndex(drivers, [0.1, 0.2, 0.3, 0.7][dataset % 4]!);
      for (let i = 0; i < 20; i++) {
        checkQuery(drivers, index, { x: tenth(), y: tenth() }, 1 + Math.floor(random() * 8));
      }
    }
  });
});

describe('sparse and distant data', () => {
  const far: Driver[] = [
    { id: 'A', x: 0, y: 0, status: 'available' },
    { id: 'B', x: 1e9, y: 1e9, status: 'available' },
    { id: 'C', x: -1e9, y: 5, status: 'available' },
  ];

  it('sweeps occupied cells instead of walking a billion empty rings', () => {
    const { grid, events } = checkQuery(far, new GridIndex(far, 1), { x: 3, y: 3 }, 3);
    expect(events.some((e) => e.type === 'OCCUPIED_SWEEP_STARTED')).toBe(true);
    expect(grid.metrics.cellLookups).toBeLessThanOrEqual(256);
  });

  it('jumps straight to the data when the query is far outside it', () => {
    const cluster = generateDrivers({
      seed: 5,
      count: 200,
      bounds: { minX: 0, maxX: 50, minY: 0, maxY: 50 },
      distribution: 'uniform',
    });
    const { grid } = checkQuery(cluster, new GridIndex(cluster, 5), { x: -1e8, y: 7e8 }, 4);
    expect(grid.metrics.cellLookups).toBeLessThanOrEqual(256);
  });

  it('visits a small fraction of 20,000 uniform drivers', () => {
    const drivers = generateDrivers({
      seed: 6,
      count: 20_000,
      bounds: { minX: 0, maxX: 1000, minY: 0, maxY: 1000 },
      distribution: 'uniform',
    });
    const { grid } = checkQuery(drivers, new GridIndex(drivers, 15), { x: 500, y: 500 }, 10);
    expect(grid.metrics.driversExamined).toBeLessThan(200);
  });
});
