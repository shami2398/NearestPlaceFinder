import type { Driver } from '@npf/core';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../web/src/lib/api';
import {
  isReproduced,
  runExperiment,
  TIMED_RUNS,
  toScenario,
  WARM_UP_RUNS,
  type ExperimentSettings,
} from '../../web/src/lib/experiment';
import { createApp } from '../src/app';

// The Experiment Lab's own client, sent over HTTP to the real API and to broken servers.

const settings: ExperimentSettings = {
  count: 300,
  distribution: 'clustered',
  availablePercent: 70,
  seed: 11,
  spaceSize: 400,
  cellSize: 20,
  k: 8,
  query: { x: 150, y: 210 },
};
const servers: Server[] = [];

async function listen(handler: RequestListener): Promise<string> {
  const server = createServer(handler).listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

const driversOn = async (baseUrl: string): Promise<Driver[]> =>
  ((await (await fetch(`${baseUrl}/api/drivers`)).json()) as { drivers: Driver[] }).drivers;

/** Ranks the drivers without using any project algorithm. */
const rank = (drivers: readonly Driver[], { query, k }: ExperimentSettings) =>
  drivers
    .filter((d) => d.status === 'available')
    .map((d) => ({ id: d.id, squared: (d.x - query.x) ** 2 + (d.y - query.y) ** 2 }))
    .sort((a, b) => a.squared - b.squared || (a.id < b.id ? -1 : 1))
    .slice(0, k)
    .map((d) => d.id);

describe('with the real API', () => {
  it.each(['uniform', 'clustered'] as const)('measures a %s dataset correctly', async (distribution) => {
    const baseUrl = await listen(createApp());
    const chosen = { ...settings, distribution };
    const { result, dataset, nearest, foundCount } = await runExperiment(chosen, { baseUrl });
    const drivers = await driversOn(baseUrl);

    expect(nearest.map((n) => n.id)).toEqual(rank(drivers, chosen));
    expect(foundCount).toBe(8);
    expect(result).toMatchObject({ driverCount: 300, mismatches: 0, samplesPerAlgorithm: TIMED_RUNS });
    expect(result.availableCount + dataset.unavailableCount).toBe(300);
    expect(result.bruteForce.work.driversExamined).toBe(300);
    expect(result.bruteForce.work.distanceCalculations).toBe(result.availableCount);
    expect(result.grid.work.driversExamined).toBeLessThan(300);
    expect(result.speedup).toBeCloseTo(result.bruteForce.averageMs / result.grid.averageMs, 9);

    const cells = new Map<string, number>();
    for (const { x, y } of drivers) {
      const key = `${Math.floor(x / 20)},${Math.floor(y / 20)}`;
      cells.set(key, (cells.get(key) ?? 0) + 1);
    }
    expect(dataset).toMatchObject({
      occupiedCells: cells.size,
      totalCells: 400,
      largestCell: Math.max(...cells.values()),
      queryCellCount: cells.get('7,10') ?? 0,
    });
  });

  it('gives the same data, answer and work for the same settings, also on another server', async () => {
    const baseUrl = await listen(createApp());
    const first = await runExperiment(settings, { baseUrl });
    const other = await runExperiment({ ...settings, seed: 12 }, { baseUrl });
    const again = await runExperiment(settings, { baseUrl });
    const elsewhere = await runExperiment(settings, { baseUrl: await listen(createApp()) });
    expect(isReproduced(first, again)).toBe(true);
    expect(isReproduced(first, elsewhere)).toBe(true);
    expect(isReproduced(first, other)).toBe(false);
  });

  it('generates the same drivers in the browser for the Live Visualization', async () => {
    const baseUrl = await listen(createApp());
    await runExperiment(settings, { baseUrl });
    expect(toScenario(settings).drivers).toEqual(await driversOn(baseUrl));
  });

  it('handles empty data, unavailable drivers, a large K and a query outside the space', async () => {
    const baseUrl = await listen(createApp());
    const empty = await runExperiment({ ...settings, count: 0 }, { baseUrl });
    expect(empty).toMatchObject({ foundCount: 0, nearest: [] });
    expect(empty.result).toMatchObject({ driverCount: 0, mismatches: 0 });
    expect(empty.dataset).toMatchObject({ occupiedCells: 0, largestCell: 0, queryCellCount: 0 });

    const none = await runExperiment({ ...settings, availablePercent: 0 }, { baseUrl });
    expect(none).toMatchObject({ foundCount: 0, dataset: { unavailableCount: 300 } });
    expect(none.result).toMatchObject({ availableCount: 0, mismatches: 0 });
    expect(none.result.bruteForce.work).toMatchObject({ driversExamined: 300, distanceCalculations: 0 });

    const all = await runExperiment({ ...settings, k: 1000 }, { baseUrl });
    expect(all.foundCount).toBe(all.result.availableCount);
    expect(all.nearest).toHaveLength(20);

    const outside = { ...settings, query: { x: -5000, y: 9000 } };
    const far = await runExperiment(outside, { baseUrl });
    expect(far.nearest.map((n) => n.id)).toEqual(rank(await driversOn(baseUrl), outside));
    expect(far.dataset.queryCellCount).toBe(0);
  });

  it('shows the message of a validation error', async () => {
    const baseUrl = await listen(createApp());
    await expect(runExperiment({ ...settings, count: 50_001 }, { baseUrl })).rejects.toThrow(
      /"count" must be/,
    );
  });

  it('stops when cancelled', async () => {
    const baseUrl = await listen(createApp());
    const controller = new AbortController();
    const run = runExperiment(settings, {
      baseUrl,
      signal: controller.signal,
      onProgress: (percent) => percent >= 50 && controller.abort(),
    });
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('when something goes wrong', () => {
  const failure = async (baseUrl: string) => {
    const error = await runExperiment(settings, { baseUrl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    return (error as Error).message;
  };

  it.each([
    ['before the first search', 2],
    ['during the warm-up', 20],
    ['during the timed runs', 2 * WARM_UP_RUNS + 20],
  ])('notices another tab replacing the drivers %s', async (_when, requestNumber) => {
    const app = createApp();
    let requests = 0;
    let replaced = false;
    const baseUrl: string = await listen((req, res) => {
      if (++requests !== requestNumber + 1 || replaced) return void app(req, res);
      replaced = true;
      // Same size, different seed: only the drivers themselves tell them apart.
      void fetch(`${baseUrl}/api/datasets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: 300, distribution: 'clustered', seed: 99, availableRatio: 0.7 }),
      }).then(() => app(req, res));
    });
    expect(await failure(baseUrl)).toContain('changed during the experiment');
    expect(replaced).toBe(true);
  });

  it('notices a server that restarted without its drivers', async () => {
    let app = createApp();
    let requests = 0;
    const baseUrl = await listen((req, res) => {
      if (++requests === 50) app = createApp();
      app(req, res);
    });
    expect(await failure(baseUrl)).toContain('changed during the experiment');
  });

  it('tells how to start the API when it stops halfway', async () => {
    const app = createApp();
    let requests = 0;
    const baseUrl = await listen((req, res) => {
      if (++requests > 40) req.socket.destroy();
      else app(req, res);
    });
    expect(await failure(baseUrl)).toContain('npm run dev:server');
  });

  it('rejects incomplete replies', async () => {
    const replies: Record<string, unknown>[] = [
      { '/api/drivers': { drivers: [{ id: 'A', x: 1 }] } },
      { '/api/drivers': {} },
      { '/api/search/grid': { neighbours: [], executionTimeMs: 1 } },
      { '/api/search/brute-force': { neighbours: [{ id: 'A' }], executionTimeMs: 1 } },
    ];
    for (const broken of replies) {
      const app = createApp();
      const baseUrl = await listen((req, res) => {
        const body = broken[req.url!];
        if (body === undefined) app(req, res);
        else res.writeHead(200).end(JSON.stringify(body));
      });
      expect(await failure(baseUrl)).toContain('does not understand');
    }
  });
});
