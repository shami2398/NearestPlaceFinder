import type { Distribution, SearchMetrics } from '@npf/core';
import {
  callApi,
  hasNumbers,
  isRecord,
  unexpectedReply,
  WORK_FIELDS,
  type RequestOptions,
} from './api';

export interface BenchmarkSettings {
  readonly sizes: readonly number[];
  readonly k: number;
  readonly cellSize: number;
  readonly seed: number;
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
  readonly mismatches: number;
}

/** The reply of `POST /api/benchmarks`, which covers one distribution. */
export interface BenchmarkReply {
  readonly measuredAt: string;
  readonly environment: { readonly node: string; readonly cpu: string };
  readonly config: BenchmarkSettings & {
    readonly distribution: Distribution;
    readonly availableRatio: number;
    readonly queryCount: number;
    readonly repetitions: number;
  };
  readonly results: readonly BenchmarkResult[];
}

export const DISTRIBUTIONS = ['uniform', 'clustered'] as const satisfies readonly Distribution[];

/**
 * Benchmarks every distribution, one after the other: the API refuses parallel
 * benchmarks because they would distort each other's timings.
 */
export async function runBenchmarks(
  settings: BenchmarkSettings,
  options: RequestOptions & { readonly onStart?: (distribution: Distribution) => void } = {},
): Promise<BenchmarkReply[]> {
  const replies: BenchmarkReply[] = [];
  for (const distribution of DISTRIBUTIONS) {
    options.onStart?.(distribution);
    replies.push(await requestBenchmark(settings, distribution, options));
  }
  return replies;
}

async function requestBenchmark(
  settings: BenchmarkSettings,
  distribution: Distribution,
  options: RequestOptions,
): Promise<BenchmarkReply> {
  const reply = await callApi('POST', '/benchmarks', { ...settings, distribution }, options);
  if (!isReplyTo(settings, distribution, reply)) throw unexpectedReply();
  return reply;
}

export const isSummary = (value: unknown): boolean =>
  hasNumbers(value, ['averageMs', 'p50Ms', 'p95Ms']) &&
  hasNumbers(value.work, WORK_FIELDS);

/** Checks the reply before it is charted, including that it answers the request that was sent. */
function isReplyTo(
  settings: BenchmarkSettings,
  distribution: Distribution,
  body: unknown,
): body is BenchmarkReply {
  if (!isRecord(body) || typeof body.measuredAt !== 'string') return false;
  const { config, environment, results } = body;
  return (
    isRecord(environment) &&
    typeof environment.node === 'string' &&
    typeof environment.cpu === 'string' &&
    hasNumbers(config, ['k', 'cellSize', 'seed', 'availableRatio', 'queryCount', 'repetitions']) &&
    config.distribution === distribution &&
    config.k === settings.k &&
    config.cellSize === settings.cellSize &&
    Array.isArray(results) &&
    results.length === settings.sizes.length &&
    results.every(
      (result: unknown, i) =>
        hasNumbers(result, ['samplesPerAlgorithm', 'indexBuildMs', 'speedup', 'mismatches']) &&
        result.driverCount === settings.sizes[i] &&
        Number(result.speedup) > 0 &&
        isSummary(result.bruteForce) &&
        isSummary(result.grid),
    )
  );
}
