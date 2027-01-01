import { useState } from 'react';
import { runExperiment, type Experiment, type ExperimentSettings } from './experiment';
import { addToHistory, loadHistory, saveHistory } from './experimentHistory';
import { useRun } from './useRun';

const browserStorage = () => window.localStorage;

/** Runs experiments and remembers them, newest first, also after a reload. */
export function useExperiments() {
  const [history, setHistory] = useState(() => loadHistory(browserStorage));
  const { progress, message, start, cancel } = useRun('Cancelled.');

  const update = (next: readonly Experiment[]) => {
    setHistory(next);
    saveHistory(browserStorage, next);
  };
  const run = (settings: ExperimentSettings) =>
    start(async (signal, onProgress) => {
      onProgress('Generating the dataset…');
      const experiment = await runExperiment(settings, {
        signal,
        onProgress: (percent) => onProgress(`Measuring… ${percent}%`),
      });
      update(addToHistory(history, experiment));
    });

  return { history, progress, message, run, cancel, clear: () => update([]) };
}

export type Experiments = ReturnType<typeof useExperiments>;
