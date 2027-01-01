import { describe, expect, it } from 'vitest';
import {
  bruteForceSearch,
  GridIndex,
  gridSearch,
  scenarios,
  type TraceEvent,
} from '../src/index';

type EventOf<T extends TraceEvent['type']> = Extract<TraceEvent, { type: T }>;

function runScenario(id: string) {
  const scenario = scenarios.find((s) => s.id === id)!;
  const events: TraceEvent[] = [];
  const index = new GridIndex(scenario.drivers, scenario.cellSize);
  const result = gridSearch(index, scenario.query, scenario.k, (e) => events.push(e));
  const ofType = <T extends TraceEvent['type']>(type: T) =>
    events.filter((e): e is EventOf<T> => e.type === type);
  return { result, ofType, stopped: ofType('SEARCH_STOPPED')[0]! };
}

describe('every scenario', () => {
  it.each(scenarios)('$title: grid matches brute force and the expected answer', (scenario) => {
    const index = new GridIndex(scenario.drivers, scenario.cellSize);
    const brute = bruteForceSearch(scenario.drivers, scenario.query, scenario.k);
    const grid = gridSearch(index, scenario.query, scenario.k);
    expect(grid.neighbours).toEqual(brute.neighbours);
    if (scenario.expectedIds) {
      expect(grid.neighbours.map((n) => n.driver.id)).toEqual(scenario.expectedIds);
    }
  });
});

describe('supplied examples: search behaviour', () => {
  it('Example 1 stops in ring 0, because the nearest occupied cell is 6 away', () => {
    const { result, ofType, stopped } = runScenario('example-1');
    expect(ofType('RING_STARTED').map((e) => e.ring)).toEqual([0]);
    expect(result.metrics).toMatchObject({ visitedCells: 1, distanceCalculations: 2 });
    expect(stopped.reason).toBe('LOWER_BOUND_EXCEEDS_KTH');
    expect(stopped.kthDistance).toBeCloseTo(4.1231, 4);
    expect(stopped.nearestUnvisitedCell!.lowerBound).toBe(6);
  });

  it("Example 2 explores ring 1 but never D's cell", () => {
    const { ofType, stopped } = runScenario('example-2');
    expect(ofType('CELL_EXPLORED').map((e) => e.cell)).toEqual([
      { cx: 1, cy: 0 },
      { cx: 0, cy: 0 },
      { cx: 0, cy: 1 },
    ]);
    expect(stopped.kthDistance).toBeCloseTo(14.3178, 4);
    expect(stopped.nearestUnvisitedCell!.cell).toEqual({ cx: 2, cy: 2 });
    expect(stopped.nearestUnvisitedCell!.lowerBound).toBeCloseTo(18.1108, 4);
  });

  it('Exercise keeps going with K candidates in hand and replaces W with Y', () => {
    const { ofType } = runScenario('exercise');
    const candidateIds = ofType('TOP_K_UPDATED').map((e) => e.candidates.map((c) => c.driverId));
    expect(candidateIds).toContainEqual(['X', 'W']);
    expect(candidateIds.at(-1)).toEqual(['X', 'Y']);
  });
});
