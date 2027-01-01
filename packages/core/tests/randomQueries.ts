import {
  bruteForceSearch,
  createRandom,
  generateDrivers,
  GridIndex,
  gridSearch,
  type Driver,
  type Point,
  type RandomSource,
} from '../src/index';
import { findMismatch, oracle } from './oracle';

interface Dataset {
  readonly drivers: readonly Driver[];
  /** Half-width of the space, used to choose queries and cell sizes. */
  readonly size: number;
  readonly nextQuery: () => Point;
}

const between = (random: RandomSource, min: number, max: number) => min + random() * (max - min);
const integer = (random: RandomSource, min: number, max: number) =>
  Math.floor(between(random, min, max + 1));

function generated(random: RandomSource, distribution: 'uniform' | 'clustered'): Dataset {
  const size = 10 ** between(random, -1, 4);
  const drivers = generateDrivers({
    seed: integer(random, 0, 1e9),
    count: integer(random, 0, 400),
    bounds: { minX: -size, maxX: size, minY: -size, maxY: size },
    distribution,
    availableRatio: random(),
    clusterSpread: 10 ** between(random, -4, -1),
  });
  const coordinate = () => between(random, -1.5 * size, 1.5 * size);
  return { drivers, size, nextQuery: () => ({ x: coordinate(), y: coordinate() }) };
}

function placed(random: RandomSource, count: number, size: number, coordinate: () => number): Dataset {
  const drivers = Array.from({ length: count }, (_, i): Driver => ({
    id: `${integer(random, 0, 1e6)}-${i}`, // Id order is unrelated to position or input order.
    x: coordinate(),
    y: coordinate(),
    status: random() < 0.8 ? 'available' : 'unavailable',
  }));
  return { drivers, size, nextQuery: () => ({ x: coordinate(), y: coordinate() }) };
}

/** Every category straddles the origin, so all of them include negative coordinates. */
export const categories: Record<string, (random: RandomSource) => Dataset> = {
  uniform: (random) => generated(random, 'uniform'),
  clustered: (random) => generated(random, 'clustered'),
  sparse: (random) =>
    placed(random, integer(random, 0, 12), 1e6, () => between(random, -1e6, 1e6)),
  'equal distances and duplicates': (random) =>
    placed(random, integer(random, 1, 120), 5, () => integer(random, -5, 5)),
  'entirely negative': (random) =>
    placed(random, integer(random, 1, 200), 100, () => between(random, -300, -100)),
};

export interface CategoryReport {
  queries: number;
  /** Queries where the Kth and next driver were exactly tied, so the id decided the answer. */
  decidedById: number;
  mismatches: string[];
}

/** Compares grid search and brute force with the oracle. Fully determined by the seed. */
export function compareRandomQueries(
  category: string,
  seed: number,
  datasets: number,
  queriesPerDataset = 20,
): CategoryReport {
  const random = createRandom(seed);
  const report: CategoryReport = { queries: 0, decidedById: 0, mismatches: [] };
  for (let dataset = 0; dataset < datasets; dataset++) {
    const { drivers, size, nextQuery } = categories[category]!(random);
    const cellSize = size * 10 ** between(random, -2.5, 1);
    const index = new GridIndex(drivers, cellSize);
    for (let i = 0; i < queriesPerDataset; i++) {
      const query = nextQuery();
      const k = random() < 0.2 ? 1 : integer(random, 1, 40);
      const ranked = oracle(drivers, query, k + 1);
      const expected = ranked.slice(0, k);
      report.queries++;
      if (ranked.length > k && ranked[k]!.squared === ranked[k - 1]!.squared) report.decidedById++;

      const results = {
        grid: gridSearch(index, query, k),
        brute: bruteForceSearch(drivers, query, k),
      };
      for (const [name, result] of Object.entries(results)) {
        const problem = findMismatch(result, expected, query);
        if (problem) {
          report.mismatches.push(
            `${category} seed=${seed} dataset=${dataset} query=${i} cellSize=${cellSize} k=${k} ${name}: ${problem}`,
          );
        }
      }
    }
  }
  return report;
}
