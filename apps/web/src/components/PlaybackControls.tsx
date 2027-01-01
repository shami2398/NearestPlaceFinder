import type { Dispatch, ReactNode } from 'react';
import type { Explanation } from '../lib/explain';
import { SPEEDS, type PlaybackAction, type PlaybackState } from '../lib/playback';
import type { Algorithm } from '../lib/runSearch';

interface PlaybackControlsProps {
  readonly algorithm: Algorithm;
  readonly onAlgorithmChange: (algorithm: Algorithm) => void;
  readonly playback: PlaybackState;
  readonly dispatch: Dispatch<PlaybackAction>;
  readonly delayMs: number;
  readonly onDelayChange: (delayMs: number) => void;
  readonly explanation: Explanation;
}

const algorithms: readonly { value: Algorithm; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'brute-force', label: 'Brute force' },
];

export function PlaybackControls(props: PlaybackControlsProps) {
  const { algorithm, onAlgorithmChange, playback, dispatch, delayMs, onDelayChange } = props;
  const { title, text } = props.explanation;
  const { step, total, isPlaying } = playback;
  const atStart = step === 1;
  const atEnd = step === total;

  return (
    <section aria-label="Playback" className="mb-3 rounded-lg bg-white p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <fieldset className="flex rounded-md border border-slate-300 p-0.5">
          <legend className="sr-only">Algorithm to replay</legend>
          {algorithms.map(({ value, label }) => (
            <label
              key={value}
              className="cursor-pointer rounded px-3 py-1 text-sm font-medium has-checked:bg-slate-800 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
            >
              <input
                type="radio"
                name="algorithm"
                value={value}
                checked={algorithm === value}
                onChange={() => onAlgorithmChange(value)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <ControlButton disabled={atStart} onClick={() => dispatch({ type: 'reset' })}>
            Reset
          </ControlButton>
          <ControlButton disabled={atStart} onClick={() => dispatch({ type: 'previous' })}>
            Previous
          </ControlButton>
          <ControlButton isPrimary onClick={() => dispatch({ type: isPlaying ? 'pause' : 'play' })}>
            {isPlaying ? 'Pause' : 'Play'}
          </ControlButton>
          <ControlButton disabled={atEnd} onClick={() => dispatch({ type: 'next' })}>
            Next
          </ControlButton>
        </div>

        <label className="ml-auto flex items-center gap-2 text-sm text-slate-700">
          Speed
          <select
            value={delayMs}
            onChange={(event) => onDelayChange(Number(event.target.value))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1"
          >
            {SPEEDS.map((speed) => (
              <option key={speed.label} value={speed.delayMs}>
                {speed.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={1}
          max={total}
          value={step}
          aria-label="Step"
          aria-valuetext={`Step ${step} of ${total}: ${title}`}
          onChange={(event) => dispatch({ type: 'seek', step: Number(event.target.value) })}
          className="min-w-0 flex-1 accent-slate-800"
        />
        <span className="text-sm text-slate-600 tabular-nums">
          Step {step} of {total}
        </span>
      </div>

      {/* Fixed height, so the grid does not jump between steps. Silent while playing. */}
      <div
        data-testid="explanation"
        aria-live={isPlaying ? 'off' : 'polite'}
        className="mt-2 min-h-28 text-sm sm:min-h-16"
      >
        <strong className="text-base">{title}</strong>
        <p className="text-slate-700">{text}</p>
      </div>
    </section>
  );
}

interface ControlButtonProps {
  readonly isPrimary?: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

function ControlButton({ isPrimary = false, disabled, onClick, children }: ControlButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md border px-3 py-1 text-sm font-medium disabled:opacity-40 ${
        isPrimary
          ? 'min-w-16 border-slate-800 bg-slate-800 text-white hover:bg-slate-700'
          : 'border-slate-300 enabled:hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}
