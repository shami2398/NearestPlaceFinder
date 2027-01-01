import type { ReactNode } from 'react';

/** Shown while the surrounding `group` element is hovered or focused. */
export function ChartTooltip({ children }: { readonly children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute top-full left-0 z-10 hidden w-max max-w-full rounded-md border border-slate-300 bg-white p-3 text-xs shadow-lg group-hover:block group-focus:block">
      {children}
    </div>
  );
}
