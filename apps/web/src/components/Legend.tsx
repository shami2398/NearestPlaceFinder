import type { ReactNode } from 'react';
import { DriverMark } from './DriverMark';

const square = (className: string) => (
  <rect x={-7} y={-7} width={14} height={14} className={className} />
);

const entries: readonly (readonly [string, ReactNode])[] = [
  ['Query point', <path d="M0-7 7 0 0 7-7 0Z" className="fill-violet-700" />],
  ['Not reached', <DriverMark state="unreached" />],
  ['Being checked', <circle r={7} className="fill-none stroke-slate-900 stroke-2" />],
  ['Examined, not in K', <DriverMark state="examined" />],
  ['Current candidate', <DriverMark state="candidate" />],
  ['Final nearest K', <DriverMark state="nearest" />],
  ['Unavailable', <DriverMark state="unavailable" />],
  ['Unavailable, skipped', <DriverMark state="skipped" />],
  ['Query cell', square('fill-none stroke-violet-700 stroke-2')],
  ['Current ring', square('fill-none stroke-violet-500 stroke-2 [stroke-dasharray:4_2]')],
  ['Cell to check', square('fill-yellow-100 stroke-yellow-500')],
  ['Explored cell', square('fill-sky-200 stroke-sky-500')],
  ['Pruned cell', square('fill-rose-100 stroke-rose-400')],
  [
    'Nearest cell never visited',
    square('fill-white stroke-slate-500 [stroke-dasharray:3_2]'),
  ],
  [
    'Kth distance',
    <circle r={7} className="fill-none stroke-emerald-600 [stroke-dasharray:3_2]" />,
  ],
];

export function Legend() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
      {entries.map(([label, mark]) => (
        <li key={label} className="flex items-center gap-1.5">
          <svg viewBox="-9 -9 18 18" className="size-4.5" aria-hidden="true">
            {mark}
          </svg>
          {label}
        </li>
      ))}
    </ul>
  );
}
