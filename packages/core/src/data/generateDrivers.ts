import type { Bounds, Driver, Point } from '../types';
import { MAX_COORDINATE, ValidationError } from '../validation';
import { createRandom, nextGaussian, type RandomSource } from './random';

export type Distribution = 'uniform' | 'clustered';

export interface GenerateDriversOptions {
  readonly seed: number;
  readonly count: number;
  readonly bounds: Bounds;
  readonly distribution: Distribution;
  /** Probability that a driver is available. Defaults to 1. */
  readonly availableRatio?: number;
  /** Clustered only. Defaults to 5. */
  readonly clusterCount?: number;
  /** Clustered only: standard deviation as a fraction of each side. Defaults to 0.04. */
  readonly clusterSpread?: number;
}

const MAX_CLUSTER_ATTEMPTS = 20;

export function generateDrivers(options: GenerateDriversOptions): Driver[] {
  const { seed, count, bounds, distribution } = options;
  const { availableRatio = 1, clusterCount = 5, clusterSpread = 0.04 } = options;
  if (distribution !== 'uniform' && distribution !== 'clustered') {
    throw new ValidationError(`Unknown distribution "${String(distribution)}"`);
  }
  assertValidOptions({ seed, count, bounds, availableRatio, clusterCount, clusterSpread });

  const random = createRandom(seed);
  const nextPoint =
    distribution === 'uniform'
      ? () => uniformPoint(random, bounds)
      : clusteredPointSource(random, bounds, clusterCount, clusterSpread);
  // Zero-padding keeps string order equal to creation order for tie-breaking.
  const idWidth = String(count).length;

  return Array.from({ length: count }, (_, i): Driver => {
    const { x, y } = nextPoint();
    return {
      id: `D${String(i + 1).padStart(idWidth, '0')}`,
      x,
      y,
      status: random() < availableRatio ? 'available' : 'unavailable',
    };
  });
}

function uniformPoint(random: RandomSource, { minX, maxX, minY, maxY }: Bounds): Point {
  return { x: minX + random() * (maxX - minX), y: minY + random() * (maxY - minY) };
}

function clusteredPointSource(
  random: RandomSource,
  bounds: Bounds,
  clusterCount: number,
  spread: number,
): () => Point {
  const centres = Array.from({ length: clusterCount }, () => uniformPoint(random, bounds));
  const spreadX = spread * (bounds.maxX - bounds.minX);
  const spreadY = spread * (bounds.maxY - bounds.minY);

  return () => {
    const centre = centres[Math.floor(random() * centres.length)]!;
    // Resample points outside the space; clamping would pile them up on its edges.
    for (let attempt = 0; attempt < MAX_CLUSTER_ATTEMPTS; attempt++) {
      const x = centre.x + nextGaussian(random) * spreadX;
      const y = centre.y + nextGaussian(random) * spreadY;
      if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY) {
        return { x, y };
      }
    }
    return centre;
  };
}

function assertValidOptions(options: {
  seed: number;
  count: number;
  bounds: Bounds;
  availableRatio: number;
  clusterCount: number;
  clusterSpread: number;
}): void {
  const { seed, count, bounds, availableRatio, clusterCount, clusterSpread } = options;
  if (!Number.isSafeInteger(seed)) throw new ValidationError('Seed must be an integer');
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new ValidationError(`Driver count must be a non-negative integer, received ${count}`);
  }
  const { minX, maxX, minY, maxY } = bounds;
  const edgesValid = [minX, maxX, minY, maxY].every((v) => Math.abs(v) <= MAX_COORDINATE);
  if (!edgesValid || minX >= maxX || minY >= maxY) {
    throw new ValidationError('Bounds must be finite, in range, and have min < max on both axes');
  }
  if (!(availableRatio >= 0 && availableRatio <= 1)) {
    throw new ValidationError('Available ratio must be between 0 and 1');
  }
  if (!Number.isSafeInteger(clusterCount) || clusterCount < 1) {
    throw new ValidationError('Cluster count must be a positive integer');
  }
  if (!(clusterSpread > 0 && Number.isFinite(clusterSpread))) {
    throw new ValidationError('Cluster spread must be a positive number');
  }
}
