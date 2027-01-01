import {
  cellKey,
  cellOf,
  createRandom,
  generateDrivers,
  scenarios,
  type Driver,
  type Point,
} from '@npf/core';
import { describe, expect, it } from 'vitest';
import { driverStates } from '../src/lib/driverState';
import { comparable, explain } from '../src/lib/explain';
import { replay } from '../src/lib/replay';
import { runSearch, type Recording } from '../src/lib/runSearch';

interface Ranked {
  readonly driverId: string;
  readonly distance: number;
}

/** Independent ranking: no code from core's search, heap or distance modules. */
function rank(drivers: readonly Driver[], query: Point, k: number): Ranked[] {
  return drivers
    .filter((d) => d.status === 'available')
    .map((d) => ({ driverId: d.id, squared: (d.x - query.x) ** 2 + (d.y - query.y) ** 2 }))
    .sort((a, b) => a.squared - b.squared || (a.driverId < b.driverId ? -1 : 1))
    .slice(0, k)
    .map(({ driverId, squared }) => ({ driverId, distance: Math.sqrt(squared) }));
}

/** Replays every step and checks it against facts worked out from the drivers alone. */
function checkEveryStep(
  recording: Recording,
  drivers: readonly Driver[],
  cellSize: number,
  query: Point,
  k: number,
): number {
  const byId = new Map(drivers.map((d) => [d.id, d]));
  const { events, result } = recording;
  const cellKeyOf = (driver: Driver) => {
    const { cx, cy } = cellOf(driver, cellSize);
    return cellKey(cx, cy);
  };

  for (let step = 1; step <= events.length; step++) {
    const frame = replay(events, step);
    const at = `step ${step} of ${events.length}: ${frame.event.type}`;
    const examined = drivers.filter((d) => frame.examinedIds.has(d.id));
    const available = examined.filter((d) => d.status === 'available');

    // Between measuring a driver and updating the candidates, the list is one step behind.
    const isPending = frame.event.type === 'DISTANCE_CALCULATED' && frame.event.accepted;
    const settled = isPending ? examined.filter((d) => d.id !== frame.activeDriverId) : examined;
    const expected = rank(settled, query, k);
    expect(frame.candidates, at).toEqual(expected);
    expect(frame.kthDistance, at).toBe(expected.length < k ? null : expected[k - 1]!.distance);
    if (frame.event.type === 'DISTANCE_CALCULATED') {
      const isInTopK = rank(examined, query, k).some((c) => c.driverId === frame.activeDriverId);
      expect(frame.event.accepted, at).toBe(isInTopK);
    }

    expect(frame.metrics.driversExamined, at).toBe(examined.length);
    expect(frame.metrics.distanceCalculations, at).toBe(available.length);
    const cellsIn = (state: string) => [...frame.cells.values()].filter((c) => c.state === state);
    expect(frame.metrics.visitedCells, at).toBe(cellsIn('explored').length);
    expect(frame.metrics.prunedCells, at).toBe(cellsIn('pruned').length);

    if (frame.queryCell) {
      // Only drivers in explored cells have been examined, and pruning was justified.
      const explored = new Set(cellsIn('explored').map((c) => c.key));
      expect(examined.every((d) => explored.has(cellKeyOf(d))), at).toBe(true);
      for (const cell of cellsIn('pruned')) {
        expect(frame.kthDistance, at).not.toBeNull();
        for (const driver of drivers.filter((d) => cellKeyOf(d) === cell.key)) {
          const distance = Math.hypot(driver.x - query.x, driver.y - query.y);
          expect(distance, at).toBeGreaterThanOrEqual(frame.kthDistance!);
        }
      }
    }

    const states = driverStates(drivers, frame);
    for (const driver of drivers) {
      const seen = frame.examinedIds.has(driver.id);
      const held = expected.some((c) => c.driverId === driver.id);
      const want =
        driver.status === 'unavailable'
          ? seen
            ? 'skipped'
            : 'unavailable'
          : held
            ? step === events.length
              ? 'nearest'
              : 'candidate'
            : seen
              ? 'examined'
              : 'unreached';
      expect(states.get(driver.id), `${at}: ${driver.id}`).toBe(want);
    }

    const { title, text } = explain(frame.event, query, k, byId);
    expect(title.length * text.length, at).toBeGreaterThan(0);
    expect(title + text, at).not.toMatch(/undefined|NaN|null|Infinity/);
  }

  const last = replay(events, events.length);
  expect(last.isFinished).toBe(true);
  expect(last.stop).not.toBeNull();
  expect(last.candidates).toEqual(
    result.neighbours.map((n) => ({ driverId: n.driver.id, distance: n.distance })),
  );
  expect(last.candidates).toEqual(rank(drivers, query, k));
  expect(result.metrics).toMatchObject(last.metrics);
  expect([...last.cells.values()].some((c) => c.state === 'waiting')).toBe(false);
  return events.length;
}

function checkBoth(drivers: readonly Driver[], cellSize: number, query: Point, k: number): number {
  const search = runSearch(drivers, cellSize, query, k);
  expect(search.resultsMatch).toBe(true);
  return (
    checkEveryStep(search.grid, drivers, cellSize, query, k) +
    checkEveryStep(search.bruteForce, drivers, cellSize, query, k)
  );
}

describe('every replayed step matches an independent calculation', () => {
  it.each(scenarios)('$title', ({ drivers, cellSize, query, k }) => {
    for (const size of [cellSize, 3, 50]) checkBoth(drivers, size, query, k);
    checkBoth(drivers, cellSize, query, 1);
  });

  it('random searches, including ties, unavailable drivers and distant queries', () => {
    const random = createRandom(303);
    let steps = 0;
    for (let i = 0; i < 120; i++) {
      const drivers = generateDrivers({
        seed: i,
        count: Math.floor(random() * 40),
        bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
        distribution: i % 2 === 0 ? 'uniform' : 'clustered',
        availableRatio: random(),
        // Whole coordinates on every third dataset create exact ties and duplicates.
      }).map((d) => (i % 3 === 0 ? { ...d, x: Math.round(d.x / 5), y: Math.round(d.y / 5) } : d));
      const query = { x: Math.round(random() * 80 - 40), y: Math.round(random() * 80 - 40) };
      steps += checkBoth(drivers, 0.5 + random() * 15, query, 1 + Math.floor(random() * 12));
    }
    expect(steps).toBeGreaterThan(5000);
  });

  it('the switch to ranking occupied cells, for very spread-out drivers', () => {
    const drivers = [
      [0, 0],
      [9e5, 9e5],
      [-8e5, 10],
      [5, -7e5],
    ].map(([x, y], i): Driver => ({ id: `F${i}`, x: x!, y: y!, status: 'available' }));
    checkBoth(drivers, 1, { x: 3, y: 3 }, 2);
    const { events } = runSearch(drivers, 1, { x: 3, y: 3 }, 2).grid;
    expect(events.some((e) => e.type === 'OCCUPIED_SWEEP_STARTED')).toBe(true);
  });
});

describe('replay', () => {
  const { drivers, cellSize, query, k } = scenarios.find((s) => s.id === 'exercise')!;
  const { events } = runSearch(drivers, cellSize, query, k).grid;

  it('depends only on the step, so going back gives the same frame', () => {
    const forwards = events.map((_, i) => replay(events, i + 1));
    const backwards = events.map((_, i) => replay(events, events.length - i)).reverse();
    expect(backwards).toEqual(forwards);
  });

  it('rejects steps that do not exist', () => {
    expect(() => replay(events, 0)).toThrow(RangeError);
    expect(() => replay(events, events.length + 1)).toThrow(RangeError);
  });
});

describe('explanations', () => {
  const textsFor = (id: string) => {
    const { drivers, cellSize, query, k } = scenarios.find((s) => s.id === id)!;
    const byId = new Map(drivers.map((d) => [d.id, d]));
    return runSearch(drivers, cellSize, query, k).grid.events.map((event) => {
      const { title, text } = explain(event, query, k, byId);
      return `${title} | ${text}`;
    });
  };

  it('walk through the Exercise, including why K candidates are not enough', () => {
    expect(textsFor('exercise')).toEqual([
      'Start | Find the 2 nearest available drivers to (4, 4) by searching outwards from the query, one ring of cells at a time.',
      'Query cell (0, 0) | Dividing by the cell size puts the query in cell (0, 0), which covers x from 0 to 5 and y from 0 to 5. This is ring 0.',
      'Ring 0 | Fewer than K candidates are held, so the search looks at ring 0. It has 1 occupied cell, checked nearest first.',
      'Explore cell (0, 0) | Fewer than K candidates are held, so this cell must be checked. Scan its 2 drivers.',
      'Measure W: 4.24 | √((1 − 4)² + (1 − 4)²) = 4.24. Fewer than K candidates are held, so it is added.',
      'Update candidates | Nearest so far: W 4.24. That is 1 of 2, so there is no Kth distance yet.',
      'Measure X: 1.00 | √((3 − 4)² + (4 − 4)²) = 1.00. Fewer than K candidates are held, so it is added.',
      'Update candidates | Nearest so far: X 1.00, W 4.24. The Kth distance is now 4.24.',
      'Ring 1 | K candidates are held, but ring 1 could be as close as 1.00, which is not beyond the Kth distance of 4.24. Stopping now would not be safe. It has 2 occupied cells, checked nearest first.',
      'Explore cell (1, 0) | The cell could hold a driver as close as 1.00, nearer than the Kth distance of 4.24. Scan its 1 driver.',
      'Measure Y: 3.61 | √((7 − 4)² + (2 − 4)²) = 3.61. That is nearer than the Kth distance of 4.24, so it replaces the farthest candidate.',
      'Update candidates | Nearest so far: X 1.00, Y 3.61. The Kth distance is now 3.61.',
      'Explore cell (1, 1) | The cell could hold a driver as close as 1.41, nearer than the Kth distance of 3.61. Scan its 1 driver.',
      'Measure Z: 7.07 | √((9 − 4)² + (9 − 4)²) = 7.07. That is farther than the Kth distance of 3.61, so it is not kept.',
      'Stop | The nearest unvisited occupied cell, (2, 0), is at least 6.00 away. The Kth distance is 3.61, so no remaining cell can improve the result.',
      'Result | Nearest: X 1.00, Y 3.61.',
    ]);
  });

  it('explain ties, skipped drivers and too few drivers', () => {
    const tie = textsFor('tie-across-cells').join('\n');
    expect(tie).toContain('exactly at the Kth distance of 5.00, which would win a tie');
    expect(tie).toContain('The smaller id wins, so A replaces it');
    expect(textsFor('unavailable').join('\n')).toContain('Skip Busy1 | Busy1 is unavailable');
    expect(textsFor('fewer-than-k').at(-1)).toContain('Only 2 drivers available, fewer than K = 5');
  });

  it('show enough decimals to tell different distances apart', () => {
    expect(comparable(6, 4.1231)).toEqual(['6.00', '4.12']);
    expect(comparable(5.001, 5.002)).toEqual(['5.0010', '5.0020']);
    expect(comparable(5, 5)).toEqual(['5.00', '5.00']);
    expect(comparable(1, 1 + Number.EPSILON)).toEqual(['1', '1.0000000000000002']);
  });
});
