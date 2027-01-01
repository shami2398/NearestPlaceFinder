export interface PlaybackState {
  /** The step shown, from 1 to total. */
  readonly step: number;
  readonly total: number;
  readonly isPlaying: boolean;
}

export type PlaybackAction =
  /** Shows a new recording, already finished. */
  | { readonly type: 'load'; readonly total: number }
  | { readonly type: 'play' }
  | { readonly type: 'pause' }
  | { readonly type: 'next' }
  | { readonly type: 'previous' }
  | { readonly type: 'reset' }
  | { readonly type: 'seek'; readonly step: number }
  /** The playback timer fired. */
  | { readonly type: 'tick' };

export const finishedPlayback = (total: number): PlaybackState => ({
  step: total,
  total,
  isPlaying: false,
});

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  const { step, total, isPlaying } = state;
  const pauseAt = (target: number): PlaybackState => ({
    step: Math.min(total, Math.max(1, target)),
    total,
    isPlaying: false,
  });

  switch (action.type) {
    case 'load':
      return finishedPlayback(action.total);
    case 'play':
      // Playing a finished search starts it again.
      return { step: step === total ? 1 : step, total, isPlaying: true };
    case 'pause':
      return pauseAt(step);
    case 'next':
      return pauseAt(step + 1);
    case 'previous':
      return pauseAt(step - 1);
    case 'reset':
      return pauseAt(1);
    case 'seek':
      return pauseAt(action.step);
    case 'tick':
      if (!isPlaying) return state;
      return step + 1 >= total ? pauseAt(total) : { ...state, step: step + 1 };
  }
}

export const SPEEDS = [
  { label: 'Slow', delayMs: 1600 },
  { label: 'Normal', delayMs: 800 },
  { label: 'Fast', delayMs: 250 },
  { label: 'Very fast', delayMs: 60 },
] as const;
