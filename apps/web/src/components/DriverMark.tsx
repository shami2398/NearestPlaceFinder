import type { DriverState } from '../lib/driverState';

/** States differ by shape, fill or size as well as colour. */
export function DriverMark({ state }: { readonly state: DriverState }) {
  switch (state) {
    case 'unavailable':
      return <path d="M-4-4 4 4M4-4-4 4" className="stroke-slate-400 stroke-2" />;
    case 'skipped':
      return <path d="M-5-5 5 5M5-5-5 5" className="stroke-rose-700 stroke-3" />;
    case 'nearest':
      return <circle r={8} className="fill-emerald-600 stroke-white stroke-2" />;
    case 'candidate':
      return <circle r={7} className="fill-white stroke-emerald-600 stroke-3" />;
    case 'examined':
      return <circle r={6} className="fill-amber-500 stroke-white" />;
    case 'unreached':
      return <circle r={5} className="fill-slate-500 stroke-white" />;
  }
}
