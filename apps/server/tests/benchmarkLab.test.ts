import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../web/src/lib/api';
import { runBenchmarks } from '../../web/src/lib/benchmarkApi';
import { createApp } from '../src/app';

// The Benchmark Lab's own client, sent over HTTP to the real API and to broken servers.

const settings = { sizes: [20, 300], k: 5, cellSize: 50, seed: 7 };
const servers: Server[] = [];

async function listen(handler: RequestListener): Promise<string> {
  const server = createServer(handler).listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const replyWith = (status: number, body: string) =>
  listen((_req, res) => {
    res.writeHead(status).end(body);
  });

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

describe('with the real API', () => {
  it('measures both distributions in turn with the requested settings', async () => {
    const baseUrl = await listen(createApp());
    const started: string[] = [];
    const replies = await runBenchmarks(settings, { baseUrl, onStart: (d) => started.push(d) });

    expect(started).toEqual(['uniform', 'clustered']);
    expect(replies.map((r) => r.config.distribution)).toEqual(['uniform', 'clustered']);
    for (const { config, results } of replies) {
      expect(config).toMatchObject(settings);
      expect(results.map((r) => r.driverCount)).toEqual([20, 300]);
      for (const result of results) {
        expect(result.mismatches).toBe(0);
        expect(result.bruteForce.work.driversExamined).toBe(result.driverCount);
        expect(result.speedup).toBeCloseTo(result.bruteForce.averageMs / result.grid.averageMs, 9);
      }
    }
  });

  it('accepts the smallest and the most extreme settings', async () => {
    const baseUrl = await listen(createApp());
    for (const edge of [
      { sizes: [1], k: 1000, cellSize: 1000, seed: 0 },
      { sizes: [1, 2, 3, 4, 5], k: 1, cellSize: 1, seed: 2 ** 31 - 1 },
    ]) {
      const replies = await runBenchmarks(edge, { baseUrl });
      expect(replies.flatMap((r) => r.results).every((r) => r.mismatches === 0)).toBe(true);
    }
  });

  it('shows the message of a validation error', async () => {
    const baseUrl = await listen(createApp());
    await expect(runBenchmarks({ ...settings, cellSize: 0 }, { baseUrl })).rejects.toThrow(
      /^"cellSize" must be from 1 to 1000/,
    );
  });

  it('explains that another benchmark is running, and works again afterwards', async () => {
    const baseUrl = await listen(createApp());
    const first = runBenchmarks({ ...settings, sizes: [5000] }, { baseUrl });
    await new Promise((resolve) => setTimeout(resolve, 30));
    await expect(runBenchmarks(settings, { baseUrl })).rejects.toThrow(
      'A benchmark is already running. Try again soon.',
    );
    await first;
    await expect(runBenchmarks(settings, { baseUrl })).resolves.toHaveLength(2);
  });

  it('stops before the second distribution when cancelled', async () => {
    const baseUrl = await listen(createApp());
    const controller = new AbortController();
    const started: string[] = [];
    const run = runBenchmarks(settings, {
      baseUrl,
      signal: controller.signal,
      onStart: (d) => started.push(d),
    });
    controller.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    expect(started).toEqual(['uniform']);
  });
});

describe('with a failing server', () => {
  const failure = async (baseUrl: string) => {
    const error = await runBenchmarks(settings, { baseUrl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    return (error as Error).message;
  };

  it('tells how to start the API when nothing answers', async () => {
    const baseUrl = await listen(() => {});
    const server = servers.pop()!;
    await new Promise((resolve) => server.close(resolve));
    expect(await failure(baseUrl)).toContain('npm run dev:server');
  });

  it('treats an empty proxy error the same way', async () => {
    expect(await failure(await replyWith(500, ''))).toContain('npm run dev:server');
  });

  it('handles a connection that drops halfway', async () => {
    const baseUrl = await listen((_req, res) => {
      res.writeHead(200, { 'Content-Length': '1000' }).write('{"results":');
      setTimeout(() => res.destroy(), 20);
    });
    expect(await failure(baseUrl)).toContain('did not answer');
  });

  it('rejects replies that are not benchmark results', async () => {
    for (const body of ['', '<html></html>', 'null', '[]', '{}', '{"results":[]}']) {
      expect(await failure(await replyWith(200, body))).toContain('does not understand');
    }
  });

  it('rejects results with missing numbers or for other settings', async () => {
    const real = (await runBenchmarks(settings, { baseUrl: await listen(createApp()) }))[0]!;
    const [first, second] = real.results;
    const broken: unknown[] = [
      { ...real, results: [first] },
      { ...real, results: [second, first] },
      { ...real, results: [first, { ...second, speedup: null }] },
      { ...real, results: [first, { ...second, grid: { ...second!.grid, p95Ms: undefined } }] },
      { ...real, config: { ...real.config, distribution: 'clustered' } },
      { ...real, config: { ...real.config, k: 6 } },
      { ...real, environment: undefined },
    ];
    for (const body of broken) {
      expect(await failure(await replyWith(200, JSON.stringify(body)))).toContain(
        'does not understand',
      );
    }
  });
});
