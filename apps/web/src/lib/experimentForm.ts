import type { Distribution } from '@npf/core';
import type { ExperimentSettings } from './experiment';

/** Raw text, so that unfinished input is never silently replaced. */
export interface ExperimentForm {
  readonly distribution: Distribution;
  readonly count: string;
  readonly availablePercent: string;
  readonly seed: string;
  readonly spaceSize: string;
  readonly cellSize: string;
  readonly k: string;
  readonly queryX: string;
  readonly queryY: string;
}

export type NumberFieldName = Exclude<keyof ExperimentForm, 'distribution'>;

interface Rule {
  readonly name: NumberFieldName;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly whole?: boolean;
}

export const experimentFields: readonly Rule[] = [
  { name: 'count', label: 'Drivers', min: 0, max: 50_000, whole: true },
  { name: 'availablePercent', label: 'Available (%)', min: 0, max: 100 },
  { name: 'seed', label: 'Seed', min: 0, max: 2 ** 31 - 1, whole: true },
  { name: 'spaceSize', label: 'Space size', min: 10, max: 100_000 },
  { name: 'cellSize', label: 'Cell size', min: 0.5, max: 100_000 },
  { name: 'k', label: 'K', min: 1, max: 1000, whole: true },
  { name: 'queryX', label: 'Query x', min: -1_000_000, max: 1_000_000 },
  { name: 'queryY', label: 'Query y', min: -1_000_000, max: 1_000_000 },
];

export const defaultExperiment: ExperimentForm = {
  distribution: 'clustered',
  count: '5000',
  availablePercent: '80',
  seed: '1',
  spaceSize: '1000',
  cellSize: '25',
  k: '10',
  queryX: '500',
  queryY: '500',
};

export type ExperimentErrors = Partial<Record<NumberFieldName, string>>;

export function parseExperiment(form: ExperimentForm): {
  readonly settings: ExperimentSettings | null;
  readonly errors: ExperimentErrors;
} {
  const errors: ExperimentErrors = {};
  const values = {} as Record<NumberFieldName, number>;
  for (const { name, min, max, whole } of experimentFields) {
    const text = form[name].trim();
    const value = text === '' ? NaN : Number(text);
    values[name] = value + 0; // Turns -0 into 0.
    if (!(value >= min && value <= max) || (whole && !Number.isInteger(value))) {
      errors[name] = `${whole ? 'Whole number' : 'Number'} from ${min} to ${max}`;
    }
  }
  if (Object.keys(errors).length > 0) return { settings: null, errors };
  const { queryX, queryY, ...rest } = values;
  return {
    settings: { ...rest, distribution: form.distribution, query: { x: queryX, y: queryY } },
    errors,
  };
}

export const toForm = ({ query, ...settings }: ExperimentSettings): ExperimentForm => ({
  distribution: settings.distribution,
  count: String(settings.count),
  availablePercent: String(settings.availablePercent),
  seed: String(settings.seed),
  spaceSize: String(settings.spaceSize),
  cellSize: String(settings.cellSize),
  k: String(settings.k),
  queryX: String(query.x),
  queryY: String(query.y),
});
