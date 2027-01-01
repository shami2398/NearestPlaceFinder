import { hasNumbers, isRecord } from './api';
import { isSummary } from './benchmarkApi';
import type { Experiment } from './experiment';
import { parseExperiment, toForm } from './experimentForm';

const KEY = 'nearest-place-finder.experiments.v1';
const MAX_SAVED = 20;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Newest first. Storage can be blocked, full or edited by hand, so nothing in it is trusted. */
export function loadHistory(storage: () => Store): readonly Experiment[] {
  try {
    const saved: unknown = JSON.parse(storage().getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isExperiment).slice(0, MAX_SAVED) : [];
  } catch {
    return [];
  }
}

/** Without storage, the history still works until the page is closed. */
export function saveHistory(storage: () => Store, history: readonly Experiment[]): void {
  try {
    storage().setItem(KEY, JSON.stringify(history));
  } catch {
    // Saving is a convenience; the results on screen do not depend on it.
  }
}

export const addToHistory = (history: readonly Experiment[], experiment: Experiment) =>
  [experiment, ...history].slice(0, MAX_SAVED);

function isExperiment(value: unknown): value is Experiment {
  if (!isRecord(value)) return false;
  const { settings, measuredAt, dataset, result, nearest } = value;
  return (
    isRecord(settings) &&
    isRecord(settings.query) &&
    (settings.distribution === 'uniform' || settings.distribution === 'clustered') &&
    parseExperiment(toForm(settings as unknown as Experiment['settings'])).settings !== null &&
    typeof measuredAt === 'string' &&
    !Number.isNaN(Date.parse(measuredAt)) &&
    hasNumbers(value, ['foundCount']) &&
    hasNumbers(dataset, [
      'unavailableCount',
      'occupiedCells',
      'totalCells',
      'largestCell',
      'queryCellCount',
    ]) &&
    hasNumbers(result, [
      'driverCount',
      'availableCount',
      'samplesPerAlgorithm',
      'indexBuildMs',
      'speedup',
      'mismatches',
    ]) &&
    result.distribution === settings.distribution &&
    isSummary(result.grid) &&
    isSummary(result.bruteForce) &&
    Array.isArray(nearest) &&
    nearest.every((n: unknown) => hasNumbers(n, ['distance']) && typeof n.id === 'string') &&
    typeof value.datasetHash === 'string' &&
    typeof value.answerHash === 'string'
  );
}
