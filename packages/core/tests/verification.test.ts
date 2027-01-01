import { describe, expect, it } from 'vitest';
import {
  bruteForceSearch,
  cellBounds,
  cellOf,
  createRandom,
  generateDrivers,
  GridIndex,
  gridSearch,
  scenarios,
  type Driver,
  type DriverStatus,
  type Point,
} from '../src/index';
import { compareCandidates, KNearestHeap } from '../src/kNearestHeap';
import { findMismatch, oracle } from './oracle';

const CELL_SIZES = [10, 5, 20, 1e-6, 0.01, 0.3, 1, 7.7, 100, 1e6, 1e12];

const at = (id: string, x: number, y: number, status: DriverStatus = 'available'): Driver => ({
  id,
  x,
  y,
  status,
});

/** Checks both searches against the oracle, for every cell size. Returns the ids. */
function check(drivers: readonly Driver[], query: Point, k: number): string[] {
  const expected = oracle(drivers, query, k);
  expect(findMismatch(bruteForceSearch(drivers, query, k), expected, query)).toBeNull();
  for (const cellSize of CELL_SIZES) {
    const grid = gridSearch(new GridIndex(drivers, cellSize), query, k);
    expect(findMismatch(grid, expected, query), `cell size ${cellSize}`).toBeNull();
  }
  return expected.map((e) => e.id);
}

describe('cell size changes the work, never the answer', () => {
  it.each(scenarios)('$title', ({ drivers, query, k }) => {
    check(drivers, query, k);
  });

  it.each(['uniform', 'clustered'] as const)('2,000 %s drivers', (distribution) => {
    const bounds = { minX: -100, maxX: 100, minY: -100, maxY: 100 };
    const drivers = generateDrivers({
      seed: 77,
      count: 2000,
      bounds,
      distribution,
      availableRatio: 0.7,
    });
    const query = { x: 12, y: -34 };
    check(drivers, query, 8);
    const examined = [5, 10, 20].map(
      (size) => gridSearch(new GridIndex(drivers, size), query, 8).metrics.driversExamined,
    );
    expect(new Set(examined).size).toBeGreaterThan(1);
  });
});

describe('hand-checked presets', () => {
  it.each([
    ['example-1', 4, 4, 2, 10, 'A 2.83, B 4.12'],
    ['example-2', 18, 2, 2, 10, 'C 3.16, B 14.32'],
    ['exercise', 4, 4, 2, 5, 'X 1.00, Y 3.61'],
    ['empty', 5, 5, 3, 10, ''],
    ['fewer-than-k', 5, 5, 5, 10, 'A 3.00, B 56.57'],
    ['unavailable', 5, 5, 1, 10, 'Free 12.00'],
    ['tie-across-cells', 5, 5, 1, 10, 'A 5.00'],
    ['negative', 0, 0, 3, 10, 'A 0.71, E 3.00, B 10.00'],
  ])('%s', (id, x, y, k, cellSize, answer) => {
    const scenario = scenarios.find((s) => s.id === id)!;
    expect(scenario).toMatchObject({ query: { x, y }, k, cellSize });
    const { neighbours } = gridSearch(new GridIndex(scenario.drivers, cellSize), { x, y }, k);
    const shown = neighbours.map((n) => `${n.driver.id} ${n.distance.toFixed(2)}`).join(', ');
    expect(shown).toBe(answer);
  });
});

describe('edge cases, each at every cell size', () => {
  const origin = { x: 0, y: 0 };
  const five = [
    at('E', 1, 0),
    at('B', 3, 0),
    at('D', -2, 0),
    at('A', 0, -4),
    at('C', 0, 9, 'unavailable'),
  ];

  it('K = 1, K = available count, and K beyond it', () => {
    expect(check(five, origin, 1)).toEqual(['E']);
    expect(check(five, origin, 4)).toEqual(['E', 'D', 'B', 'A']);
    expect(check(five, origin, 5)).toEqual(['E', 'D', 'B', 'A']);
    expect(check(five, origin, 1_000_000)).toHaveLength(4);
  });

  it('no drivers, and no available drivers', () => {
    expect(check([], origin, 3)).toEqual([]);
    const busy = five.map((d) => ({ ...d, status: 'unavailable' as const }));
    expect(check(busy, origin, 3)).toEqual([]);
  });

  it('duplicate coordinates are ordered by id, whatever the input order', () => {
    const same = ['C', 'A', 'D', 'B'].map((id) => at(id, 7, 7));
    expect(check(same, origin, 2)).toEqual(['A', 'B']);
    expect(check([...same].reverse(), origin, 2)).toEqual(['A', 'B']);
    expect(check(same, { x: 7, y: 7 }, 3)).toEqual(['A', 'B', 'C']);
  });

  it('equal distances in all directions are ordered by id', () => {
    const circle = [at('H', 5, 0), at('G', 0, 5), at('F', -5, 0), at('E', 0, -5)];
    const more = [at('D', 3, 4), at('C', -3, 4), at('B', -4, -3), at('A', 4, -3)];
    expect(check([...circle, ...more], origin, 3)).toEqual(['A', 'B', 'C']);
  });

  it('ids compare as strings: D10 comes before D9', () => {
    expect(check([at('D9', 1, 0), at('D10', 0, 1)], origin, 1)).toEqual(['D10']);
  });

  it('points and queries exactly on cell corners', () => {
    const corners = [-20, -10, 0, 10, 20].flatMap((x) =>
      [-20, -10, 0, 10, 20].map((y) => at(`${x}/${y}`, x, y)),
    );
    for (const query of corners) check(corners, query, 5);
  });

  it('queries far outside the data, on every side and diagonal', () => {
    for (const x of [-1e9, -500, 0, 500, 1e9]) {
      for (const y of [-1e9, -500, 0, 500, 1e9]) check(five, { x, y }, 2);
    }
  });

  it('drivers at the coordinate limits', () => {
    const extremes = [at('A', 1e9, 1e9), at('B', -1e9, -1e9), at('C', 1e9, -1e9), at('D', 0, 0)];
    expect(check(extremes, { x: 1e9, y: 1e9 }, 4)).toEqual(['A', 'D', 'C', 'B']);
  });

  it('extremely tight clusters', () => {
    const random = createRandom(12);
    const tight = Array.from({ length: 300 }, (_, i) =>
      at(`T${i}`, 50 + random() * 1e-9, -50 + random() * 1e-9),
    );
    check(tight, { x: 50, y: -50 }, 10);
    check(tight, { x: -300, y: 80 }, 10);
  });
});

describe('building blocks', () => {
  it('the heap keeps the K best of any stream, including ties', () => {
    const random = createRandom(13);
    for (let round = 0; round < 500; round++) {
      const k = 1 + Math.floor(random() * 15);
      const heap = new KNearestHeap(k);
      const all = Array.from({ length: Math.floor(random() * 60) }, (_, i) => ({
        driver: at(`D${i}`, 0, 0),
        squaredDistance: Math.floor(random() * 10),
      }));
      all.forEach((candidate, i) => {
        heap.offer(candidate);
        const best = all.slice(0, i + 1).sort(compareCandidates).slice(0, k);
        expect(heap.toNeighbours().map((n) => n.driver.id)).toEqual(best.map((c) => c.driver.id));
        expect(heap.squaredKthDistance).toBe(best.length < k ? Infinity : best[k - 1]!.squaredDistance);
      });
    }
  });

  it('cells contain their points even at the largest coordinates and smallest cells', () => {
    const random = createRandom(14);
    for (let i = 0; i < 50_000; i++) {
      const size = 10 ** (random() * 9 - 6);
      const x = (random() * 2 - 1) * 1e9;
      const { minX, maxX } = cellBounds(cellOf({ x, y: 0 }, size), size);
      if (!(x >= minX && x < maxX)) expect.fail(`x=${x} size=${size} bounds=${minX}..${maxX}`);
    }
  });
});
