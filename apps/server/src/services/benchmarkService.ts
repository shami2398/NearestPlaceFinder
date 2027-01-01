import {
  bruteForceSearch,
  createRandom,
  generateDrivers,
  GridIndex,
  gridSearch,
  type Distribution,
  type SearchMetrics,
  type SearchResult,
} from '@npf/core';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { mean, percentile } from './stats';

export interface BenchmarkConfig {
  readonly sizes: readonly number[];
  readonly distribution: Distribution;
  readonly seed: number;
  readonly k: number;
  readonly cellSize: number;
  readonly availableRatio: number;
  /** Distinct query points per dataset, uniformly spread over the space. */
  readonly queryCount: number;
  /** Timed runs of every query with each algorithm. */
  readonly repetitions: number;
}

export interface AlgorithmSummary {
  readonly averageMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  /** Mean work per query. */
  readonly work: SearchMetrics;
}

export interface BenchmarkResult {
  readonly driverCount: number;
  readonly availableCount: number;
  readonly samplesPerAlgorithm: number;
  readonly indexBuildMs: number;
  readonly bruteForce: AlgorithmSummary;
  readonly grid: AlgorithmSummary;
  /** Average brute-force time / average grid time. Below 1 means the grid was slower. */
  readonly speedup: number;
  /** Time saved relative to brute force. Negative means the grid was slower. */
  readonly improvementPercent: number;
  /** Queries where the two algorithms disagreed. Anything but 0 is a bug. */
  readonly mismatches: number;
}

const SPACE = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
const WARM_UP_ROUNDS = 2;
const QUERIES_PER_TURN = 20;

/**
 * Measures both algorithms on the same drivers and queries. The clock is a
 * parameter so tests can prove that every reported time comes from it.
 */
export async function runBenchmark(
  config: BenchmarkConfig,
  now: () => number = () => performance.now(),
): Promise<BenchmarkResult[]> {
  const results: BenchmarkResult[] = [];
  for (const size of config.sizes) results.push(await benchmarkDataset(config, size, now));
  return results;
}

async function benchmarkDataset(
  config: BenchmarkConfig,
  size: number,
  now: () => number,
): Promise<BenchmarkResult> {
  const { seed, k, cellSize, distribution, availableRatio, queryCount, repetitions } = config;
  const drivers = generateDrivers({
    seed,
    count: size,
    bounds: SPACE,
    distribution,
    availableRatio,
  });
  const random = createRandom(seed + 1);
  const queries = Array.from({ length: queryCount }, () => ({
    x: random() * SPACE.maxX,
    y: random() * SPACE.maxY,
  }));

  const buildStart = now();
  const index = new GridIndex(drivers, cellSize);
  const indexBuildMs = now() - buildStart;

  const brute = (i: number) => bruteForceSearch(drivers, queries[i]!, k);
  const grid = (i: number) => gridSearch(index, queries[i]!, k);

  // Untimed: check the answers, count the work, and let the JIT compile both paths.
  const bruteWork: SearchMetrics[] = [];
  const gridWork: SearchMetrics[] = [];
  let mismatches = 0;
  for (let round = 0; round < WARM_UP_ROUNDS; round++) {
    await forEachQuery(queryCount, (i) => {
      const expected = brute(i);
      const actual = grid(i);
      if (round > 0) return;
      bruteWork.push(expected.metrics);
      gridWork.push(actual.metrics);
      if (!sameNeighbours(expected, actual)) mismatches++;
    });
  }

  const bruteTimes: number[] = [];
  const gridTimes: number[] = [];
  const time = (search: (i: number) => SearchResult, i: number, times: number[]) => {
    const start = now();
    search(i);
    times.push(now() - start);
  };
  for (let round = 0; round < repetitions; round++) {
    await forEachQuery(queryCount, (i) => {
      // Alternate which algorithm goes first, so neither always gets a warmer cache.
      if ((round + i) % 2 === 0) {
        time(brute, i, bruteTimes);
        time(grid, i, gridTimes);
      } else {
        time(grid, i, gridTimes);
        time(brute, i, bruteTimes);
      }
    });
  }

  const bruteAverage = mean(bruteTimes);
  const gridAverage = mean(gridTimes);
  return {
    driverCount: size,
    availableCount: drivers.filter((d) => d.status === 'available').length,
    samplesPerAlgorithm: bruteTimes.length,
    indexBuildMs,
    bruteForce: summarise(bruteTimes, bruteWork),
    grid: summarise(gridTimes, gridWork),
    speedup: bruteAverage / gridAverage,
    improvementPercent: ((bruteAverage - gridAverage) / bruteAverage) * 100,
    mismatches,
  };
}

/** Yields between groups of queries, so other requests are answered during a benchmark. */
async function forEachQuery(count: number, action: (i: number) => void): Promise<void> {
  for (let i = 0; i < count; i++) {
    if (i % QUERIES_PER_TURN === 0) await nextTurn();
    action(i);
  }
}

function sameNeighbours(a: SearchResult, b: SearchResult): boolean {
  return (
    a.neighbours.length === b.neighbours.length &&
    a.neighbours.every((neighbour, i) => {
      const other = b.neighbours[i]!;
      return neighbour.driver.id === other.driver.id && neighbour.distance === other.distance;
    })
  );
}

function summarise(times: readonly number[], work: readonly SearchMetrics[]): AlgorithmSummary {
  const average = (name: keyof SearchMetrics) => mean(work.map((metrics) => metrics[name]));
  return {
    averageMs: mean(times),
    p50Ms: percentile(times, 0.5),
    p95Ms: percentile(times, 0.95),
    work: {
      driversExamined: average('driversExamined'),
      distanceCalculations: average('distanceCalculations'),
      visitedCells: average('visitedCells'),
      prunedCells: average('prunedCells'),
      cellLookups: average('cellLookups'),
    },
  };
}
