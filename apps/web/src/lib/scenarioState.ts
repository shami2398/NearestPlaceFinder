import { scenarios, type Point, type Scenario } from '@npf/core';

export interface SearchSettings {
  readonly query: Point;
  readonly k: number;
  readonly cellSize: number;
}

export interface ScenarioState {
  readonly scenario: Scenario;
  readonly settings: SearchSettings;
  /** Increases on every load or reset, so input fields can discard unsaved text. */
  readonly revision: number;
}

export type ScenarioAction =
  | { readonly type: 'load'; readonly scenarioId: string }
  /** Opens drivers that are not a preset, such as a generated dataset. */
  | { readonly type: 'open'; readonly scenario: Scenario }
  | { readonly type: 'reset' }
  | { readonly type: 'edit'; readonly change: Partial<SearchSettings> };

function presetById(id: string): Scenario {
  const scenario = scenarios.find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario "${id}"`);
  return scenario;
}

function loadScenario(scenario: Scenario, revision: number): ScenarioState {
  const { query, k, cellSize } = scenario;
  return { scenario, settings: { query, k, cellSize }, revision };
}

export const initialScenarioState = loadScenario(presetById('example-1'), 0);

export function scenarioReducer(state: ScenarioState, action: ScenarioAction): ScenarioState {
  switch (action.type) {
    case 'load':
      return loadScenario(presetById(action.scenarioId), state.revision + 1);
    case 'open':
      return loadScenario(action.scenario, state.revision + 1);
    case 'reset':
      return loadScenario(state.scenario, state.revision + 1);
    case 'edit':
      return { ...state, settings: { ...state.settings, ...action.change } };
  }
}

/** True when the settings differ from the preset, so its description no longer applies. */
export function isModified({ scenario, settings }: ScenarioState): boolean {
  return (
    settings.query.x !== scenario.query.x ||
    settings.query.y !== scenario.query.y ||
    settings.k !== scenario.k ||
    settings.cellSize !== scenario.cellSize
  );
}
