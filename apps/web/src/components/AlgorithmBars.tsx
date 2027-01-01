export const algorithms = [
  { key: 'grid', title: 'Grid', color: 'bg-[#2a78d6]' },
  { key: 'bruteForce', title: 'Brute force', color: 'bg-[#eb6834]' },
] as const;

export function AlgorithmLegend() {
  return (
    <div className="mt-2 flex gap-4 text-sm">
      {algorithms.map(({ key, title, color }) => (
        <span key={key} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${color}`} />
          {title}
        </span>
      ))}
    </div>
  );
}

interface AlgorithmBarsProps {
  readonly grid: number;
  readonly bruteForce: number;
  /** Largest value in the chart, which fills the full width. */
  readonly max: number;
  readonly format: (value: number) => string;
}

/** One bar per algorithm, each with its value at the end. */
export function AlgorithmBars({ max, format, ...values }: AlgorithmBarsProps) {
  return (
    <div className="min-w-0 flex-1 space-y-0.5 border-l border-slate-300">
      {algorithms.map(({ key, color }) => (
        <div key={key} className="flex items-center gap-1.5">
          <div
            data-bar={key}
            className={`h-3.5 min-w-0.5 rounded-r ${color}`}
            style={{ width: `calc((100% - 5rem) * ${max === 0 ? 0 : values[key] / max})` }}
          />
          <span className="text-xs whitespace-nowrap tabular-nums">{format(values[key])}</span>
        </div>
      ))}
    </div>
  );
}
