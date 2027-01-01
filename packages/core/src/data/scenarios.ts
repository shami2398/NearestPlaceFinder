import type { Driver, DriverStatus, Point } from '../types';
import { generateDrivers } from './generateDrivers';

export interface Scenario {
  readonly id: string;
  readonly title: string;
  /** What the scenario demonstrates. */
  readonly lesson: string;
  readonly cellSize: number;
  readonly query: Point;
  readonly k: number;
  readonly drivers: readonly Driver[];
  /** Hand-checked answer, omitted for generated data. */
  readonly expectedIds?: readonly string[];
}

const driver = (
  id: string,
  x: number,
  y: number,
  status: DriverStatus = 'available',
): Driver => ({ id, x, y, status });

const sampleDrivers = [
  driver('A', 2, 2),
  driver('B', 5, 8),
  driver('C', 15, 3),
  driver('D', 22, 22),
  driver('E', 3, 15),
];

const generatedSpace = { minX: 0, maxX: 100, minY: 0, maxY: 100 };

export const scenarios: readonly Scenario[] = [
  {
    id: 'example-1',
    title: 'Example 1',
    lesson:
      'A and B are both in the query cell, giving a Kth distance of 4.12. The nearest other occupied cells (holding C and E) are at least 6 away, so the search stops without expanding.',
    cellSize: 10,
    query: { x: 4, y: 4 },
    k: 2,
    drivers: sampleDrivers,
    expectedIds: ['A', 'B'],
  },
  {
    id: 'example-2',
    title: 'Example 2',
    lesson:
      'The query cell holds only C, so ring 1 is needed. It yields B at 14.32. E\'s cell could be as close as 11.31, so it is checked too. D\'s cell is at least 18.11 away and is never visited.',
    cellSize: 10,
    query: { x: 18, y: 2 },
    k: 2,
    drivers: sampleDrivers,
    expectedIds: ['C', 'B'],
  },
  {
    id: 'exercise',
    title: 'Exercise',
    lesson:
      'The query cell already holds K = 2 drivers (X and W), but Y in the next cell is closer than W. Stopping at K candidates would be wrong.',
    cellSize: 5,
    query: { x: 4, y: 4 },
    k: 2,
    drivers: [
      driver('W', 1, 1),
      driver('X', 3, 4),
      driver('Y', 7, 2),
      driver('Z', 9, 9),
      driver('Q', 12, 1),
    ],
    expectedIds: ['X', 'Y'],
  },
  {
    id: 'empty',
    title: 'Empty dataset',
    lesson: 'With no drivers there is nothing to search, and the result is empty.',
    cellSize: 10,
    query: { x: 5, y: 5 },
    k: 3,
    drivers: [],
    expectedIds: [],
  },
  {
    id: 'fewer-than-k',
    title: 'Small dataset, K too large',
    lesson: 'Only two drivers exist, so K = 5 returns both and the search still terminates.',
    cellSize: 10,
    query: { x: 5, y: 5 },
    k: 5,
    drivers: [driver('A', 8, 5), driver('B', 45, 45)],
    expectedIds: ['A', 'B'],
  },
  {
    id: 'unavailable',
    title: 'Unavailable drivers',
    lesson: 'Busy drivers next to the query are skipped, so a farther available driver wins.',
    cellSize: 10,
    query: { x: 5, y: 5 },
    k: 1,
    drivers: [
      driver('Busy1', 5, 6, 'unavailable'),
      driver('Busy2', 4, 4, 'unavailable'),
      driver('Free', 17, 5),
    ],
    expectedIds: ['Free'],
  },
  {
    id: 'tie-across-cells',
    title: 'Tie across a cell edge',
    lesson:
      'A and Z are both exactly 5 away. A\'s cell has a lower bound equal to the Kth distance, so it must be explored: A wins the tie on id.',
    cellSize: 10,
    query: { x: 5, y: 5 },
    k: 1,
    drivers: [driver('Z', 0, 5), driver('A', 10, 5)],
    expectedIds: ['A'],
  },
  {
    id: 'negative',
    title: 'Negative coordinates and boundaries',
    lesson:
      'Flooring puts -0.5 in cell -1, not cell 0. A driver exactly on a boundary belongs to the cell that starts there.',
    cellSize: 10,
    query: { x: 0, y: 0 },
    k: 3,
    drivers: [
      driver('A', -0.5, -0.5),
      driver('B', -10, 0),
      driver('C', 10, 0),
      driver('D', -20, -20),
      driver('E', 0, 3),
    ],
    expectedIds: ['A', 'E', 'B'],
  },
  {
    id: 'uniform',
    title: 'Uniform (150 drivers)',
    lesson: 'Evenly spread drivers: only a few cells near the query need to be explored.',
    cellSize: 10,
    query: { x: 48, y: 53 },
    k: 5,
    drivers: generateDrivers({
      seed: 42,
      count: 150,
      bounds: generatedSpace,
      distribution: 'uniform',
      availableRatio: 0.8,
    }),
  },
  {
    id: 'clustered',
    title: 'Clustered (150 drivers)',
    lesson: 'Drivers bunch into a few crowded cells, so the work depends heavily on the query.',
    cellSize: 10,
    query: { x: 48, y: 53 },
    k: 5,
    drivers: generateDrivers({
      seed: 42,
      count: 150,
      bounds: generatedSpace,
      distribution: 'clustered',
      availableRatio: 0.8,
    }),
  },
];
