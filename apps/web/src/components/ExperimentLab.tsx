import type { Scenario } from '@npf/core';
import { useState } from 'react';
import { formatSpeedup, verdict } from '../lib/benchmarkAnalysis';
import {
  isReproduced,
  MAX_VISUAL_DRIVERS,
  sameSettings,
  TIMED_RUNS,
  toScenario,
  WARM_UP_RUNS,
  type Experiment,
} from '../lib/experiment';
import {
  defaultExperiment,
  experimentFields,
  parseExperiment,
  toForm,
} from '../lib/experimentForm';
import type { Experiments } from '../lib/useExperiments';
import {
  CorrectnessLine,
  DatasetCard,
  describeSettings,
  NearestCard,
  PerformanceCard,
  WorkCard,
} from './ExperimentCards';

interface ExperimentLabProps {
  readonly experiments: Experiments;
  /** True while a benchmark runs: measuring both at once would distort the timings. */
  readonly blocked: boolean;
  readonly onVisualize: (scenario: Scenario) => void;
}

export function ExperimentLab({ experiments, blocked, onVisualize }: ExperimentLabProps) {
  const { history, progress, message, run, cancel, clear } = experiments;
  const latest = history[0];
  const [form, setForm] = useState(latest ? toForm(latest.settings) : defaultExperiment);
  const { settings, errors } = parseExperiment(form);
  const canRun = !blocked && progress === null;

  const runAgain = (experiment: Experiment) => {
    setForm(toForm(experiment.settings));
    void run(experiment.settings);
  };

  return (
    <>
      <p className="mt-3 text-slate-600">
        Generates your own dataset on the Express server and repeats one query with both algorithms.
      </p>

      <form
        className="mt-4 rounded-lg bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (settings && canRun) void run(settings);
        }}
      >
        <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium text-slate-700">
            Distribution
            <select
              value={form.distribution}
              onChange={(event) =>
                setForm({
                  ...form,
                  distribution: event.target.value === 'uniform' ? 'uniform' : 'clustered',
                })
              }
              className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2"
            >
              <option value="uniform">Uniform</option>
              <option value="clustered">Clustered</option>
            </select>
          </label>
          {experimentFields.map(({ name, label }) => (
            <label key={name} className="block text-sm font-medium text-slate-700">
              {label}
              <input
                value={form[name]}
                inputMode="decimal"
                aria-invalid={errors[name] !== undefined}
                onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-2.5 aria-invalid:border-rose-500"
              />
              {errors[name] && (
                <span className="mt-1 block text-xs font-normal text-rose-700">{errors[name]}</span>
              )}
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {progress ? (
            <button type="button" onClick={cancel} className={secondaryButton}>
              Cancel
            </button>
          ) : (
            <button
              type="submit"
              disabled={!settings || !canRun}
              className="h-9 rounded-md bg-slate-800 px-4 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
            >
              Run experiment
            </button>
          )}
          <p role="status" className="text-sm font-medium">
            {progress ?? (blocked && 'Wait for the running benchmark to finish.')}
          </p>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Drivers are placed from (0, 0) to the space size on both axes. The query may be outside.
          The same settings and seed always give the same drivers.
        </p>
      </form>

      {message && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          {message}
          {latest && ' The results below are from the previous experiment.'}
        </p>
      )}

      {latest ? (
        <div className={progress ? 'opacity-50' : undefined} aria-busy={progress !== null}>
          <section className="mt-4 rounded-lg bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {latest.settings.count.toLocaleString('en-US')} {latest.settings.distribution}{' '}
                drivers
              </h2>
              {latest.settings.count <= MAX_VISUAL_DRIVERS && (
                <button
                  type="button"
                  onClick={() => onVisualize(toScenario(latest.settings))}
                  className={secondaryButton}
                >
                  Open in Live Visualization
                </button>
              )}
            </div>
            <p className="mt-1 mb-2 text-sm text-slate-600">{describeSettings(latest)}</p>
            <CorrectnessLine experiment={latest} />
            <Reproduction history={history} />
          </section>
          <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
            <PerformanceCard experiment={latest} />
            <WorkCard experiment={latest} />
            <DatasetCard experiment={latest} />
            <NearestCard experiment={latest} />
          </div>
          <History history={history} canRun={canRun} onRunAgain={runAgain} onClear={clear} />
          <p className="mt-4 text-sm text-slate-600">
            Each algorithm runs {WARM_UP_RUNS} times untimed, then {TIMED_RUNS} times timed, taking
            turns. Times are measured inside the server, without network time. Searches arrive one
            request at a time, so they run slower than in the Benchmark Lab, which repeats them
            without a pause. That slows the faster algorithm most, so speedups here are often
            lower. Use the Benchmark Lab to compare many random queries.
          </p>
        </div>
      ) : (
        !progress &&
        !message && (
          <p className="mt-4 rounded-lg bg-white p-4 text-sm text-slate-600">
            No experiments yet. Press Run experiment to start with the settings above.
          </p>
        )
      )}
    </>
  );
}

const secondaryButton =
  'h-9 rounded-md border border-slate-300 px-4 text-sm font-medium hover:bg-slate-50 disabled:opacity-40';

const timeOf = (experiment: Experiment) => new Date(experiment.measuredAt).toLocaleString();

/** Compares the latest experiment with the previous one that used the same settings. */
function Reproduction({ history }: { readonly history: readonly Experiment[] }) {
  const [latest, ...older] = history;
  const previous = older.find((e) => sameSettings(e.settings, latest!.settings));
  if (!previous) return null;
  return isReproduced(latest!, previous) ? (
    <p className="mt-1 text-sm font-medium text-emerald-700">
      ✓ Reproduced: same drivers, answer and work counts as the run of {timeOf(previous)}
    </p>
  ) : (
    <p className="mt-1 text-sm font-medium text-rose-700">
      ✗ Not reproduced: the run of {timeOf(previous)} had different drivers, answers or work counts
    </p>
  );
}

interface HistoryProps {
  readonly history: readonly Experiment[];
  readonly canRun: boolean;
  readonly onRunAgain: (experiment: Experiment) => void;
  readonly onClear: () => void;
}

function History({ history, canRun, onRunAgain, onClear }: HistoryProps) {
  return (
    <section className="mt-4 rounded-lg bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Past experiments</h2>
        <button
          type="button"
          onClick={onClear}
          disabled={!canRun}
          className="text-sm font-medium text-slate-600 underline disabled:opacity-40"
        >
          Clear
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        The last 20 are saved in this browser. Change one setting at a time to see its effect.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-right text-sm whitespace-nowrap tabular-nums [&_td]:pl-4">
          <thead className="text-slate-600">
            <tr>
              {[
                'Drivers',
                'Available',
                'Space',
                'Cell size',
                'K',
                'Query',
                'Seed',
                'Examined',
                'Grid speedup',
                'Answers',
              ].map((heading, i) => (
                <th key={heading} className={`py-1 font-normal ${i === 0 ? 'text-left' : 'pl-4'}`}>
                  {heading}
                </th>
              ))}
              <th>
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {history.map((e) => (
              <tr key={e.measuredAt} className="border-t border-slate-200">
                <th className="py-1.5 text-left font-medium">
                  {e.settings.count.toLocaleString('en-US')} {e.settings.distribution}
                </th>
                <td>{e.settings.availablePercent}%</td>
                <td>{e.settings.spaceSize}</td>
                <td>{e.settings.cellSize}</td>
                <td>{e.settings.k}</td>
                <td>
                  ({e.settings.query.x}, {e.settings.query.y})
                </td>
                <td>{e.settings.seed}</td>
                <td>{e.result.grid.work.driversExamined.toLocaleString('en-US')}</td>
                <td>
                  {e.result.driverCount === 0
                    ? '–'
                    : `${formatSpeedup(e.result.speedup)} ${verdict(e.result)}`}
                </td>
                <td>{e.result.mismatches === 0 ? '✓ match' : '✗ differ'}</td>
                <td>
                  <button
                    type="button"
                    disabled={!canRun}
                    onClick={() => onRunAgain(e)}
                    className="font-medium underline disabled:opacity-40"
                  >
                    Run again
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
