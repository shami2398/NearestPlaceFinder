import {
  cellKey,
  cellOf,
  generateDrivers,
  type Distribution,
  type Driver,
  type Point,
  type Scenario,
  type SearchMetrics,
} from '@npf/core';
import { ApiError, callApi, hasNumbers, isRecord, unexpectedReply, WORK_FIELDS } from './api';
import type { RequestOptions } from './api';
import type { BenchmarkCase } from './benchmarkAnalysis';

/** Everything that decides an experiment's dataset and answer. */
export interface ExperimentSettings {
  readonly count: number;
  readonly distribution: Distribution;
  readonly availablePercent: number;
  readonly seed: number;
  /** Side of the square that holds the drivers, starting at (0, 0). */
  readonly spaceSize: number;
  readonly cellSize: number;
  readonly k: number;
  readonly query: Point;
}

export interface DatasetStats {
  readonly unavailableCount: number;
  readonly occupiedCells: number;
  readonly totalCells: number;
  readonly largestCell: number;
  readonly queryCellCount: number;
}

interface FoundDriver extends Point {
  readonly id: string;
  readonly distance: number;
}

export interface Experiment {
  readonly settings: ExperimentSettings;
  readonly measuredAt: string;
  readonly dataset: DatasetStats;
  /** Measured like a benchmark case, but for one query. */
  readonly result: BenchmarkCase;
  readonly foundCount: number;
  /** The first few answers, for display. */
  readonly nearest: readonly FoundDriver[];
  /** Short hashes, to check that running the same settings again gives the same data and answer. */
  readonly datasetHash: string;
  readonly answerHash: string;
}

/** Repetitions per algorithm. The first ones are not timed, so the server can optimise its code. */
export const WARM_UP_RUNS = 150;
export const TIMED_RUNS = 100;
const SHOWN_NEIGHBOURS = 20;

const CHANGED =
  'The drivers on the server changed during the experiment, perhaps from another tab or a restart. Run it again.';

/**
 * Generates the dataset on the server, then repeats the query with both algorithms.
 * All timings are the server's own, so network time is never included.
 */
export async function runExperiment(
  settings: ExperimentSettings,
  options: RequestOptions & { readonly onProgress?: (percent: number) => void } = {},
): Promise<Experiment> {
  const { query, k, cellSize } = settings;
  await callApi('POST', '/datasets', datasetOptions(settings), options);
  const drivers = readDrivers(await callApi('GET', '/drivers', undefined, options));
  const availableCount = drivers.filter((d) => d.status === 'available').length;
  if (drivers.length !== settings.count) throw new ApiError(CHANGED);

  const grid = new Repeated(async () =>
    readSearch(await callApi('POST', '/search/grid', { query, k, cellSize }, options)),
  );
  const bruteForce = new Repeated(async () =>
    readSearch(await callApi('POST', '/search/brute-force', { query, k }, options)),
  );
  const runs = WARM_UP_RUNS + TIMED_RUNS;
  for (let i = 0; i < runs; i++) {
    if (i % 25 === 0) options.onProgress?.(Math.round((i / runs) * 100));
    // Alternate which algorithm goes first, so neither always gets a warmer cache.
    for (const search of i % 2 === 0 ? [grid, bruteForce] : [bruteForce, grid]) await search.run();
  }

  const checked = bruteForce.first;
  const byId = new Map(drivers.map((d) => [d.id, d]));
  const isCurrent = (n: FoundDriver) => byId.get(n.id)?.x === n.x && byId.get(n.id)?.y === n.y;
  if (
    checked.metrics.driversExamined !== drivers.length ||
    checked.metrics.distanceCalculations !== availableCount ||
    !checked.neighbours.every(isCurrent)
  ) {
    throw new ApiError(CHANGED);
  }

  const gridSummary = grid.summary();
  const bruteSummary = bruteForce.summary();
  const answer = JSON.stringify(checked.neighbours);
  return {
    settings,
    measuredAt: new Date().toISOString(),
    dataset: describeDataset(drivers, settings),
    result: {
      distribution: settings.distribution,
      driverCount: drivers.length,
      availableCount,
      samplesPerAlgorithm: TIMED_RUNS,
      indexBuildMs: grid.first.indexBuildMs,
      grid: gridSummary,
      bruteForce: bruteSummary,
      speedup: bruteSummary.averageMs / gridSummary.averageMs,
      mismatches: JSON.stringify(grid.first.neighbours) === answer ? 0 : 1,
    },
    foundCount: checked.neighbours.length,
    nearest: checked.neighbours.slice(0, SHOWN_NEIGHBOURS),
    datasetHash: hash(JSON.stringify(drivers)),
    answerHash: hash(answer),
  };
}

interface SearchReply {
  readonly neighbours: readonly FoundDriver[];
  readonly metrics: SearchMetrics;
  readonly executionTimeMs: number;
  readonly indexBuildMs: number;
}

/** One algorithm's repetitions. Only the time may differ between them. */
class Repeated {
  private readonly times: number[] = [];
  private firstReply: SearchReply | null = null;
  private expected = '';

  constructor(private readonly search: () => Promise<SearchReply>) {}

  async run(): Promise<void> {
    const reply = await this.search();
    const answer = JSON.stringify([reply.neighbours, reply.metrics]);
    if (this.firstReply === null) {
      this.firstReply = reply;
      this.expected = answer;
    } else if (answer !== this.expected) throw new ApiError(CHANGED);
    this.times.push(reply.executionTimeMs);
  }

  get first(): SearchReply {
    return this.firstReply!;
  }

  summary() {
    const times = this.times.slice(WARM_UP_RUNS).sort((a, b) => a - b);
    // Nearest-rank percentiles, the same rule as the benchmark API.
    const percentile = (fraction: number) => times[Math.ceil(fraction * times.length) - 1]!;
    const averageMs = times.reduce((sum, time) => sum + time, 0) / times.length;
    if (averageMs === 0) throw new ApiError('The searches were too fast to measure');
    return {
      averageMs,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      work: this.first.metrics,
    };
  }
}

const datasetOptions = ({ count, distribution, seed, spaceSize, ...s }: ExperimentSettings) => ({
  count,
  distribution,
  seed,
  availableRatio: s.availablePercent / 100,
  bounds: { minX: 0, maxX: spaceSize, minY: 0, maxY: spaceSize },
});

function describeDataset(
  drivers: readonly Driver[],
  { cellSize, spaceSize, query }: ExperimentSettings,
): DatasetStats {
  const keyOf = (point: Point) => {
    const { cx, cy } = cellOf(point, cellSize);
    return cellKey(cx, cy);
  };
  const perCell = new Map<string, number>();
  for (const driver of drivers) {
    const key = keyOf(driver);
    perCell.set(key, (perCell.get(key) ?? 0) + 1);
  }
  return {
    unavailableCount: drivers.filter((d) => d.status === 'unavailable').length,
    occupiedCells: perCell.size,
    totalCells: Math.ceil(spaceSize / cellSize) ** 2,
    largestCell: [...perCell.values()].reduce((a, b) => Math.max(a, b), 0),
    queryCellCount: perCell.get(keyOf(query)) ?? 0,
  };
}

function readDrivers(reply: unknown): readonly Driver[] {
  const isDriver = (d: unknown) =>
    isRecord(d) &&
    typeof d.id === 'string' &&
    Number.isFinite(d.x) &&
    Number.isFinite(d.y) &&
    (d.status === 'available' || d.status === 'unavailable');
  if (!isRecord(reply) || !Array.isArray(reply.drivers) || !reply.drivers.every(isDriver)) {
    throw unexpectedReply();
  }
  return reply.drivers as Driver[];
}

function readSearch(reply: unknown): SearchReply {
  const isNeighbour = (n: unknown) =>
    hasNumbers(n, ['distance']) &&
    typeof n.id === 'string' &&
    Number.isFinite(n.x) &&
    Number.isFinite(n.y);
  if (
    !hasNumbers(reply, ['executionTimeMs']) ||
    !hasNumbers(reply.metrics, WORK_FIELDS) ||
    !Array.isArray(reply.neighbours) ||
    !reply.neighbours.every(isNeighbour)
  ) {
    throw unexpectedReply();
  }
  const { neighbours, metrics, executionTimeMs, index } = reply;
  return {
    neighbours: neighbours as FoundDriver[],
    metrics: metrics as unknown as SearchMetrics,
    executionTimeMs: executionTimeMs as number,
    indexBuildMs: hasNumbers(index, ['buildTimeMs']) ? (index.buildTimeMs as number) : 0,
  };
}

/** FNV-1a: enough to notice a difference, not meant for security. */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return (value >>> 0).toString(16).padStart(8, '0');
}

export const sameSettings = (a: ExperimentSettings, b: ExperimentSettings) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Same settings must give the same drivers, answer and work. Only the timings may differ. */
export const isReproduced = (a: Experiment, b: Experiment) =>
  a.datasetHash === b.datasetHash &&
  a.answerHash === b.answerHash &&
  (['grid', 'bruteForce'] as const).every((name) =>
    WORK_FIELDS.every((field) => a.result[name].work[field] === b.result[name].work[field]),
  );

/** More drivers than this would be slow and unreadable in the step-by-step view. */
export const MAX_VISUAL_DRIVERS = 500;

/** Generates the same drivers in the browser, for the Live Visualization. */
export function toScenario(settings: ExperimentSettings): Scenario {
  const { count, distribution, availablePercent, seed, query, k, cellSize } = settings;
  return {
    id: 'generated',
    title: `Generated (${count} drivers)`,
    lesson: `From the Experiment Lab: ${count} ${distribution} drivers, ${availablePercent}% available, seed ${seed}.`,
    drivers: generateDrivers(datasetOptions(settings)),
    query,
    k,
    cellSize,
  };
}
