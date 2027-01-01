import type { Distribution } from '@npf/core';
import type { BenchmarkReply, BenchmarkResult } from './benchmarkApi';

/** One dataset: a distribution and a size. */
export interface BenchmarkCase extends BenchmarkResult {
  readonly distribution: Distribution;
}

/** Differences smaller than this can change sides from run to run. */
const NOISE_MARGIN = 0.1;

const significant = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const formatMs = (ms: number) => `${significant.format(ms)} ms`;
export const formatSpeedup = (speedup: number) => `${significant.format(speedup)}×`;
/** Share of brute-force time that the grid saves. Negative when the grid is slower. */
export const formatTimeSaved = (speedup: number) =>
  `${whole.format((1 - 1 / speedup) * 100).replace('-', '−')}%`;
/** Mean counts: a decimal matters for 12.5 drivers, not for 12,480. */
export const formatCount = (count: number) => (count < 100 ? oneDecimal : whole).format(count);

export const caseName = ({ distribution, driverCount }: BenchmarkCase) =>
  `${whole.format(driverCount)} ${distribution} drivers`;

export const casesOf = (replies: readonly BenchmarkReply[]): BenchmarkCase[] =>
  replies.flatMap(({ config, results }) =>
    results.map((result) => ({ ...result, distribution: config.distribution })),
  );

export const isSlower = ({ speedup }: BenchmarkCase) => speedup < 1;
export const isClose = ({ speedup }: BenchmarkCase) =>
  speedup > 1 - NOISE_MARGIN && speedup < 1 + NOISE_MARGIN;
/** The average hides these: most queries are faster, but the slowest ones are not. */
export const hasSlowerTail = (c: BenchmarkCase) => !isSlower(c) && c.grid.p95Ms > c.bruteForce.p95Ms;

export function verdict(c: BenchmarkCase): string {
  if (isClose(c)) return isSlower(c) ? 'slightly slower' : 'about equal';
  return isSlower(c) ? 'slower' : 'faster';
}

/** Explains a slower case from its measured work, not from the scenario that was chosen. */
export function slowerReason(c: BenchmarkCase): string {
  const { driversExamined, cellLookups } = c.grid.work;
  const lookups = `${formatCount(cellLookups)} cell ${cellLookups === 1 ? 'lookup' : 'lookups'}`;
  if (driversExamined >= 0.9 * c.driverCount) {
    return `The grid still examined ${formatCount(driversExamined)} of ${formatCount(c.driverCount)} drivers per query, so it saved almost nothing and paid for ${lookups} as well.`;
  }
  return `The grid avoided ${formatCount(c.driverCount - driversExamined)} driver checks per query but needed ${lookups}. Finding and ordering cells cost more than the simple checks it avoided.`;
}

export interface Summary {
  readonly total: number;
  readonly fasterCount: number;
  readonly best: BenchmarkCase;
  readonly worst: BenchmarkCase;
  readonly slower: readonly BenchmarkCase[];
  readonly slowerTail: readonly BenchmarkCase[];
  readonly queriesCompared: number;
  readonly mismatches: number;
}

export function summarise(replies: readonly BenchmarkReply[]): Summary {
  const cases = casesOf(replies);
  const bySpeedup = [...cases].sort((a, b) => a.speedup - b.speedup);
  const slower = bySpeedup.filter(isSlower);
  return {
    total: cases.length,
    fasterCount: cases.length - slower.length,
    best: bySpeedup.at(-1)!,
    worst: bySpeedup[0]!,
    slower,
    slowerTail: cases.filter(hasSlowerTail),
    queriesCompared: replies.reduce((sum, r) => sum + r.config.queryCount * r.results.length, 0),
    mismatches: cases.reduce((sum, c) => sum + c.mismatches, 0),
  };
}

/** Log scale for ratios, so 0.5× and 2× are equally far from 1×. Returns 0 to 1. */
export function speedupScale(speedups: readonly number[]) {
  const logs = speedups.map(Math.log10);
  const low = Math.min(-1, Math.floor(Math.min(...logs)));
  const high = Math.max(1, Math.ceil(Math.max(...logs)));
  return {
    position: (speedup: number) => (Math.log10(speedup) - low) / (high - low),
    ticks: Array.from({ length: high - low + 1 }, (_, i) => 10 ** (low + i)),
  };
}
