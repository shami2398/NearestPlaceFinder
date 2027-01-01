import { bruteForceSearch, generateDrivers, scenarios, type Driver } from '@npf/core';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

let server: Server;
let base: string;

beforeEach(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

// Response bodies are checked field by field in the assertions.
type Reply = { status: number; body: any };

async function send(method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const get = (path: string) => send('GET', path);
const post = (path: string, body?: unknown) => send('POST', path, body);
const patch = (path: string, body?: unknown) => send('PATCH', path, body);

async function addAll(drivers: readonly Driver[]) {
  for (const driver of drivers) expect((await post('/drivers', driver)).status).toBe(201);
}
const ids = (reply: Reply) => reply.body.neighbours.map((n: { id: string }) => n.id);

function expectError(reply: Reply, status: number, code: string, message: RegExp) {
  expect(reply.status).toBe(status);
  expect(reply.body).toEqual({ error: { code, message: expect.stringMatching(message) } });
}

describe('drivers', () => {
  it('starts empty, then adds, lists and updates drivers', async () => {
    expect((await get('/drivers')).body).toEqual({ count: 0, availableCount: 0, drivers: [] });

    const added = await post('/drivers', { id: 'A', x: -2.5, y: 4 });
    expect(added).toEqual({
      status: 201,
      body: { driver: { id: 'A', x: -2.5, y: 4, status: 'available' } },
    });

    const updated = await patch('/drivers/A', { x: 9, status: 'unavailable' });
    expect(updated.status).toBe(200);
    expect(updated.body.driver).toEqual({ id: 'A', x: 9, y: 4, status: 'unavailable' });
    expect((await get('/drivers')).body).toEqual({
      count: 1,
      availableCount: 0,
      drivers: [updated.body.driver],
    });
  });

  it('accepts ids that need URL encoding', async () => {
    await post('/drivers', { id: 'cab 7/é', x: 0, y: 0 });
    const reply = await patch(`/drivers/${encodeURIComponent('cab 7/é')}`, { x: 1 });
    expect(reply.body.driver.x).toBe(1);
  });

  it('rejects duplicates and unknown ids without changing anything', async () => {
    await post('/drivers', { id: 'A', x: 1, y: 1 });
    expectError(await post('/drivers', { id: 'A', x: 5, y: 5 }), 409, 'DRIVER_EXISTS', /PATCH/);
    expectError(await patch('/drivers/B', { x: 1 }), 404, 'DRIVER_NOT_FOUND', /"B"/);
    expect((await get('/drivers')).body.drivers).toMatchObject([{ id: 'A', x: 1 }]);
  });

  it.each([
    [{ x: 1, y: 1 }, /"id" is required/],
    [{ id: 7, x: 1, y: 1 }, /"id" must be a string/],
    [{ id: '  ', x: 1, y: 1 }, /"id" must contain/],
    [{ id: 'x'.repeat(101), x: 1, y: 1 }, /"id" must contain/],
    [{ id: 'A', y: 1 }, /"x" is required/],
    [{ id: 'A', x: '1', y: 1 }, /"x" must be a number/],
    [{ id: 'A', x: null, y: 1 }, /"x" must be a number/],
    [{ id: 'A', x: 1, y: 2e9 }, /y must be a finite number/],
    [{ id: 'A', x: 1, y: 1, status: 'busy' }, /unknown status "busy"/],
    [{ id: 'A', x: 1, y: 1, status: true }, /"status" must be a string/],
    [{ id: 'A', x: 1, y: 1, speed: 3 }, /Unknown field "speed"/],
    [[], /must be a JSON object/],
  ])('rejects the new driver %j', async (body, message) => {
    expectError(await post('/drivers', body), 400, 'VALIDATION_ERROR', message);
    expect((await get('/drivers')).body.count).toBe(0);
  });

  it.each([
    [{}, /at least one field/],
    [{ id: 'B' }, /Unknown field "id"/],
    [{ x: 'far' }, /"x" must be a number/],
    [{ status: 'offline' }, /unknown status/],
  ])('rejects the update %j', async (body, message) => {
    await post('/drivers', { id: 'A', x: 1, y: 1 });
    expectError(await patch('/drivers/A', body), 400, 'VALIDATION_ERROR', message);
    expect((await get('/drivers')).body.drivers).toEqual([
      { id: 'A', x: 1, y: 1, status: 'available' },
    ]);
  });
});

describe('datasets', () => {
  it.each(['uniform', 'clustered'] as const)('generates a reproducible %s dataset', async (distribution) => {
    const options = {
      count: 300,
      distribution,
      seed: 5,
      availableRatio: 0.6,
      bounds: { minX: -50, maxX: 50, minY: -20, maxY: 20 },
    };
    await post('/drivers', { id: 'old', x: 0, y: 0 });
    const reply = await post('/datasets', options);
    expect(reply.status).toBe(201);
    expect(reply.body).toMatchObject({ count: 300, options });
    const { drivers, availableCount } = (await get('/drivers')).body;
    expect(drivers).toEqual(generateDrivers(options)); // Same generator; "old" was replaced.
    expect(availableCount).toBe(reply.body.availableCount);
  });

  it.each([
    [{ distribution: 'uniform' }, /"count" is required/],
    [{ count: 10 }, /"distribution" is required/],
    [{ count: 10, distribution: 'spiral' }, /Unknown distribution "spiral". Supported: uniform/],
    [{ count: -1, distribution: 'uniform' }, /"count" must be a whole number/],
    [{ count: 1.5, distribution: 'uniform' }, /"count" must be a whole number/],
    [{ count: 50001, distribution: 'uniform' }, /0 to 50000/],
    [{ count: 1, distribution: 'uniform', seed: 0.5 }, /Seed/],
    [{ count: 1, distribution: 'uniform', availableRatio: 2 }, /ratio/],
    [{ count: 1, distribution: 'clustered', clusterCount: 0 }, /"clusterCount"/],
    [{ count: 1, distribution: 'clustered', clusterSpread: 0 }, /spread/],
    [{ count: 1, distribution: 'uniform', bounds: { minX: 0 } }, /"bounds.maxX" is required/],
    [{ count: 1, distribution: 'uniform', bounds: 5 }, /"bounds" must be an object/],
    [
      { count: 1, distribution: 'uniform', bounds: { minX: 9, maxX: 1, minY: 0, maxY: 1 } },
      /min < max/,
    ],
  ])('rejects %j and keeps the current drivers', async (body, message) => {
    await post('/drivers', { id: 'A', x: 1, y: 1 });
    expectError(await post('/datasets', body), 400, 'VALIDATION_ERROR', message);
    expect((await get('/drivers')).body.count).toBe(1);
  });
});

describe('search', () => {
  const both = async (query: { x: number; y: number }, k: number, cellSize: number) => {
    const grid = await post('/search/grid', { query, k, cellSize });
    const brute = await post('/search/brute-force', { query, k });
    expect([grid.status, brute.status]).toEqual([200, 200]);
    expect(grid.body.neighbours).toEqual(brute.body.neighbours);
    return { grid, brute };
  };

  it.each(scenarios.filter((s) => s.expectedIds))(
    '$title gives the expected answer over HTTP',
    async ({ drivers, query, k, cellSize, expectedIds }) => {
      await addAll(drivers);
      const { grid } = await both(query, k, cellSize);
      expect(ids(grid)).toEqual(expectedIds);
    },
  );

  it('returns an empty list for an empty dataset', async () => {
    const { grid, brute } = await both({ x: 0, y: 0 }, 3, 10);
    expect(grid.body.neighbours).toEqual([]);
    expect(brute.body.metrics.driversExamined).toBe(0);
  });

  it('never returns unavailable drivers, and follows availability changes at once', async () => {
    await addAll([
      { id: 'near', x: 1, y: 0, status: 'unavailable' },
      { id: 'far', x: 50, y: 0, status: 'available' },
    ]);
    const origin = { x: 0, y: 0 };
    const { grid, brute } = await both(origin, 2, 10);
    expect(ids(grid)).toEqual(['far']);
    expect(brute.body.metrics).toMatchObject({ driversExamined: 2, distanceCalculations: 1 });

    await patch('/drivers/near', { status: 'available' });
    expect(ids((await both(origin, 2, 10)).grid)).toEqual(['near', 'far']);
    await patch('/drivers/near', { x: 900 });
    expect(ids((await both(origin, 2, 10)).grid)).toEqual(['far', 'near']);
    await patch('/drivers/far', { status: 'unavailable' });
    await patch('/drivers/near', { status: 'unavailable' });
    expect(ids((await both(origin, 2, 10)).grid)).toEqual([]);
  });

  it('returns every available driver when K is larger', async () => {
    await addAll([
      { id: 'A', x: -5, y: -5, status: 'available' },
      { id: 'B', x: -50, y: 20, status: 'available' },
      { id: 'C', x: 0, y: 0, status: 'unavailable' },
    ]);
    expect(ids((await both({ x: -4, y: -4 }, 1000, 7)).grid)).toEqual(['A', 'B']);
  });

  it.each(['uniform', 'clustered'] as const)(
    'matches core brute force on %s data with negative coordinates',
    async (distribution) => {
      const options = {
        seed: 9,
        count: 500,
        distribution,
        availableRatio: 0.7,
        bounds: { minX: -500, maxX: -100, minY: -300, maxY: 300 },
      };
      await post('/datasets', options);
      const drivers = generateDrivers(options);
      for (const query of [{ x: -300, y: -12.5 }, { x: -100, y: 300 }, { x: 800, y: -900 }]) {
        for (const cellSize of [5, 40, 1000]) {
          const { grid } = await both(query, 12, cellSize);
          const expected = bruteForceSearch(drivers, query, 12).neighbours;
          expect(grid.body.neighbours).toEqual(
            expected.map(({ driver: { id, x, y }, distance }) => ({ id, x, y, distance })),
          );
        }
      }
    },
  );

  it('reuses the index until the cell size or the drivers change', async () => {
    await post('/datasets', { count: 100, distribution: 'uniform' });
    const reused = async (cellSize: number) =>
      (await post('/search/grid', { query: { x: 1, y: 1 }, k: 1, cellSize })).body.index.reused;
    expect([await reused(10), await reused(10), await reused(20)]).toEqual([false, true, false]);
    await post('/drivers', { id: 'new', x: 1, y: 1 });
    expect(await reused(20)).toBe(false);
  });

  const query = { x: 0, y: 0 };
  it.each([
    [{ k: 1, cellSize: 1 }, /"query" is required/],
    [{ query: [0, 0], k: 1, cellSize: 1 }, /"query" must be an object/],
    [{ query: { x: 0 }, k: 1, cellSize: 1 }, /"query.y" is required/],
    [{ query: { x: '0', y: 0 }, k: 1, cellSize: 1 }, /"query.x" must be a number/],
    [{ query: { x: 1e10, y: 0 }, k: 1, cellSize: 1 }, /Query: x must be a finite number/],
    [{ query, cellSize: 1 }, /"k" is required/],
    [{ query, k: '2', cellSize: 1 }, /"k" must be a number/],
    [{ query, k: 0, cellSize: 1 }, /K must be a positive integer/],
    [{ query, k: -3, cellSize: 1 }, /K must be a positive integer/],
    [{ query, k: 1.5, cellSize: 1 }, /K must be a positive integer/],
  ])('both searches reject %j', async (body, message) => {
    expectError(await post('/search/grid', body), 400, 'VALIDATION_ERROR', message);
    const { cellSize: _, ...withoutCellSize } = body;
    expectError(await post('/search/brute-force', withoutCellSize), 400, 'VALIDATION_ERROR', message);
  });

  it.each([
    [{ query, k: 1 }, /"cellSize" is required/],
    [{ query, k: 1, cellSize: 0 }, /Cell size must be/],
    [{ query, k: 1, cellSize: -5 }, /Cell size must be/],
    [{ query, k: 1, cellsize: 5 }, /Unknown field "cellsize"/],
  ])('grid search rejects %j', async (body, message) => {
    expectError(await post('/search/grid', body), 400, 'VALIDATION_ERROR', message);
  });
});

describe('benchmarks', () => {
  const small = { sizes: [200, 800], queryCount: 20, repetitions: 2 };

  it('reports consistent measurements for each size', async () => {
    const { status, body } = await post('/benchmarks', small);
    expect(status).toBe(200);
    expect(body.config).toMatchObject({ ...small, k: 10, cellSize: 25, distribution: 'uniform' });
    expect(body.results.map((r: { driverCount: number }) => r.driverCount)).toEqual([200, 800]);
    for (const result of body.results) {
      const { bruteForce, grid } = result;
      expect(result.mismatches).toBe(0);
      expect(result.samplesPerAlgorithm).toBe(40);
      expect(bruteForce.work.driversExamined).toBe(result.driverCount);
      expect(bruteForce.work.distanceCalculations).toBe(result.availableCount);
      expect(result.speedup).toBeCloseTo(bruteForce.averageMs / grid.averageMs, 8);
      expect(result.improvementPercent).toBeCloseTo((1 - 1 / result.speedup) * 100, 8);
      for (const summary of [bruteForce, grid]) {
        expect(summary.averageMs).toBeGreaterThan(0);
        expect(summary.p95Ms).toBeGreaterThanOrEqual(summary.p50Ms);
      }
    }
  });

  it('does not touch the stored drivers', async () => {
    await post('/drivers', { id: 'A', x: 1, y: 1 });
    await post('/benchmarks', small);
    expect((await get('/drivers')).body.count).toBe(1);
  });

  it('allows one benchmark at a time, and still answers other requests', async () => {
    const config = { sizes: [20000], queryCount: 300, repetitions: 3 };
    let finished = false;
    const first = post('/benchmarks', config).finally(() => (finished = true));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expectError(await post('/benchmarks', config), 409, 'BENCHMARK_RUNNING', /already running/);
    expect((await get('/health')).status).toBe(200);
    expect(finished).toBe(false);
    expect((await first).status).toBe(200);
    expect((await post('/benchmarks', small)).status).toBe(200); // The lock was released.
  });

  it.each([
    [{ sizes: [] }, /"sizes"/],
    [{ sizes: [0] }, /"sizes"/],
    [{ sizes: ['1000'] }, /"sizes"/],
    [{ sizes: [1, 2, 3, 4, 5, 6] }, /"sizes"/],
    [{ sizes: 1000 }, /"sizes" must be an array/],
    [{ sizes: [10], k: 0 }, /"k"/],
    [{ sizes: [10], cellSize: 0.5 }, /"cellSize"/],
    [{ sizes: [10], distribution: 'random' }, /Unknown distribution/],
    [{ sizes: [10], queryCount: 501 }, /"queryCount"/],
    [{ sizes: [10], availableRatio: -1 }, /ratio/],
  ])('rejects %j', async (body, message) => {
    expectError(await post('/benchmarks', body), 400, 'VALIDATION_ERROR', message);
  });
});

describe('protocol errors', () => {
  it('reports malformed JSON, missing bodies and unknown routes as JSON', async () => {
    expectError(await post('/drivers', '{"id":'), 400, 'INVALID_JSON', /not valid JSON/);
    expectError(await post('/drivers'), 400, 'VALIDATION_ERROR', /"id" is required/);
    expectError(await get('/nope'), 404, 'ROUTE_NOT_FOUND', /GET \/api\/nope/);
    expectError(await patch('/drivers/%zz', { x: 1 }), 400, 'BAD_REQUEST', /./);
  });

  it('rejects a body that is not labelled as JSON, instead of ignoring it', async () => {
    const response = await fetch(`${base}/benchmarks`, { method: 'POST', body: '{"sizes":[10]}' });
    const reply = { status: response.status, body: await response.json() };
    expectError(reply, 415, 'UNSUPPORTED_MEDIA_TYPE', /Content-Type: application\/json/);
  });

  it('rejects oversized bodies', async () => {
    const body = { id: 'A'.repeat(200_000), x: 1, y: 1 };
    expectError(await post('/drivers', body), 413, 'BODY_TOO_LARGE', /too large/);
  });
});
