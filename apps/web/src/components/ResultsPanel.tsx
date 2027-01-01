import { explainStop } from '../lib/explain';
import type { Frame, LiveMetrics } from '../lib/replay';
import type { SearchView } from '../lib/runSearch';

interface ResultsPanelProps {
  readonly search: SearchView;
  readonly frame: Frame;
  readonly k: number;
}

const metricRows: readonly { name: keyof LiveMetrics; label: string; gridOnly?: boolean }[] = [
  { name: 'driversExamined', label: 'Drivers examined' },
  { name: 'distanceCalculations', label: 'Distances calculated' },
  { name: 'visitedCells', label: 'Cells explored', gridOnly: true },
  { name: 'prunedCells', label: 'Cells pruned', gridOnly: true },
];

export function ResultsPanel({ search, frame, k }: ResultsPanelProps) {
  const { grid, bruteForce, resultsMatch } = search;
  const { candidates, isFinished, kthDistance } = frame;
  const total = {
    grid: grid.result.metrics,
    bruteForce: bruteForce.result.metrics,
  };

  return (
    <>
      <section className="rounded-lg bg-white p-4">
        <h2 className="font-semibold">
          {isFinished ? 'Nearest available drivers' : 'Current candidates'}
        </h2>
        {candidates.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            {isFinished ? 'No available drivers.' : 'None yet.'}
          </p>
        ) : (
          <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
            {candidates.map(({ driverId, distance }, i) => (
              <li key={driverId} className="flex justify-between tabular-nums">
                <span>
                  {i + 1}. <strong>{driverId}</strong>
                </span>
                <span>{distance.toFixed(2)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-sm text-slate-600 tabular-nums">
          {kthDistance === null
            ? `${candidates.length} of ${k} found, no Kth distance yet`
            : `Kth distance: ${kthDistance.toFixed(2)}`}
        </p>
      </section>

      <section className="rounded-lg bg-white p-4">
        <h2 className="font-semibold">Work done</h2>
        <table className="mt-2 w-full text-sm tabular-nums">
          <thead className="text-slate-600">
            <tr className="align-bottom">
              <th className="text-left font-normal">
                <span className="sr-only">Metric</span>
              </th>
              <th className="pl-2 text-right font-semibold text-slate-900">Now</th>
              <th className="pl-2 text-right font-normal">Grid total</th>
              <th className="pl-2 text-right font-normal">Brute force total</th>
            </tr>
          </thead>
          <tbody>
            {metricRows.map(({ name, label, gridOnly }) => (
              <tr key={name}>
                <td className="py-0.5">{label}</td>
                <td className="text-right font-semibold">{frame.metrics[name]}</td>
                <td className="text-right">{total.grid[name]}</td>
                <td className="text-right">{gridOnly ? '–' : total.bruteForce[name]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p
          role="status"
          className={`mt-3 text-sm font-medium ${resultsMatch ? 'text-emerald-700' : 'text-rose-700'}`}
        >
          {resultsMatch
            ? 'Grid result matches brute force'
            : 'Grid result does not match brute force'}
        </p>
      </section>

      {frame.stop && (
        <section className="rounded-lg bg-white p-4">
          <h2 className="font-semibold">Why the search stopped</h2>
          <p className="mt-2 text-sm text-slate-700">{explainStop(frame.stop)}</p>
        </section>
      )}
    </>
  );
}
