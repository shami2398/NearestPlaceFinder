import { describe, expect, it } from 'vitest';
import {
  bruteForceSearch,
  cellBounds,
  cellOf,
  createRandom,
  generateDrivers,
  GridIndex,
  gridSearch,
  ValidationError,
  type Driver,
} from '../src/index';
import {
  countCells,
  ringLimits,
  ringOf,
  ringStrips,
  squaredCellLowerBound,
  squaredRangesLowerBound,
} from '../src/cellGeometry';
import { squaredDistance } from '../src/distance';

const at = (x: number, y: number, id = 'A'): Driver => ({ id, x, y, status: 'available' });
const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 100 };

describe('grid construction', () => {
  it('stores every driver exactly once, in the cell that contains it', () => {
    const drivers = generateDrivers({ seed: 1, count: 500, bounds, distribution: 'clustered' });
    const index = new GridIndex(drivers, 7);
    const stored = [...index.cells.values()].flat();
    expect(stored).toHaveLength(500);
    expect(new Set(stored)).toEqual(new Set(drivers));
  });

  it('floors negative and boundary coordinates', () => {
    expect(cellOf({ x: -0.5, y: -10 }, 10)).toEqual({ cx: -1, cy: -1 });
    expect(cellOf({ x: 10, y: 9.999 }, 10)).toEqual({ cx: 1, cy: 0 });
  });

  it('keeps points inside their cell bounds despite floating-point rounding', () => {
    const random = createRandom(9);
    for (let i = 0; i < 50_000; i++) {
      const size = 10 ** (random() * 6 - 4);
      // Multiples of the size are the points most prone to rounding errors.
      const x = Math.floor(random() * 2e6 - 1e6) * size;
      const box = cellBounds(cellOf({ x, y: 0 }, size), size);
      expect(x >= box.minX && x < box.maxX, `x=${x} size=${size}`).toBe(true);
    }
  });
});

describe('cell and ring geometry', () => {
  it('computes the minimum distance to a cell', () => {
    const query = { x: 4, y: 4 };
    expect(squaredCellLowerBound(query, { cx: 0, cy: 0 }, 10)).toBe(0);
    expect(squaredCellLowerBound(query, { cx: 1, cy: 0 }, 10)).toBe(36);
    expect(squaredCellLowerBound(query, { cx: 1, cy: 1 }, 10)).toBe(72);
    expect(squaredCellLowerBound(query, { cx: -1, cy: 0 }, 10)).toBe(16);
  });

  it('never exceeds the distance to a driver in the cell', () => {
    const random = createRandom(10);
    const coordinate = () => random() * 200 - 100;
    for (let i = 0; i < 20_000; i++) {
      const query = { x: coordinate(), y: coordinate() };
      const point = { x: coordinate(), y: coordinate() };
      const size = 0.1 + random() * 30;
      const bound = squaredCellLowerBound(query, cellOf(point, size), size);
      expect(bound).toBeLessThanOrEqual(squaredDistance(query, point));
    }
  });

  it('covers the occupied range once, with ring bounds that never decrease', () => {
    const random = createRandom(11);
    const int = (span: number) => Math.floor(random() * span);
    for (let i = 0; i < 500; i++) {
      const minCx = int(20) - 10;
      const minCy = int(20) - 10;
      const range = { minCx, maxCx: minCx + int(12), minCy, maxCy: minCy + int(12) };
      const query = { x: random() * 60 - 30, y: random() * 60 - 30 };
      const centre = cellOf(query, 1);
      const { first, last } = ringLimits(centre, range);
      let previous = 0;
      let covered = 0;
      for (let ring = first; ring <= last; ring++) {
        const strips = ringStrips(centre, ring, range);
        for (const s of strips) {
          expect(ringOf(centre, { cx: s.minCx, cy: s.minCy })).toBe(ring);
          expect(ringOf(centre, { cx: s.maxCx, cy: s.maxCy })).toBe(ring);
        }
        const bound = squaredRangesLowerBound(query, strips, 1);
        expect(bound).toBeGreaterThanOrEqual(previous);
        previous = bound;
        covered += countCells(strips);
      }
      expect(covered).toBe(countCells([range]));
    }
  });
});

describe('validation', () => {
  const index = new GridIndex([at(1, 1)], 10);
  const origin = { x: 0, y: 0 };

  it.each([0, -1, 1.5, NaN, Infinity])('rejects K = %s', (k) => {
    expect(() => gridSearch(index, origin, k)).toThrow(ValidationError);
    expect(() => bruteForceSearch([], origin, k)).toThrow(ValidationError);
  });
  it.each([0, -5, NaN, Infinity])('rejects cell size %s', (size) => {
    expect(() => new GridIndex([], size)).toThrow(ValidationError);
  });
  it.each([NaN, Infinity, 1e10])('rejects coordinate %s', (x) => {
    expect(() => new GridIndex([at(x, 0)], 10)).toThrow(ValidationError);
    expect(() => gridSearch(index, { x, y: 0 }, 1)).toThrow(ValidationError);
    expect(() => bruteForceSearch([], { x, y: 0 }, 1)).toThrow(ValidationError);
  });
  it('rejects duplicate ids', () => {
    expect(() => new GridIndex([at(1, 1), at(2, 2)], 10)).toThrow(/Duplicate/);
  });
});

describe('data generation', () => {
  it.each(['uniform', 'clustered'] as const)('%s is reproducible and in bounds', (distribution) => {
    const options = { seed: 7, count: 1000, bounds, distribution, availableRatio: 0.5 };
    const drivers = generateDrivers(options);
    expect(generateDrivers(options)).toEqual(drivers);
    expect(generateDrivers({ ...options, seed: 8 })).not.toEqual(drivers);
    expect(drivers.every((d) => d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100)).toBe(true);
    const available = drivers.filter((d) => d.status === 'available').length;
    expect(available).toBeGreaterThan(430);
    expect(available).toBeLessThan(570);
  });

  it('rejects an unknown distribution instead of guessing', () => {
    const distribution = 'spiral' as 'uniform';
    expect(() => generateDrivers({ seed: 1, count: 1, bounds, distribution })).toThrow(/spiral/);
  });

  it('clustered data occupies fewer cells than uniform data', () => {
    const occupied = (distribution: 'uniform' | 'clustered') =>
      new GridIndex(generateDrivers({ seed: 7, count: 1000, bounds, distribution }), 5).cells.size;
    expect(occupied('clustered')).toBeLessThan(occupied('uniform') / 2);
  });
});
