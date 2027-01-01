import { useEffect, useReducer, useState } from 'react';
import { finishedPlayback, playbackReducer, SPEEDS } from './playback';
import type { Recording } from './runSearch';

/** Playback position for a recording. A new recording replaces it straight away. */
export function usePlayback(recording: Recording) {
  const total = recording.events.length;
  const [state, dispatch] = useReducer(playbackReducer, total, finishedPlayback);
  const [delayMs, setDelayMs] = useState<number>(SPEEDS[1].delayMs);

  // Updating during render means no frame ever pairs a new search with an old step.
  const [loaded, setLoaded] = useState(recording);
  if (loaded !== recording) {
    setLoaded(recording);
    dispatch({ type: 'load', total });
  }

  const { isPlaying, step } = state;
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => dispatch({ type: 'tick' }), delayMs);
    return () => clearTimeout(timer);
  }, [isPlaying, step, delayMs, recording]);

  return { state: loaded === recording ? state : finishedPlayback(total), dispatch, delayMs, setDelayMs };
}
