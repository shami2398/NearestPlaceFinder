import { useState } from 'react';
import { runBenchmarks, type BenchmarkReply, type BenchmarkSettings } from './benchmarkApi';
import { useRun } from './useRun';

/** Runs benchmarks and keeps the last complete result while a new one runs or fails. */
export function useBenchmarks() {
  const [replies, setReplies] = useState<readonly BenchmarkReply[] | null>(null);
  const { progress, message, start, cancel } = useRun(
    'Cancelled. The server finishes the part it already started, so a new run may have to wait a moment.',
  );
  const run = (settings: BenchmarkSettings) =>
    start(async (signal, onProgress) => {
      const onStart = (distribution: string) => onProgress(`Measuring ${distribution} data…`);
      setReplies(await runBenchmarks(settings, { signal, onStart }));
    });
  return { replies, progress, message, run, cancel };
}

export type Benchmarks = ReturnType<typeof useBenchmarks>;
