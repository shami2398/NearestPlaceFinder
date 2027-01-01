import type { BenchmarkSettings } from './benchmarkApi';

/** Raw text, so that unfinished input is never silently replaced. */
export interface BenchmarkForm {
  readonly sizes: string;
  readonly k: string;
  readonly cellSize: string;
  readonly seed: string;
}

export interface BenchmarkPreset {
  readonly id: string;
  readonly title: string;
  readonly purpose: string;
  readonly form: BenchmarkForm;
}

const standard: BenchmarkForm = { sizes: '1000, 5000, 20000', k: '10', cellSize: '25', seed: '2026' };

export const presets: readonly BenchmarkPreset[] = [
  {
    id: 'standard',
    title: 'Standard',
    purpose: 'How both algorithms scale as the dataset grows.',
    form: standard,
  },
  {
    id: 'small',
    title: 'Small datasets',
    purpose: 'Tests whether a grid is worth it when there is little to skip.',
    form: { ...standard, sizes: '10, 50, 100, 250, 500' },
  },
  {
    id: 'tiny-cells',
    title: 'Cells too small',
    purpose: 'Most cells are empty, so the grid may search many of them to find K drivers.',
    form: { ...standard, cellSize: '2' },
  },
  {
    id: 'one-cell',
    title: 'Cells too large',
    purpose: 'One cell covers the whole space, so the grid cannot skip any driver.',
    form: { ...standard, cellSize: '1000' },
  },
  {
    id: 'large-k',
    title: 'Large K',
    purpose: 'Asking for 1,000 drivers forces the grid to search a wide area.',
    form: { ...standard, k: '1000' },
  },
];

export const defaultForm = standard;

const FIELDS = ['sizes', 'k', 'cellSize', 'seed'] as const;

export const matchingPreset = (form: BenchmarkForm): BenchmarkPreset | undefined =>
  presets.find((preset) => FIELDS.every((name) => preset.form[name] === form[name]));

export type FormErrors = Partial<Record<keyof BenchmarkForm, string>>;

const toNumber = (text: string) => (text.trim() === '' ? NaN : Number(text));
const isWhole = (value: number, min: number, max: number) =>
  Number.isSafeInteger(value) && value >= min && value <= max;

/** Uses the API's own limits, so a mistake is explained next to its field before sending. */
export function parseForm(form: BenchmarkForm): {
  readonly settings: BenchmarkSettings | null;
  readonly errors: FormErrors;
} {
  const sizes = form.sizes.split(',').map(toNumber);
  const k = toNumber(form.k);
  const cellSize = toNumber(form.cellSize);
  const seed = toNumber(form.seed);

  const errors: FormErrors = {};
  if (sizes.length > 5 || !sizes.every((size) => isWhole(size, 1, 50_000))) {
    errors.sizes = '1 to 5 whole numbers from 1 to 50000, separated by commas';
  } else if (new Set(sizes).size < sizes.length) {
    errors.sizes = 'Use each size once';
  }
  if (!isWhole(k, 1, 1000)) errors.k = 'Whole number from 1 to 1000';
  if (!(cellSize >= 1 && cellSize <= 1000)) errors.cellSize = 'Number from 1 to 1000';
  if (!isWhole(seed, 0, 2 ** 31 - 1)) errors.seed = 'Whole number from 0 to 2147483647';

  const valid = Object.keys(errors).length === 0;
  return {
    settings: valid ? { sizes: sizes.sort((a, b) => a - b), k, cellSize, seed } : null,
    errors,
  };
}
