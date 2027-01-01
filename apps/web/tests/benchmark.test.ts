import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BenchmarkReport } from '../src/components/BenchmarkReport';
import {
  casesOf,
  hasSlowerTail,
  slowerReason,
  speedupScale,
  summarise,
  verdict,
} from '../src/lib/benchmarkAnalysis';
import type { BenchmarkReply, BenchmarkResult } from '../src/lib/benchmarkApi';
import { defaultForm, matchingPreset, parseForm, presets } from '../src/lib/benchmarkForm';

// Made-up numbers: these tests check the handling of results, not the speed of the algorithms.
interface Made {
  drivers: number;
  grid: [average: number, p95: number];
  brute: [average: number, p95: number];
  examined?: number;
  lookups?: number;
  mismatches?: number;
}

function result(made: Made): BenchmarkResult {
  const { drivers, grid, brute, examined = 20, lookups = 9, mismatches = 0 } = made;
  const summary = ([averageMs, p95Ms]: [number, number], driversExamined: number, cells: number) => ({
    averageMs,
    p50Ms: averageMs,
    p95Ms,
    work: {
      driversExamined,
      distanceCalculations: driversExamined * 0.8,
      visitedCells: cells,
      prunedCells: 0,
      cellLookups: cells,
    },
  });
  return {
    driverCount: drivers,
    availableCount: drivers * 0.8,
    samplesPerAlgorithm: 1000,
    indexBuildMs: 0.5,
    grid: summary(grid, examined, lookups),
    bruteForce: summary(brute, drivers, 0),
    speedup: brute[0] / grid[0],
    mismatches,
  };
}

const reply = (distribution: 'uniform' | 'clustered', ...made: Made[]): BenchmarkReply => ({
  measuredAt: '2027-01-01T10:00:00.000Z',
  environment: { node: 'v24', cpu: 'Test CPU' },
  config: {
    sizes: made.map((m) => m.drivers),
    k: 10,
    cellSize: 25,
    seed: 1,
    distribution,
    availableRatio: 0.8,
    queryCount: 200,
    repetitions: 5,
  },
  results: made.map(result),
});

const slow: Made = { drivers: 100, grid: [0.04, 0.06], brute: [0.004, 0.006], examined: 15, lookups: 220 };
const fast: Made = { drivers: 20000, grid: [0.02, 0.03], brute: [0.4, 0.5] };
const tail: Made = { drivers: 5000, grid: [0.05, 0.2], brute: [0.1, 0.12] };
const html = (replies: BenchmarkReply[]) =>
  renderToStaticMarkup(createElement(BenchmarkReport, { replies }));

describe('analysis', () => {
  it('finds slower cases, slower tails, the best and the worst', () => {
    const summary = summarise([reply('uniform', slow, fast), reply('clustered', tail)]);
    expect(summary).toMatchObject({ total: 3, fasterCount: 2, queriesCompared: 600, mismatches: 0 });
    expect(summary.slower.map((c) => c.driverCount)).toEqual([100]);
    expect(summary.slowerTail.map((c) => c.driverCount)).toEqual([5000]);
    expect(summary.best.driverCount).toBe(20000);
    expect(summary.worst.driverCount).toBe(100);
  });

  it('lists a case once, as slower, when both its average and its p95 are worse', () => {
    expect(casesOf([reply('uniform', slow)]).some(hasSlowerTail)).toBe(false);
  });

  it('words close results carefully without hiding that the grid was slower', () => {
    const verdictFor = (grid: number, brute: number) =>
      verdict(casesOf([reply('uniform', { drivers: 9, grid: [grid, 1], brute: [brute, 1] })])[0]!);
    expect([verdictFor(2, 1), verdictFor(1, 0.95), verdictFor(1, 1.05), verdictFor(1, 2)]).toEqual([
      'slower',
      'slightly slower',
      'about equal',
      'faster',
    ]);
  });

  it('explains a slower case from its measured work', () => {
    const reason = (made: Made) => slowerReason(casesOf([reply('uniform', made)])[0]!);
    expect(reason(slow)).toContain('avoided 85 driver checks per query but needed 220 cell lookups');
    expect(reason({ ...slow, examined: 100, lookups: 1 })).toContain(
      'examined 100 of 100 drivers per query, so it saved almost nothing and paid for 1 cell lookup ',
    );
  });

  it('places ratios on a symmetric log scale that always includes 1×', () => {
    const scale = speedupScale([0.5, 2]);
    expect(scale.ticks.map((t) => Number(t.toFixed(3)))).toEqual([0.1, 1, 10]);
    expect(scale.position(1)).toBe(0.5);
    expect(scale.position(2) - 0.5).toBeCloseTo(0.5 - scale.position(0.5), 12);
    const wide = speedupScale([0.004, 300]);
    expect(wide.position(0.004)).toBeGreaterThan(0);
    expect(wide.position(300)).toBeLessThan(1);
  });
});

describe('form', () => {
  it('has only valid presets', () => {
    for (const preset of presets) {
      expect(parseForm(preset.form).errors).toEqual({});
      expect(matchingPreset(preset.form)).toBe(preset);
    }
    expect(matchingPreset({ ...defaultForm, k: '11' })).toBeUndefined();
  });

  it('sorts sizes and accepts the limits', () => {
    const { settings } = parseForm({ sizes: ' 50000,1 ', k: '1000', cellSize: '1.5', seed: '0' });
    expect(settings).toEqual({ sizes: [1, 50000], k: 1000, cellSize: 1.5, seed: 0 });
  });

  it.each([
    ['sizes', ['', '0', '50001', '1.5', '10,', '10,,20', 'abc', '-5', '1,2,3,4,5,6', '10, 10']],
    ['k', ['', '0', '1001', '2.5', 'x']],
    ['cellSize', ['', '0', '0.9', '1001', 'NaN', 'Infinity']],
    ['seed', ['', '-1', '1.5', '2147483648']],
  ] as const)('explains an invalid %s', (name, values) => {
    for (const value of values) {
      const { settings, errors } = parseForm({ ...defaultForm, [name]: value });
      expect(settings, value).toBeNull();
      expect(Object.keys(errors), value).toEqual([name]);
    }
  });
});

describe('report', () => {
  it('shows every measured number and highlights the losses', () => {
    const page = html([reply('uniform', slow, fast), reply('clustered', tail)]);
    for (const text of [
      'Grid was faster in 2 of 3 cases',
      'Same drivers and distances from both algorithms in all 600',
      '100 uniform drivers: 0.1×',
      '5,000 clustered drivers: slower at p95 only',
      '20× faster',
      '0.1× slower',
      '0.004 ms',
      '0.06 ms',
    ]) {
      expect(page).toContain(text);
    }
  });

  it('says so when the grid never lost', () => {
    expect(html([reply('uniform', fast)])).toContain('Nowhere in this run');
  });

  it('warns clearly when the algorithms disagree', () => {
    const page = html([reply('uniform', { ...fast, mismatches: 3 })]);
    expect(page).toContain('disagreed in 3 of');
    expect(page).not.toContain('Same drivers and distances');
  });
});
