import {
  caseName,
  casesOf,
  formatCount,
  formatMs,
  formatSpeedup,
  formatTimeSaved,
  isClose,
  slowerReason,
  summarise,
  verdict,
  type Summary,
} from '../lib/benchmarkAnalysis';
import type { BenchmarkReply } from '../lib/benchmarkApi';
import { ComparisonChart, type Measure } from './ComparisonChart';
import { SpeedupChart } from './SpeedupChart';

const latencyMeasures: readonly Measure[] = [
  { id: 'average', title: 'Average', value: (a) => a.averageMs, format: formatMs },
  { id: 'p50', title: 'p50', value: (a) => a.p50Ms, format: formatMs },
  { id: 'p95', title: 'p95', value: (a) => a.p95Ms, format: formatMs },
];

const workMeasures: readonly Measure[] = [
  {
    id: 'examined',
    title: 'Drivers examined',
    value: (a) => a.work.driversExamined,
    format: formatCount,
  },
  {
    id: 'distances',
    title: 'Distances calculated',
    value: (a) => a.work.distanceCalculations,
    format: formatCount,
  },
];

export function BenchmarkReport({ replies }: { readonly replies: readonly BenchmarkReply[] }) {
  const { config, environment, measuredAt } = replies[0]!;
  const summary = summarise(replies);

  return (
    <div className="mt-4 space-y-4">
      <section className="rounded-lg bg-white p-4">
        <h2 className="text-lg font-semibold">
          Grid was faster in {summary.fasterCount} of {summary.total} cases
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          Best for the grid: {formatSpeedup(summary.best.speedup)} brute force speed with{' '}
          {caseName(summary.best)}. Worst: {formatSpeedup(summary.worst.speedup)} with{' '}
          {caseName(summary.worst)}.
        </p>
        <Correctness summary={summary} />
        <p className="mt-2 text-xs text-slate-600">
          K = {config.k}, cell size {config.cellSize}, seed {config.seed},{' '}
          {formatCount(config.availableRatio * 100)}% of drivers available. Measured{' '}
          {new Date(measuredAt).toLocaleString()} on {environment.cpu}, Node {environment.node}.
        </p>
      </section>

      <SlowerCases summary={summary} />

      <SpeedupChart replies={replies} />
      <ComparisonChart
        title="Time per query"
        note="Shorter is better. p50 is the typical query; 95% of queries finish within p95."
        measures={latencyMeasures}
        replies={replies}
      />
      <ComparisonChart
        title="Work per query"
        note="Mean per query. Examined includes unavailable drivers; distances are only calculated for available ones."
        measures={workMeasures}
        replies={replies}
      />
      <ResultsTable replies={replies} />

      <section className="rounded-lg bg-white p-4 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-slate-900">How to read this</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Brute force checks every driver, so its time grows with the dataset. The grid checks only
            nearby cells, but pays for finding and ordering those cells.
          </li>
          <li>
            Each algorithm is timed {(config.queryCount * config.repetitions).toLocaleString('en-US')} times per dataset:{' '}
            {config.queryCount} random queries, {config.repetitions} runs each, after an untimed
            warm-up. They take turns going first.
          </li>
          <li>
            Building the grid is timed separately and is not part of the speedup. It pays off only
            when several queries use the same driver positions.
          </li>
          <li>
            Timings change between runs and computers, so run more than once before trusting a small
            difference, above all just after starting the server. The work counts do not change for
            the same settings.
          </li>
        </ul>
      </section>
    </div>
  );
}

function Correctness({ summary }: { readonly summary: Summary }) {
  const { mismatches, queriesCompared } = summary;
  return mismatches === 0 ? (
    <p className="mt-2 text-sm font-medium text-emerald-700">
      ✓ Same drivers and distances from both algorithms in all {queriesCompared.toLocaleString('en-US')}{' '}
      queries
    </p>
  ) : (
    <p className="mt-2 text-sm font-medium text-rose-700">
      ✗ The algorithms disagreed in {mismatches.toLocaleString('en-US')} of{' '}
      {queriesCompared.toLocaleString('en-US')} queries. The grid result is wrong, so ignore its
      timings.
    </p>
  );
}

function SlowerCases({ summary }: { readonly summary: Summary }) {
  const { slower, slowerTail } = summary;
  if (slower.length === 0 && slowerTail.length === 0) {
    return (
      <section className="rounded-lg bg-white p-4 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-slate-900">Where the grid was slower</h2>
        <p className="mt-1">
          Nowhere in this run. Try the Small datasets or Cells too small setup to see it lose.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-lg border-l-4 border-rose-500 bg-white p-4 text-sm text-slate-700">
      <h2 className="text-base font-semibold text-slate-900">Where the grid was slower</h2>
      <ul className="mt-2 space-y-3">
        {slower.map((c) => (
          <li key={caseName(c)}>
            <strong className="text-slate-900">
              ▼ {caseName(c)}: {formatSpeedup(c.speedup)}
            </strong>{' '}
            ({formatMs(c.grid.averageMs)} against {formatMs(c.bruteForce.averageMs)})
            <span className="block">
              Likely reason: {slowerReason(c)}
              {isClose(c) && ' The gap is under 10%, so it could be timing noise.'}
            </span>
          </li>
        ))}
        {slowerTail.map((c) => (
          <li key={caseName(c)}>
            <strong className="text-slate-900">▼ {caseName(c)}: slower at p95 only</strong> (
            {formatMs(c.grid.p95Ms)} against {formatMs(c.bruteForce.p95Ms)})
            <span className="block">
              The average favours the grid, but its slowest queries are slower than brute
              force&apos;s. Likely reason: queries that start far from any driver must search more
              cells.
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const headings = [
  'Drivers',
  'Algorithm',
  'Average',
  'p50',
  'p95',
  'Examined',
  'Distances',
  'Cells visited',
  'Cell lookups',
  'Index build',
  'Grid speedup',
  'Time saved',
  'Mismatches',
];

function ResultsTable({ replies }: { readonly replies: readonly BenchmarkReply[] }) {
  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">All results</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-right text-sm whitespace-nowrap tabular-nums [&_td]:pl-4">
          <thead className="text-slate-600">
            <tr>
              {headings.map((heading, i) => (
                <th key={heading} className={`py-1 font-normal ${i === 0 ? 'text-left' : i === 1 ? 'pl-4 text-left' : 'pl-4'}`}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          {casesOf(replies).map((c) => (
            <tbody key={caseName(c)} className="border-t border-slate-200">
              <tr>
                <th rowSpan={2} className="text-left align-top font-medium">
                  {caseName(c)}
                </th>
                <td className="text-left">Grid</td>
                <td>{formatMs(c.grid.averageMs)}</td>
                <td>{formatMs(c.grid.p50Ms)}</td>
                <td>{formatMs(c.grid.p95Ms)}</td>
                <td>{formatCount(c.grid.work.driversExamined)}</td>
                <td>{formatCount(c.grid.work.distanceCalculations)}</td>
                <td>{formatCount(c.grid.work.visitedCells)}</td>
                <td>{formatCount(c.grid.work.cellLookups)}</td>
                <td>{formatMs(c.indexBuildMs)}</td>
                <td className="font-medium">
                  {formatSpeedup(c.speedup)} {verdict(c)}
                </td>
                <td>{formatTimeSaved(c.speedup)}</td>
                <td className={c.mismatches > 0 ? 'font-medium text-rose-700' : undefined}>
                  {c.mismatches}
                </td>
              </tr>
              <tr>
                <td className="text-left">Brute force</td>
                <td>{formatMs(c.bruteForce.averageMs)}</td>
                <td>{formatMs(c.bruteForce.p50Ms)}</td>
                <td>{formatMs(c.bruteForce.p95Ms)}</td>
                <td>{formatCount(c.bruteForce.work.driversExamined)}</td>
                <td>{formatCount(c.bruteForce.work.distanceCalculations)}</td>
                <td>–</td>
                <td>–</td>
                <td>–</td>
                <td>–</td>
                <td>–</td>
                <td>–</td>
              </tr>
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}
