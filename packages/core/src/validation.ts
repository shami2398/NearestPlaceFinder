import type { Driver, Point } from './types';

export class ValidationError extends Error {
  override readonly name = 'ValidationError';
}

/**
 * Together these limits keep cell indices below 1e15, inside the range where
 * JavaScript numbers represent integers exactly.
 */
export const MAX_COORDINATE = 1e9;
export const MIN_CELL_SIZE = 1e-6;

export function assertValidPoint(point: Point, label: string): void {
  for (const axis of ['x', 'y'] as const) {
    const value = point[axis];
    if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) {
      throw new ValidationError(
        `${label}: ${axis} must be a finite number within ±${MAX_COORDINATE}, received ${value}`,
      );
    }
  }
}

export function assertValidK(k: number): void {
  if (!Number.isSafeInteger(k) || k < 1) {
    throw new ValidationError(`K must be a positive integer, received ${k}`);
  }
}

export function assertValidCellSize(cellSize: number): void {
  if (!Number.isFinite(cellSize) || cellSize < MIN_CELL_SIZE) {
    throw new ValidationError(
      `Cell size must be a finite number of at least ${MIN_CELL_SIZE}, received ${cellSize}`,
    );
  }
}

/** IDs must be unique because they are the final tie-breaker. */
export function assertValidDrivers(drivers: readonly Driver[]): void {
  const seen = new Set<string>();
  for (const driver of drivers) {
    if (typeof driver.id !== 'string' || driver.id === '') {
      throw new ValidationError('Every driver needs a non-empty string id');
    }
    if (seen.has(driver.id)) throw new ValidationError(`Duplicate driver id "${driver.id}"`);
    seen.add(driver.id);
    if (driver.status !== 'available' && driver.status !== 'unavailable') {
      throw new ValidationError(`Driver ${driver.id}: unknown status "${String(driver.status)}"`);
    }
    assertValidPoint(driver, `Driver ${driver.id}`);
  }
}
