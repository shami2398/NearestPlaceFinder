import { useState } from 'react';
import { caseName, casesOf } from '../lib/benchmarkAnalysis';
import type { AlgorithmSummary, BenchmarkReply } from '../lib/benchmarkApi';
import { AlgorithmBars, AlgorithmLegend, algorithms } from './AlgorithmBars';
import { ChartTooltip } from './ChartTooltip';

export interface Measure {
  readonly id: string;
  readonly title: string;
  readonly value: (summary: AlgorithmSummary) => number;
  readonly format: (value: number) => string;
}

interface ComparisonChartProps {
  readonly title: string;
  readonly note: string;
  readonly measures: readonly Measure[];
  readonly replies: readonly BenchmarkReply[];
}

/** Grid and brute-force bars per dataset. Both distributions share one scale, so they compare. */
export function ComparisonChart({ title, note, measures, replies }: ComparisonChartProps) {
  const [selectedId, setSelectedId] = useState(measures[0]!.id);
  const selected = measures.find(({ id }) => id === selectedId)!;
  const max = Math.max(
    ...casesOf(replies).flatMap((c) => algorithms.map(({ key }) => selected.value(c[key]))),
  );

  return (
    <section className="rounded-lg bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <div role="group" aria-label={title} className="flex rounded-md border border-slate-300 p-0.5">
          {measures.map((measure) => (
            <button
              key={measure.id}
              type="button"
              aria-pressed={measure === selected}
              onClick={() => setSelectedId(measure.id)}
              className="rounded px-2.5 py-1 text-sm font-medium aria-pressed:bg-slate-800 aria-pressed:text-white"
            >
              {measure.title}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-600">{note}</p>
      <AlgorithmLegend />

      <div className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {replies.map((reply) => (
          <div key={reply.config.distribution} className="min-w-0">
            <h3 className="text-sm font-medium capitalize">{reply.config.distribution}</h3>
            {casesOf([reply]).map((c) => (
              <div
                key={c.driverCount}
                tabIndex={0}
                role="group"
                aria-label={`${caseName(c)}: ${algorithms
                  .map(({ key, title: name }) => `${name} ${selected.format(selected.value(c[key]))}`)
                  .join(', ')}`}
                className="group relative flex items-center rounded py-1.5 hover:bg-slate-50 focus:bg-slate-50"
              >
                <span className="w-14 shrink-0 pr-2 text-right text-xs text-slate-600 tabular-nums">
                  {c.driverCount.toLocaleString('en-US')}
                </span>
                <AlgorithmBars
                  grid={selected.value(c.grid)}
                  bruteForce={selected.value(c.bruteForce)}
                  max={max}
                  format={selected.format}
                />
                <ChartTooltip>
                  <p className="font-medium">{caseName(c)}</p>
                  <table className="mt-1 tabular-nums">
                    <thead className="text-slate-600">
                      <tr>
                        <td />
                        {algorithms.map(({ key, title: name }) => (
                          <th key={key} className="pl-4 text-right font-normal">
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {measures.map((measure) => (
                        <tr key={measure.id}>
                          <td className="text-slate-600">{measure.title}</td>
                          {algorithms.map(({ key }) => (
                            <td key={key} className="pl-4 text-right font-semibold">
                              {measure.format(measure.value(c[key]))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ChartTooltip>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-600">Rows are dataset sizes, in drivers.</p>
    </section>
  );
}
