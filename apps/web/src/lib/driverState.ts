import type { Driver } from '@npf/core';
import type { Frame } from './replay';

export type DriverState =
  | 'unreached'
  | 'unavailable'
  | 'skipped'
  | 'examined'
  | 'candidate'
  | 'nearest';

/** How each driver looks at a given step. */
export function driverStates(
  drivers: readonly Driver[],
  frame: Frame,
): ReadonlyMap<string, DriverState> {
  const candidateIds = new Set(frame.candidates.map((c) => c.driverId));
  return new Map(
    drivers.map(({ id, status }): [string, DriverState] => {
      const examined = frame.examinedIds.has(id);
      if (status === 'unavailable') return [id, examined ? 'skipped' : 'unavailable'];
      if (candidateIds.has(id)) return [id, frame.isFinished ? 'nearest' : 'candidate'];
      return [id, examined ? 'examined' : 'unreached'];
    }),
  );
}
