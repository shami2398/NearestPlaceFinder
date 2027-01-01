import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

/** Runs one cancellable task at a time and turns its failure into a message. */
export function useRun(cancelledMessage: string) {
  /** What the task is doing now, or null when nothing runs. */
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const start = useCallback(
    async (task: (signal: AbortSignal, onProgress: (text: string) => void) => Promise<void>) => {
      if (current.current) return;
      const controller = new AbortController();
      current.current = controller;
      setMessage(null);
      try {
        await task(controller.signal, setProgress);
      } catch (error) {
        if (controller.signal.aborted) setMessage(cancelledMessage);
        else if (error instanceof ApiError) setMessage(error.message);
        else {
          setMessage('Something went wrong in this page.');
          console.error(error);
        }
      } finally {
        current.current = null;
        setProgress(null);
      }
    },
    [cancelledMessage],
  );
  const cancel = useCallback(() => current.current?.abort(), []);

  return { progress, message, start, cancel };
}
