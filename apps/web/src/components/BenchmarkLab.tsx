import { useState } from 'react';
import { defaultForm, matchingPreset, parseForm, presets, type BenchmarkForm } from '../lib/benchmarkForm';
import type { Benchmarks } from '../lib/useBenchmarks';
import { BenchmarkReport } from './BenchmarkReport';

const fields: readonly { name: keyof BenchmarkForm; label: string; className: string }[] = [
  { name: 'sizes', label: 'Dataset sizes', className: 'col-span-2 sm:w-56' },
  { name: 'k', label: 'K', className: 'sm:w-20' },
  { name: 'cellSize', label: 'Cell size', className: 'sm:w-20' },
  { name: 'seed', label: 'Seed', className: 'sm:w-28' },
];

interface BenchmarkLabProps {
  readonly benchmarks: Benchmarks;
  /** True while an experiment runs: measuring both at once would distort the timings. */
  readonly blocked: boolean;
}

export function BenchmarkLab({ benchmarks, blocked }: BenchmarkLabProps) {
  const [form, setForm] = useState(defaultForm);
  const { replies, progress, message, run, cancel } = benchmarks;
  const { settings, errors } = parseForm(form);
  const preset = matchingPreset(form);

  return (
    <>
      <p className="mt-3 text-slate-600">
        Times both algorithms on the Express server, using the same drivers and queries, for uniform
        and clustered data.
      </p>

      <form
        className="mt-4 rounded-lg bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (settings) void run(settings);
        }}
      >
        <div className="grid grid-cols-2 items-start gap-3 sm:flex sm:flex-wrap">
          <label className="col-span-2 block text-sm font-medium text-slate-700 sm:w-44">
            Setup
            <select
              value={preset?.id ?? ''}
              onChange={(event) => {
                const chosen = presets.find(({ id }) => id === event.target.value);
                if (chosen) setForm(chosen.form);
              }}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2"
            >
              {!preset && (
                <option value="" disabled>
                  Custom
                </option>
              )}
              {presets.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          {fields.map(({ name, label, className }) => (
            <label key={name} className={`block text-sm font-medium text-slate-700 ${className}`}>
              {label}
              <input
                value={form[name]}
                inputMode={name === 'sizes' ? 'text' : 'decimal'}
                aria-invalid={errors[name] !== undefined}
                onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-2.5 aria-invalid:border-rose-500"
              />
              {errors[name] && (
                <span className="mt-1 block text-xs font-normal text-rose-700">{errors[name]}</span>
              )}
            </label>
          ))}
          {progress ? (
            <button
              type="button"
              onClick={cancel}
              className="h-9 rounded-md border border-slate-300 px-4 text-sm font-medium hover:bg-slate-50 mt-6"
            >
              Cancel
            </button>
          ) : (
            <button
              type="submit"
              disabled={!settings || blocked}
              className="h-9 rounded-md bg-slate-800 px-4 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40 mt-6"
            >
              Run benchmark
            </button>
          )}
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {preset?.purpose ?? 'Your own settings.'} Drivers are spread over a 1000 × 1000 space.
        </p>
        <p role="status" className="text-sm font-medium text-slate-900">
          {progress ?? (blocked && 'Wait for the running experiment to finish.')}
        </p>
      </form>

      {message && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          {message}
          {replies && ' The results below are from the previous run.'}
        </p>
      )}

      {replies ? (
        <div className={progress ? 'opacity-50' : undefined} aria-busy={progress !== null}>
          <BenchmarkReport replies={replies} />
        </div>
      ) : (
        !progress &&
        !message && (
          <p className="mt-4 rounded-lg bg-white p-4 text-sm text-slate-600">
            No results yet. Press Run benchmark to measure on this computer.
          </p>
        )
      )}
    </>
  );
}
