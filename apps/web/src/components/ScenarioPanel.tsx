import { MAX_COORDINATE, scenarios } from '@npf/core';
import type { Dispatch } from 'react';
import { isModified, type ScenarioAction, type ScenarioState } from '../lib/scenarioState';
import { NumberField } from './NumberField';

const isCoordinate = (value: number) => Math.abs(value) <= MAX_COORDINATE;
const isK = (value: number) => Number.isSafeInteger(value) && value >= 1;
const isCellSize = (value: number) => Number.isFinite(value) && value >= 0.5;

interface ScenarioPanelProps {
  readonly state: ScenarioState;
  readonly dispatch: Dispatch<ScenarioAction>;
}

export function ScenarioPanel({ state, dispatch }: ScenarioPanelProps) {
  const { scenario, settings, revision } = state;
  const { query, k, cellSize } = settings;
  const modified = isModified(state);
  const edit = (change: Partial<typeof settings>) => dispatch({ type: 'edit', change });

  return (
    <section className="space-y-3 rounded-lg bg-white p-4">
      <label className="block text-sm font-medium text-slate-700">
        Scenario
        {/* While modified, no preset is selected, so choosing the same one again reloads it. */}
        <select
          value={modified ? '' : scenario.id}
          onChange={(event) => dispatch({ type: 'load', scenarioId: event.target.value })}
          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
        >
          {modified && (
            <option value="" disabled>
              {scenario.title} (modified)
            </option>
          )}
          {!modified && !scenarios.includes(scenario) && (
            <option value={scenario.id}>{scenario.title}</option>
          )}
          {scenarios.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>

      {modified ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          You changed this scenario, so the results below are not those of {scenario.title}. Its
          original values are query ({scenario.query.x}, {scenario.query.y}), K = {scenario.k}, cell
          size {scenario.cellSize}.
        </p>
      ) : (
        <p className="text-sm text-slate-600">{scenario.lesson}</p>
      )}

      <div key={revision} className="grid grid-cols-2 gap-3">
        <NumberField
          label="Query x"
          value={query.x}
          isValid={isCoordinate}
          hint="Enter a number"
          onChange={(x) => edit({ query: { ...query, x } })}
        />
        <NumberField
          label="Query y"
          value={query.y}
          isValid={isCoordinate}
          hint="Enter a number"
          onChange={(y) => edit({ query: { ...query, y } })}
        />
        <NumberField
          label="K"
          value={k}
          isValid={isK}
          hint="Whole number, 1 or more"
          onChange={(next) => edit({ k: next })}
        />
        <NumberField
          label="Cell size"
          value={cellSize}
          isValid={isCellSize}
          hint="0.5 or more"
          onChange={(next) => edit({ cellSize: next })}
        />
      </div>
      <button
        type="button"
        onClick={() => dispatch({ type: 'reset' })}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
      >
        Reset scenario
      </button>
    </section>
  );
}
