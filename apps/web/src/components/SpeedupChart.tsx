import {
  caseName,
  casesOf,
  formatMs,
  formatSpeedup,
  isSlower,
  speedupScale,
  verdict,
} from '../lib/benchmarkAnalysis';
import type { BenchmarkReply } from '../lib/benchmarkApi';
import { ChartTooltip } from './ChartTooltip';

const percent = (fraction: number) => `${fraction * 100}%`;

/** Bars start at 1×, where both algorithms take the same time. */
export function SpeedupChart({ replies }: { readonly replies: readonly BenchmarkReply[] }) {
  const scale = speedupScale(casesOf(replies).map((c) => c.speedup));
  const even = scale.position(1);

  return (
    <section className="rounded-lg bg-white p-4">
      <h2 className="font-semibold">Grid speedup over brute force</h2>
      <p className="mt-1 text-sm text-slate-600">
        Average brute-force time divided by average grid time. Each gridline is ten times the one
        before.
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-rose-600" />
          Left of 1×: grid slower
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-[#2a78d6]" />
          Right of 1×: grid faster
        </span>
      </div>

      <div className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {replies.map((reply) => (
          <div key={reply.config.distribution} className="min-w-0">
            <h3 className="text-sm font-medium capitalize">{reply.config.distribution}</h3>
            {casesOf([reply]).map((c) => {
              const at = scale.position(c.speedup);
              const slower = isSlower(c);
              return (
                <div
                  key={c.driverCount}
                  tabIndex={0}
                  role="group"
                  aria-label={`${caseName(c)}: ${formatSpeedup(c.speedup)}, grid ${verdict(c)}`}
                  className="group relative flex items-center rounded hover:bg-slate-50 focus:bg-slate-50"
                >
                  <span className="w-14 shrink-0 pr-2 text-right text-xs text-slate-600 tabular-nums">
                    {c.driverCount.toLocaleString('en-US')}
                  </span>
                  <div className="relative h-8 min-w-0 flex-1">
                    {scale.ticks.map((tick) => (
                      <span
                        key={tick}
                        className={`absolute inset-y-0 w-px ${tick === 1 ? 'bg-slate-500' : 'bg-slate-200'}`}
                        style={{ left: percent(scale.position(tick)) }}
                      />
                    ))}
                    <span
                      data-speedup={c.speedup}
                      className={`absolute top-2 h-4 min-w-0.5 ${slower ? 'rounded-l bg-rose-600' : 'rounded-r bg-[#2a78d6]'}`}
                      style={{
                        left: percent(Math.min(at, even)),
                        width: percent(Math.abs(at - even)),
                      }}
                    />
                  </div>
                  <span className="w-28 shrink-0 pl-3 text-xs tabular-nums">
                    <strong>{formatSpeedup(c.speedup)}</strong> {verdict(c)}
                  </span>
                  <ChartTooltip>
                    <p className="font-medium">{caseName(c)}</p>
                    <p className="mt-1">
                      Grid average <strong>{formatMs(c.grid.averageMs)}</strong>
                    </p>
                    <p>
                      Brute force average <strong>{formatMs(c.bruteForce.averageMs)}</strong>
                    </p>
                    <p>
                      Grid index build, not included <strong>{formatMs(c.indexBuildMs)}</strong>
                    </p>
                  </ChartTooltip>
                </div>
              );
            })}
            <div className="mr-28 ml-14 h-4">
              <div className="relative">
                {scale.ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute -translate-x-1/2 text-xs text-slate-600 tabular-nums"
                    style={{ left: percent(scale.position(tick)) }}
                  >
                    {formatSpeedup(tick)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
