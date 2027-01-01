import {
  bruteForceSearch,
  GridIndex,
  gridSearch,
  type Driver,
  type Point,
  type SearchResult,
  type TraceEvent,
} from '@npf/core';

export type Algorithm = 'grid' | 'brute-force';

/** One real run: its result, and every event it emitted on the way. */
export interface Recording {
  readonly result: SearchResult;
  readonly events: readonly TraceEvent[];
}

export interface SearchView {
  readonly grid: Recording;
  readonly bruteForce: Recording;
  readonly resultsMatch: boolean;
}

function record(search: (onEvent: (event: TraceEvent) => void) => SearchResult): Recording {
  const events: TraceEvent[] = [];
  const result = search((event) => events.push(event));
  return { result, events };
}

/** Runs both algorithms once, recording what each of them does. */
export function runSearch(
  drivers: readonly Driver[],
  cellSize: number,
  query: Point,
  k: number,
): SearchView {
  const index = new GridIndex(drivers, cellSize);
  const grid = record((onEvent) => gridSearch(index, query, k, onEvent));
  const bruteForce = record((onEvent) => bruteForceSearch(drivers, query, k, onEvent));

  const found = grid.result.neighbours;
  const expected = bruteForce.result.neighbours;
  const resultsMatch =
    found.length === expected.length &&
    found.every((neighbour, i) => {
      const other = expected[i]!;
      return neighbour.driver.id === other.driver.id && neighbour.distance === other.distance;
    });
  return { grid, bruteForce, resultsMatch };
}
