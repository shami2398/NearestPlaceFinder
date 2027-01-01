import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Dashboard } from '../src/components/Dashboard';
import { formatTimeSaved } from '../src/lib/benchmarkAnalysis';
import { toScenario, type Experiment } from '../src/lib/experiment';
import {
  defaultExperiment,
  experimentFields,
  parseExperiment,
  toForm,
} from '../src/lib/experimentForm';
import { addToHistory, loadHistory, saveHistory } from '../src/lib/experimentHistory';
import { initialScenarioState, isModified, scenarioReducer } from '../src/lib/scenarioState';

const settings = parseExperiment(defaultExperiment).settings!;
const work = (driversExamined: number) => ({
  driversExamined,
  distanceCalculations: driversExamined,
  visitedCells: 4,
  prunedCells: 1,
  cellLookups: 12,
});
// Made-up numbers: these tests check the handling of results, not the speed of the algorithms.
const experiment: Experiment = {
  settings,
  measuredAt: '2027-01-01T10:00:00.000Z',
  dataset: {
    unavailableCount: 1000,
    occupiedCells: 500,
    totalCells: 1600,
    largestCell: 77,
    queryCellCount: 3,
  },
  result: {
    distribution: 'clustered',
    driverCount: 5000,
    availableCount: 4000,
    samplesPerAlgorithm: 100,
    indexBuildMs: 1.5,
    grid: { averageMs: 0.02, p50Ms: 0.019, p95Ms: 0.03, work: work(40) },
    bruteForce: { averageMs: 0.1, p50Ms: 0.09, p95Ms: 0.15, work: work(5000) },
    speedup: 5,
    mismatches: 0,
  },
  foundCount: 10,
  nearest: [{ id: 'D0001', x: 500, y: 501, distance: 1 }],
  datasetHash: 'aaaaaaaa',
  answerHash: 'bbbbbbbb',
};

describe('form', () => {
  it('accepts the limits of every field and rejects values just outside them', () => {
    for (const { name, min, max } of experimentFields) {
      for (const value of [min, max]) {
        expect(parseExperiment({ ...defaultExperiment, [name]: String(value) }).errors).toEqual({});
      }
      for (const value of [String(min - 1), String(max + 1), '', ' ', 'abc', 'NaN', 'Infinity']) {
        const { settings: parsed, errors } = parseExperiment({ ...defaultExperiment, [name]: value });
        expect(parsed, `${name}=${value}`).toBeNull();
        expect(Object.keys(errors)).toEqual([name]);
      }
    }
  });

  it('rejects fractions only where whole numbers are needed', () => {
    const rejected = experimentFields
      .filter(({ name }) => parseExperiment({ ...defaultExperiment, [name]: '10.5' }).settings === null)
      .map(({ name }) => name);
    expect(rejected).toEqual(['count', 'seed', 'k']);
  });

  it('restores saved settings exactly', () => {
    const odd = { ...settings, cellSize: 0.75, query: { x: -12.5, y: 1e6 } };
    expect(parseExperiment(toForm(odd)).settings).toEqual(odd);
  });
});

describe('history', () => {
  const memory = (initial: string | null = null) => {
    let saved = initial;
    return () => ({
      getItem: () => saved,
      setItem: (_key: string, value: string) => void (saved = value),
    });
  };

  it('survives a reload, newest first, and keeps the last 20', () => {
    const storage = memory();
    let history: readonly Experiment[] = [];
    for (let seed = 1; seed <= 25; seed++) {
      history = addToHistory(history, { ...experiment, settings: { ...settings, seed } });
    }
    saveHistory(storage, history);
    const loaded = loadHistory(storage);
    expect(loaded.map((e) => e.settings.seed)).toEqual(Array.from({ length: 20 }, (_, i) => 25 - i));
  });

  it('ignores damaged entries and works without storage', () => {
    for (const text of ['', 'not json', '{}', 'null', '5']) {
      expect(loadHistory(memory(text))).toEqual([]);
    }
    const damaged = [
      null,
      {},
      { ...experiment, settings: { ...settings, k: -1 } },
      { ...experiment, settings: { ...settings, query: undefined } },
      { ...experiment, result: { ...experiment.result, grid: {} } },
      { ...experiment, measuredAt: 'yesterday' },
      experiment,
    ];
    expect(loadHistory(memory(JSON.stringify(damaged)))).toEqual([experiment]);

    const blocked = () => {
      throw new Error('Storage is blocked');
    };
    expect(loadHistory(blocked)).toEqual([]);
    expect(() => saveHistory(blocked, [experiment])).not.toThrow();
  });
});

describe('generated scenario', () => {
  it('opens in the Live Visualization, and resets to its own values', () => {
    const scenario = toScenario({ ...settings, count: 50 });
    const opened = scenarioReducer(initialScenarioState, { type: 'open', scenario });
    expect(opened).toMatchObject({ scenario, settings: { k: 10, cellSize: 25 } });
    const edited = scenarioReducer(opened, { type: 'edit', change: { k: 3 } });
    expect(isModified(edited)).toBe(true);
    const reset = scenarioReducer(edited, { type: 'reset' });
    expect(reset.scenario).toBe(scenario);
    expect(isModified(reset)).toBe(false);
  });
});

describe('dashboard', () => {
  const html = (shown?: Experiment) =>
    renderToStaticMarkup(createElement(Dashboard, { experiment: shown, replies: null }));

  it('shows dataset statistics, latency, speedup and correctness', () => {
    const page = html(experiment);
    for (const text of ['4,000', '1,000', '500 of 1,600', '>77<', '5×', '0.019 ms', '0.15 ms', '✓ Same 10 drivers']) {
      expect(page).toContain(text);
    }
  });

  it('explains what to do when nothing was measured yet', () => {
    expect(html()).toContain('No experiments yet');
    expect(html()).toContain('No benchmark since');
  });

  it('reports no speedup for an empty dataset', () => {
    const empty: Experiment = {
      ...experiment,
      settings: { ...settings, count: 0 },
      result: { ...experiment.result, driverCount: 0, availableCount: 0 },
      foundCount: 0,
      nearest: [],
    };
    expect(html(empty)).toContain('The dataset is empty, so there is no work to compare');
    expect(html(empty)).not.toContain('5×');
  });

  it('warns clearly when the algorithms disagree', () => {
    const wrong = { ...experiment, result: { ...experiment.result, mismatches: 1 } };
    expect(html(wrong)).toContain('gave different answers');
    expect(html(wrong)).not.toContain('✓ Same');
  });

  it('formats time saved, including losses', () => {
    expect([4, 1, 0.5].map(formatTimeSaved)).toEqual(['75%', '0%', '−100%']);
  });
});
