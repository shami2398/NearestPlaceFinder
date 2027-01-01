import {
  assertValidCellSize,
  assertValidDrivers,
  assertValidK,
  assertValidPoint,
  ValidationError,
  type Bounds,
  type Distribution,
  type Driver,
  type DriverStatus,
  type GenerateDriversOptions,
  type Point,
} from '@npf/core';
import type { BenchmarkConfig } from '../services/benchmarkService';
import { MAX_DRIVERS } from '../services/driverStore';
import { BodyReader } from './bodyReader';

const MAX_ID_LENGTH = 100;
const DEFAULT_BOUNDS: Bounds = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
const DISTRIBUTIONS: readonly Distribution[] = ['uniform', 'clustered'];

export function parseNewDriver(body: unknown): Driver {
  const reader = BodyReader.from(body, ['id', 'x', 'y', 'status']);
  const id = reader.string('id');
  if (id.trim() === '' || id.length > MAX_ID_LENGTH) {
    throw new ValidationError(`"id" must contain 1 to ${MAX_ID_LENGTH} characters, not only spaces`);
  }
  return checkedDriver({
    id,
    x: reader.number('x'),
    y: reader.number('y'),
    status: reader.string('status', 'available') as DriverStatus, // Checked by core below.
  });
}

/** Applies a partial update to an existing driver. The id cannot change. */
export function parseDriverUpdate(body: unknown, current: Driver): Driver {
  const allowed = ['x', 'y', 'status'];
  const reader = BodyReader.from(body, allowed);
  if (!allowed.some((name) => reader.has(name))) {
    throw new ValidationError(`Provide at least one field to update: ${allowed.join(', ')}`);
  }
  return checkedDriver({
    id: current.id,
    x: reader.number('x', current.x),
    y: reader.number('y', current.y),
    status: reader.string('status', current.status) as DriverStatus,
  });
}

function checkedDriver(driver: Driver): Driver {
  assertValidDrivers([driver]);
  return driver;
}

export function parseDatasetOptions(body: unknown): Required<GenerateDriversOptions> {
  const reader = BodyReader.from(body, [
    'count',
    'distribution',
    'seed',
    'bounds',
    'availableRatio',
    'clusterCount',
    'clusterSpread',
  ]);
  return {
    count: reader.integer('count', 0, MAX_DRIVERS),
    distribution: parseDistribution(reader),
    seed: reader.number('seed', 1),
    bounds: reader.has('bounds') ? parseBounds(reader) : DEFAULT_BOUNDS,
    availableRatio: reader.number('availableRatio', 1),
    clusterCount: reader.integer('clusterCount', 1, 1000, 5),
    clusterSpread: reader.number('clusterSpread', 0.04),
  };
}

function parseDistribution(reader: BodyReader, fallback?: Distribution): Distribution {
  const name = reader.string('distribution', fallback);
  const distribution = DISTRIBUTIONS.find((d) => d === name);
  if (!distribution) {
    throw new ValidationError(
      `Unknown distribution "${name}". Supported: ${DISTRIBUTIONS.join(', ')}`,
    );
  }
  return distribution;
}

function parseBounds(reader: BodyReader): Bounds {
  const bounds = reader.object('bounds', ['minX', 'maxX', 'minY', 'maxY']);
  return {
    minX: bounds.number('minX'),
    maxX: bounds.number('maxX'),
    minY: bounds.number('minY'),
    maxY: bounds.number('maxY'),
  };
}

export interface SearchRequest {
  readonly query: Point;
  readonly k: number;
}

export function parseBruteForceRequest(body: unknown): SearchRequest {
  return parseSearch(BodyReader.from(body, ['query', 'k']));
}

export function parseGridRequest(body: unknown): SearchRequest & { readonly cellSize: number } {
  const reader = BodyReader.from(body, ['query', 'k', 'cellSize']);
  const cellSize = reader.number('cellSize');
  assertValidCellSize(cellSize);
  return { ...parseSearch(reader), cellSize };
}

function parseSearch(reader: BodyReader): SearchRequest {
  const point = reader.object('query', ['x', 'y']);
  const query = { x: point.number('x'), y: point.number('y') };
  const k = reader.number('k');
  assertValidPoint(query, 'Query');
  assertValidK(k);
  return { query, k };
}

/** Limits keep one benchmark to seconds rather than minutes. */
export function parseBenchmarkConfig(body: unknown): BenchmarkConfig {
  const reader = BodyReader.from(body ?? {}, [
    'sizes',
    'distribution',
    'seed',
    'k',
    'cellSize',
    'availableRatio',
    'queryCount',
    'repetitions',
  ]);
  const sizes = reader.array('sizes', [1000, 5000, 20000]);
  const valid = (size: unknown): size is number =>
    Number.isSafeInteger(size) && (size as number) >= 1 && (size as number) <= MAX_DRIVERS;
  if (sizes.length < 1 || sizes.length > 5 || !sizes.every(valid)) {
    throw new ValidationError(
      `"sizes" must contain 1 to 5 whole numbers, each from 1 to ${MAX_DRIVERS}`,
    );
  }
  const cellSize = reader.number('cellSize', 25);
  if (!(cellSize >= 1 && cellSize <= 1000)) {
    throw new ValidationError(
      `"cellSize" must be from 1 to 1000 in the 1000 x 1000 benchmark space, received ${cellSize}`,
    );
  }
  return {
    sizes,
    distribution: parseDistribution(reader, 'uniform'),
    seed: reader.integer('seed', 0, 2 ** 31 - 1, 2026),
    k: reader.integer('k', 1, 1000, 10),
    cellSize,
    availableRatio: reader.number('availableRatio', 0.8),
    queryCount: reader.integer('queryCount', 1, 500, 200),
    repetitions: reader.integer('repetitions', 1, 10, 5),
  };
}
