import type { BenchmarkReply } from '../lib/benchmarkApi';
import { summarise } from '../lib/benchmarkAnalysis';
import type { Experiment } from '../lib/experiment';
import {
  CorrectnessLine,
  DatasetCard,
  describeSettings,
  PerformanceCard,
} from './ExperimentCards';
import { SpeedupChart } from './SpeedupChart';

interface DashboardProps {
  readonly experiment: Experiment | undefined;
  readonly replies: readonly BenchmarkReply[] | null;
}

const linkStyle = 'font-medium text-blue-700 underline';

export function Dashboard({ experiment, replies }: DashboardProps) {
  return (
    <div className="mt-3 space-y-4">
      <p className="max-w-3xl text-slate-600">
        Given a passenger and many drivers, find the K nearest available drivers without checking
        every one. This project compares two ways to do it and measures when each is faster.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-lg bg-white p-4">
          <h2 className="font-semibold">Grid search</h2>
          <p className="mt-1 text-sm text-slate-700">
            Sorts drivers into square cells and searches outwards from the query. It stops only when
            no remaining cell can hold a closer driver.
          </p>
          <p className="mt-2 text-sm">
            <a href="#visualization" className={linkStyle}>
              Watch it step by step
            </a>
          </p>
        </section>
        <section className="rounded-lg bg-white p-4">
          <h2 className="font-semibold">Brute force</h2>
          <p className="mt-1 text-sm text-slate-700">
            Checks every driver. It is simple and always correct, so it is the reference for the
            grid&apos;s answers, but its time grows with the dataset.
          </p>
          <p className="mt-2 text-sm">
            <a href="#benchmark" className={linkStyle}>
              Compare their speed
            </a>
          </p>
        </section>
      </div>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-lg font-semibold">Latest experiment</h2>
          <a href="#experiment" className={`text-sm ${linkStyle}`}>
            {experiment ? 'Change or repeat it' : 'Run an experiment'}
          </a>
        </div>
        {experiment ? (
          <>
            <p className="mt-1 mb-1 text-sm text-slate-600">
              {describeSettings(experiment)}. Measured{' '}
              {new Date(experiment.measuredAt).toLocaleString()}.
            </p>
            <CorrectnessLine experiment={experiment} />
            <div className="mt-3 grid items-start gap-4 md:grid-cols-2">
              <DatasetCard experiment={experiment} />
              <PerformanceCard experiment={experiment} />
            </div>
          </>
        ) : (
          <p className="mt-2 rounded-lg bg-white p-4 text-sm text-slate-600">
            No experiments yet. Dataset statistics, latency and speedup appear here after the first
            one.
          </p>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-lg font-semibold">Latest benchmark</h2>
          <a href="#benchmark" className={`text-sm ${linkStyle}`}>
            {replies ? 'See all results' : 'Run a benchmark'}
          </a>
        </div>
        {replies ? (
          <>
            <BenchmarkSummary replies={replies} />
            <SpeedupChart replies={replies} />
          </>
        ) : (
          <p className="mt-2 rounded-lg bg-white p-4 text-sm text-slate-600">
            No benchmark since this page was opened. It shows how the speedup changes with the
            dataset size.
          </p>
        )}
      </section>
    </div>
  );
}

function BenchmarkSummary({ replies }: { readonly replies: readonly BenchmarkReply[] }) {
  const { fasterCount, total, mismatches } = summarise(replies);
  return (
    <p className="mt-1 mb-3 text-sm text-slate-700">
      Grid was faster in {fasterCount} of {total} cases.{' '}
      {mismatches === 0
        ? 'Both algorithms gave the same answers.'
        : 'The algorithms gave different answers, so the grid result is wrong.'}
    </p>
  );
}
