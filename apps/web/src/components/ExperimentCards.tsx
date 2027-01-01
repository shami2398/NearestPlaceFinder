import {
  formatCount,
  formatMs,
  formatSpeedup,
  formatTimeSaved,
  hasSlowerTail,
  isClose,
  isSlower,
  slowerReason,
  verdict,
} from '../lib/benchmarkAnalysis';
import type { Experiment } from '../lib/experiment';
import { AlgorithmBars, AlgorithmLegend } from './AlgorithmBars';

const count = (value: number) => value.toLocaleString('en-US');

/** One line that identifies an experiment. */
export function describeSettings({ settings }: Experiment): string {
  const { query, k, cellSize, seed, spaceSize } = settings;
  return `K = ${k}, query (${query.x}, ${query.y}), cell size ${cellSize}, space ${spaceSize} × ${spaceSize}, seed ${seed}`;
}

interface CardProps {
  readonly experiment: Experiment;
}

export function DatasetCard({ experiment }: CardProps) {
  const { dataset, result, settings } = experiment;
  const perCell = dataset.occupiedCells === 0 ? 0 : result.driverCount / dataset.occupiedCells;
  const rows: readonly (readonly [string, string])[] = [
    ['Distribution', settings.distribution === 'uniform' ? 'Uniform' : 'Clustered'],
    ['Drivers', count(result.driverCount)],
    ['Available', count(result.availableCount)],
    ['Unavailable', count(dataset.unavailableCount)],
    ['Occupied cells', `${count(dataset.occupiedCells)} of ${count(dataset.totalCells)}`],
    ['Average per occupied cell', formatCount(perCell)],
    ['Fullest cell', count(dataset.largestCell)],
    ['In the query cell', count(dataset.queryCellCount)],
  ];
  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">Dataset</h2>
      <dl className="mt-2 space-y-1 text-sm tabular-nums">
        {rows.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-slate-600">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const latencyRows = [
  { title: 'Average', field: 'averageMs' },
  { title: 'p50', field: 'p50Ms' },
  { title: 'p95', field: 'p95Ms' },
] as const;

export function PerformanceCard({ experiment }: CardProps) {
  const { result } = experiment;
  const { grid, bruteForce } = result;
  if (result.driverCount === 0) {
    return (
      <section className="rounded-lg bg-white p-4">
        <h2 className="font-semibold">Performance</h2>
        <p className="mt-2 text-sm text-slate-700">
          The dataset is empty, so there is no work to compare and no speedup to report.
        </p>
      </section>
    );
  }
  const max = Math.max(...latencyRows.flatMap(({ field }) => [grid[field], bruteForce[field]]));
  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">Performance</h2>
      <p className="mt-1">
        <strong className="text-2xl">{formatSpeedup(result.speedup)}</strong>{' '}
        <span className="text-sm text-slate-700">
          brute force speed: the grid was {verdict(result)}
        </span>
      </p>
      {isSlower(result) && (
        <p className="mt-2 border-l-4 border-rose-500 pl-3 text-sm text-slate-700">
          ▼ Likely reason: {slowerReason(result)}
          {isClose(result) && ' The gap is under 10%, so it could be timing noise.'}
        </p>
      )}
      {hasSlowerTail(result) && (
        <p className="mt-2 border-l-4 border-rose-500 pl-3 text-sm text-slate-700">
          ▼ The grid was faster on average, but slower at p95. This is one repeated query, so that is
          timing variation rather than harder queries.
        </p>
      )}
      <AlgorithmLegend />
      <div className="mt-2 space-y-2">
        {latencyRows.map(({ title, field }) => (
          <div key={field} className="flex items-center">
            <span className="w-16 shrink-0 text-sm text-slate-600">{title}</span>
            <AlgorithmBars
              grid={grid[field]}
              bruteForce={bruteForce[field]}
              max={max}
              format={formatMs}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function CorrectnessLine({ experiment }: CardProps) {
  const { result, foundCount, settings } = experiment;
  if (result.mismatches > 0) {
    return (
      <p className="text-sm font-medium text-rose-700">
        ✗ The algorithms gave different answers. The grid result is wrong, so ignore its timings.
      </p>
    );
  }
  const shortage =
    result.driverCount === 0
      ? 'The dataset is empty.'
      : result.availableCount === 0
        ? 'Every driver is unavailable.'
        : foundCount < settings.k
          ? `Only ${count(foundCount)} available, fewer than K = ${count(settings.k)}.`
          : null;
  return (
    <p className="text-sm font-medium text-emerald-700">
      ✓ {foundCount === 0
        ? 'Both algorithms correctly found no driver'
        : `Same ${count(foundCount)} ${foundCount === 1 ? 'driver' : 'drivers'} and distances from both algorithms`}
      {shortage && <span className="font-normal text-slate-700">. {shortage}</span>}
    </p>
  );
}

export function WorkCard({ experiment }: CardProps) {
  const { grid, bruteForce, indexBuildMs, speedup, driverCount } = experiment.result;
  const rows: readonly (readonly [string, string, string])[] = [
    [
      'Drivers examined',
      count(grid.work.driversExamined),
      count(bruteForce.work.driversExamined),
    ],
    [
      'Distances calculated',
      count(grid.work.distanceCalculations),
      count(bruteForce.work.distanceCalculations),
    ],
    ['Cells visited', count(grid.work.visitedCells), '–'],
    ['Cells pruned', count(grid.work.prunedCells), '–'],
    ['Cell lookups', count(grid.work.cellLookups), '–'],
    ['Index build, once', formatMs(indexBuildMs), '–'],
    ['Time saved', driverCount === 0 ? '–' : formatTimeSaved(speedup), '–'],
  ];
  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">Work per query</h2>
      <table className="mt-2 w-full text-right text-sm tabular-nums">
        <thead className="text-slate-600">
          <tr>
            <th className="text-left font-normal">Metric</th>
            <th className="font-normal">Grid</th>
            <th className="font-normal">Brute force</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, gridValue, bruteValue]) => (
            <tr key={name}>
              <td className="py-0.5 text-left">{name}</td>
              <td>{gridValue}</td>
              <td>{bruteValue}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function NearestCard({ experiment }: CardProps) {
  const { nearest, foundCount } = experiment;
  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">Nearest available drivers</h2>
      {nearest.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">None.</p>
      ) : (
        <ol className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm tabular-nums">
          {nearest.map(({ id, distance }, i) => (
            <li key={id} className="flex justify-between">
              <span>
                {i + 1}. <strong>{id}</strong>
              </span>
              <span>{distance.toFixed(2)}</span>
            </li>
          ))}
        </ol>
      )}
      {foundCount > nearest.length && (
        <p className="mt-2 text-sm text-slate-600">
          First {nearest.length} of {count(foundCount)}.
        </p>
      )}
    </section>
  );
}
