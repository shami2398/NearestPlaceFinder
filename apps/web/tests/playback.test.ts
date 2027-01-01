import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlaybackControls } from '../src/components/PlaybackControls';
import {
  finishedPlayback,
  playbackReducer,
  type PlaybackAction,
  type PlaybackState,
} from '../src/lib/playback';

const at = (step: number, isPlaying = false): PlaybackState => ({ step, total: 5, isPlaying });
const run = (state: PlaybackState, ...types: ('play' | 'pause' | 'next' | 'previous' | 'reset' | 'tick')[]) =>
  types.reduce((s, type) => playbackReducer(s, { type } as PlaybackAction), state);

describe('playback', () => {
  it('opens on the finished search, and Play restarts it from step 1', () => {
    expect(finishedPlayback(5)).toEqual(at(5));
    expect(run(at(5), 'play')).toEqual(at(1, true));
  });

  it('plays to the end, then stops by itself', () => {
    expect(run(at(1), 'play', 'tick', 'tick')).toEqual(at(3, true));
    expect(run(at(1), 'play', 'tick', 'tick', 'tick', 'tick')).toEqual(at(5));
    expect(run(at(5), 'tick')).toEqual(at(5));
  });

  it('pauses, ignores a late timer, and resumes from the same step', () => {
    expect(run(at(2, true), 'pause', 'tick')).toEqual(at(2));
    expect(run(at(2, true), 'pause', 'play')).toEqual(at(2, true));
  });

  it('steps both ways within the limits, pausing playback', () => {
    expect(run(at(2, true), 'next')).toEqual(at(3));
    expect(run(at(2, true), 'previous')).toEqual(at(1));
    expect(run(at(1), 'previous')).toEqual(at(1));
    expect(run(at(5), 'next')).toEqual(at(5));
  });

  it('resets, seeks and loads a new search', () => {
    expect(run(at(4, true), 'reset')).toEqual(at(1));
    expect(playbackReducer(at(1), { type: 'seek', step: 4 })).toEqual(at(4));
    expect(playbackReducer(at(1), { type: 'seek', step: 99 })).toEqual(at(5));
    expect(playbackReducer(at(2, true), { type: 'load', total: 3 })).toEqual({
      step: 3,
      total: 3,
      isPlaying: false,
    });
  });
});

describe('controls', () => {
  const buttons = (playback: PlaybackState) => {
    const html = renderToStaticMarkup(
      createElement(PlaybackControls, {
        algorithm: 'grid',
        onAlgorithmChange: () => {},
        playback,
        dispatch: () => {},
        delayMs: 800,
        onDelayChange: () => {},
        explanation: { title: 'Title', text: 'Text' },
      }),
    );
    return [...html.matchAll(/<button type="button"( disabled="")?[^>]*>(\w+)/g)].map(
      ([, disabled, name]) => (disabled ? `(${name})` : name),
    );
  };

  it('disable what cannot be done, and swap Play for Pause', () => {
    expect(buttons(at(1))).toEqual(['(Reset)', '(Previous)', 'Play', 'Next']);
    expect(buttons(at(3, true))).toEqual(['Reset', 'Previous', 'Pause', 'Next']);
    expect(buttons(at(5))).toEqual(['Reset', 'Previous', 'Play', '(Next)']);
  });
});
