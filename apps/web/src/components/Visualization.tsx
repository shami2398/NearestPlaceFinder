import { useEffect, useMemo, useState, type Dispatch } from 'react';
import { GridCanvas } from './GridCanvas';
import { Legend } from './Legend';
import { PlaybackControls } from './PlaybackControls';
import { ResultsPanel } from './ResultsPanel';
import { ScenarioPanel } from './ScenarioPanel';
import { explain } from '../lib/explain';
import { replay } from '../lib/replay';
import { runSearch, type Algorithm } from '../lib/runSearch';
import type { ScenarioAction, ScenarioState } from '../lib/scenarioState';
import { usePlayback } from '../lib/usePlayback';
import { viewportFor } from '../lib/viewport';

interface VisualizationProps {
  readonly state: ScenarioState;
  readonly dispatch: Dispatch<ScenarioAction>;
  /** False while another page is shown; playback pauses so nothing is missed. */
  readonly active: boolean;
}

export function Visualization({ state, dispatch, active }: VisualizationProps) {
  const [algorithm, setAlgorithm] = useState<Algorithm>('grid');
  const { scenario, settings } = state;
  const { query, k, cellSize } = settings;
  const { drivers } = scenario;

  const view = useMemo(
    () => viewportFor(drivers, scenario.query, query),
    [drivers, scenario, query],
  );
  const driversById = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);
  const search = useMemo(
    () => runSearch(drivers, cellSize, query, k),
    [drivers, cellSize, query, k],
  );

  const recording = algorithm === 'grid' ? search.grid : search.bruteForce;
  const playback = usePlayback(recording);
  const control = playback.dispatch;
  useEffect(() => {
    if (!active) control({ type: 'pause' });
  }, [active, control]);
  const frame = useMemo(
    () => replay(recording.events, playback.state.step),
    [recording, playback.state.step],
  );

  return (
    <>
      <p className="mt-3 text-slate-600">
        Finds the K nearest available drivers using a grid. Click the grid to move the query point,
        or press Play to watch the search.
      </p>

      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <PlaybackControls
            algorithm={algorithm}
            onAlgorithmChange={setAlgorithm}
            playback={playback.state}
            dispatch={playback.dispatch}
            delayMs={playback.delayMs}
            onDelayChange={playback.setDelayMs}
            explanation={explain(frame.event, query, k, driversById)}
          />
          <GridCanvas
            drivers={drivers}
            cellSize={cellSize}
            query={query}
            frame={frame}
            view={view}
            onQueryChange={(next) => dispatch({ type: 'edit', change: { query: next } })}
          />
          <Legend />
        </div>

        <div className="space-y-4">
          <ScenarioPanel state={state} dispatch={dispatch} />
          <ResultsPanel search={search} frame={frame} k={k} />
        </div>
      </div>
    </>
  );
}
