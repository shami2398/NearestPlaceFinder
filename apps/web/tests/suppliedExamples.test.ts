import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ScenarioPanel } from '../src/components/ScenarioPanel';
import { replay } from '../src/lib/replay';
import { runSearch } from '../src/lib/runSearch';
import {
  initialScenarioState,
  isModified,
  scenarioReducer,
  type ScenarioState,
} from '../src/lib/scenarioState';

/** Copied from the assignment, deliberately not derived from the presets under test. */
const abcde = { A: [2, 2], B: [5, 8], C: [15, 3], D: [22, 22], E: [3, 15] };
const assignment = [
  {
    id: 'example-1',
    title: 'Example 1',
    locations: abcde,
    settings: { query: { x: 4, y: 4 }, k: 2, cellSize: 10 },
    // sqrt(4 + 4), sqrt(1 + 16)
    expected: [['A', '2.83'], ['B', '4.12']],
    // Kth distance, then the bound of the nearest unvisited occupied cell.
    numbersInDescription: ['4.12', '6'],
  },
  {
    id: 'example-2',
    title: 'Example 2',
    locations: abcde,
    settings: { query: { x: 18, y: 2 }, k: 2, cellSize: 10 },
    // sqrt(9 + 1), sqrt(169 + 36)
    expected: [['C', '3.16'], ['B', '14.32']],
    numbersInDescription: ['14.32', '18.11'],
  },
  {
    id: 'exercise',
    title: 'Exercise',
    locations: { W: [1, 1], X: [3, 4], Y: [7, 2], Z: [9, 9], Q: [12, 1] },
    settings: { query: { x: 4, y: 4 }, k: 2, cellSize: 5 },
    // sqrt(1 + 0), sqrt(9 + 4)
    expected: [['X', '1.00'], ['Y', '3.61']],
    numbersInDescription: [],
  },
];

const load = (scenarioId: string, from: ScenarioState = initialScenarioState) =>
  scenarioReducer(from, { type: 'load', scenarioId });
const moveQuery = (state: ScenarioState) =>
  scenarioReducer(state, { type: 'edit', change: { query: { x: 20.61, y: 21.85 } } });
const search = ({ scenario, settings }: ScenarioState) =>
  runSearch(scenario.drivers, settings.cellSize, settings.query, settings.k);
const results = (state: ScenarioState) =>
  search(state).grid.result.neighbours.map((n) => [n.driver.id, n.distance.toFixed(2)]);
const render = (state: ScenarioState) =>
  renderToStaticMarkup(createElement(ScenarioPanel, { state, dispatch: () => {} }));

describe.each(assignment)('$title matches the assignment', (example) => {
  it('loads the exact locations, query, K and cell size', () => {
    const { scenario, settings } = load(example.id);
    expect(settings).toEqual(example.settings);
    expect(Object.fromEntries(scenario.drivers.map((d) => [d.id, [d.x, d.y]]))).toEqual(
      example.locations,
    );
    expect(scenario.drivers.every((d) => d.status === 'available')).toBe(true);
  });

  it('returns the expected drivers and distances from both algorithms', () => {
    const state = load(example.id);
    expect(results(state)).toEqual(example.expected);
    expect(search(state).resultsMatch).toBe(true);
  });

  it('has a description whose numbers come from the actual execution', () => {
    const state = load(example.id);
    const { events } = search(state).grid;
    const stop = replay(events, events.length).stop!;
    const actual = [stop.kthDistance!, stop.nearestUnvisitedCell!.lowerBound];
    example.numbersInDescription.forEach((text, i) => {
      expect(state.scenario.lesson).toContain(text);
      expect(actual[i]).toBeCloseTo(Number(text), 2);
    });
  });

  it('restores the preset on reset and when it is selected again', () => {
    const moved = moveQuery(load(example.id));
    const edited = scenarioReducer(moved, { type: 'edit', change: { k: 4, cellSize: 3 } });
    for (const restored of [scenarioReducer(edited, { type: 'reset' }), load(example.id, edited)]) {
      expect(restored.settings).toEqual(example.settings);
      expect(isModified(restored)).toBe(false);
      expect(results(restored)).toEqual(example.expected);
      expect(restored.revision).toBeGreaterThan(edited.revision); // Clears invalid input text.
    }
  });
});

describe('a preset whose query was moved (regression)', () => {
  const preset = load('example-2');
  const moved = moveQuery(preset);

  it('is reported as modified, with different results', () => {
    expect(isModified(preset)).toBe(false);
    expect(isModified(moved)).toBe(true);
    expect(results(moved)).toEqual([['D', '1.40'], ['E', '18.90']]);
  });

  it('no longer shows the preset description or keeps the preset selected', () => {
    expect(render(preset)).toContain('It yields B at 14.32');
    const html = render(moved);
    expect(html).not.toContain('It yields B at 14.32');
    expect(html).toContain('Example 2 (modified)');
    expect(html).toMatch(/<option value="" disabled="" selected="">/);
  });
});

it('gives A a distance of 16.00 in Example 2, the third nearest', () => {
  const state = scenarioReducer(load('example-2'), { type: 'edit', change: { k: 3 } });
  expect(results(state)[2]).toEqual(['A', '16.00']);
});
