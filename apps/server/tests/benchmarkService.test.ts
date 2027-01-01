import { describe, expect, it } from 'vitest';
import { runBenchmark, type BenchmarkConfig } from '../src/services/benchmarkService';
import { mean, percentile } from '../src/services/stats';

const config: BenchmarkConfig = {
  sizes: [300],
  distribution: 'clustered',
  seed: 1,
  k: 5,
  cellSize: 50,
  availableRatio: 0.5,
  queryCount: 10,
  repetitions: 2,
};

describe('benchmark timings', () => {
  it('come only from the clock', async () => {
    // Every timed section lasts exactly one tick more than the previous one, so
    // the 1st is the index build and the next 40 alternate between algorithms.
    let calls = 0;
    let time = 0;
    const clock = () => (calls++ % 2 === 0 ? time : (time += Math.ceil(calls / 2)));
    const [result] = await runBenchmark(config, clock);

    const brute: number[] = [];
    const grid: number[] = [];
    let duration = 2;
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 10; i++) {
        const order = (round + i) % 2 === 0 ? [brute, grid] : [grid, brute];
        for (const times of order) times.push(duration++);
      }
    }
    expect(result!.indexBuildMs).toBe(1);
    expect(result!.bruteForce).toMatchObject({
      averageMs: mean(brute),
      p50Ms: percentile(brute, 0.5),
      p95Ms: percentile(brute, 0.95),
    });
    expect(result!.grid).toMatchObject({
      averageMs: mean(grid),
      p50Ms: percentile(grid, 0.5),
      p95Ms: percentile(grid, 0.95),
    });
    expect(result!.speedup).toBe(mean(brute) / mean(grid));
  });

  it('work counts are reproducible from the seed', async () => {
    const [first] = await runBenchmark(config);
    const [second] = await runBenchmark(config);
    expect(second!.grid.work).toEqual(first!.grid.work);
    expect(second!.bruteForce.work).toEqual(first!.bruteForce.work);
  });
});

it('percentiles use the nearest rank', () => {
  const values = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6];
  expect(percentile(values, 0.5)).toBe(5);
  expect(percentile(values, 0.95)).toBe(10);
  expect(percentile([7], 0.5)).toBe(7);
  expect(mean(values)).toBe(5.5);
});
