import { cellBounds, cellKey, cellOf, type Driver, type Point } from '@npf/core';
import type { MouseEvent } from 'react';
import { driverStates } from '../lib/driverState';
import type { CellState, Frame } from '../lib/replay';
import { gridLines, toScreen, toWorld, VIEW_SIZE, type Viewport } from '../lib/viewport';
import { DriverMark } from './DriverMark';

interface GridCanvasProps {
  readonly drivers: readonly Driver[];
  readonly cellSize: number;
  readonly query: Point;
  readonly frame: Frame;
  readonly view: Viewport;
  readonly onQueryChange: (query: Point) => void;
}

const cellStyles: Record<CellState, string> = {
  waiting: 'fill-yellow-100 stroke-yellow-500',
  explored: 'fill-sky-200 stroke-sky-500',
  pruned: 'fill-rose-100 stroke-rose-400',
  unvisited: 'fill-white stroke-slate-600 stroke-2 [stroke-dasharray:6_5]',
};

/** Labels are only readable when there are few drivers. */
const MAX_LABELLED_DRIVERS = 30;

export function GridCanvas(props: GridCanvasProps) {
  const { drivers, cellSize, query, frame, view, onQueryChange } = props;
  const { queryCell, ring, kthDistance, isFinished } = frame;
  const hasLabels = drivers.length <= MAX_LABELLED_DRIVERS;
  const at = toScreen(view, query);
  const positions = new Map(drivers.map((d) => [d.id, toScreen(view, d)]));
  const states = driverStates(drivers, frame);
  const activeAt = frame.activeDriverId === null ? null : positions.get(frame.activeDriverId)!;
  const isMeasuring = frame.event.type === 'DISTANCE_CALCULATED';

  /** Square of cells around the query cell, reaching out the given number of rings. */
  const block = (rings: number) => {
    const { minX, maxY } = cellBounds(
      { cx: queryCell!.cx - rings, cy: queryCell!.cy + rings },
      cellSize,
    );
    const size = (2 * rings + 1) * cellSize * view.scale;
    return { ...toScreen(view, { x: minX, y: maxY }), width: size, height: size };
  };

  const placeQuery = (event: MouseEvent<SVGSVGElement>) => {
    const svg = event.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const screen = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const world = toWorld(view, screen);
    onQueryChange({ x: Number(world.x.toFixed(2)), y: Number(world.y.toFixed(2)) });
  };

  return (
    <svg
      viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
      // Limited by window height, so the controls and the whole grid are visible together.
      className="mx-auto block w-full max-w-[max(18rem,calc(100vh-22rem))] cursor-crosshair rounded-lg bg-white"
      role="img"
      aria-label="Coordinate grid. Click to move the query point."
      onClick={placeQuery}
    >
      {gridLines(view.minX, view.maxX, cellSize).map((x) => {
        const sx = toScreen(view, { x, y: 0 }).x;
        return <GridLine key={x} x1={sx} x2={sx} y1={0} y2={VIEW_SIZE} isAxis={x === 0} />;
      })}
      {gridLines(view.minY, view.maxY, cellSize).map((y) => {
        const sy = toScreen(view, { x: 0, y }).y;
        return <GridLine key={y} x1={0} x2={VIEW_SIZE} y1={sy} y2={sy} isAxis={y === 0} />;
      })}

      {[...frame.cells.values()].map(({ key, cell, lowerBound, state }) => {
        const b = cellBounds(cell, cellSize);
        const corner = toScreen(view, { x: b.minX, y: b.maxY });
        const size = cellSize * view.scale;
        const isActive = key === frame.activeCellKey;
        return (
          <g key={key} data-cell={key} data-state={state}>
            <title>
              {`Cell (${cell.cx}, ${cell.cy}), ${state}, minimum distance ${lowerBound.toFixed(2)}`}
            </title>
            <rect
              {...corner}
              width={size}
              height={size}
              className={cellStyles[state]}
              strokeWidth={isActive ? 4 : undefined}
            />
            {size >= 60 && hasLabels && (
              <text
                x={corner.x + 6}
                y={corner.y + 6}
                // The drawing shrinks on phones, so its text is set larger to stay readable.
                className={`fill-slate-600 text-[12px] [dominant-baseline:hanging] max-sm:text-[22px] ${size < 120 ? 'max-sm:hidden' : ''}`}
              >
                min {lowerBound.toFixed(2)}
              </text>
            )}
          </g>
        );
      })}

      {queryCell && (
        <rect
          {...block(0)}
          data-testid="query-cell"
          className="fill-none stroke-violet-700 stroke-[2.5]"
        />
      )}
      {queryCell && ring !== null && ring > 0 && (
        <rect
          {...block(ring)}
          data-testid="ring"
          className="fill-none stroke-violet-500 stroke-2 [stroke-dasharray:10_5]"
        />
      )}

      {/* With fewer than K available drivers there is no Kth distance to draw. */}
      {kthDistance !== null && (
        <circle
          data-testid="kth-distance"
          cx={at.x}
          cy={at.y}
          r={kthDistance * view.scale}
          className="fill-none stroke-emerald-600 [stroke-dasharray:6_4]"
        />
      )}
      {isFinished &&
        frame.candidates.map(({ driverId }) => {
          const end = positions.get(driverId)!;
          return (
            <line
              key={driverId}
              x1={at.x}
              y1={at.y}
              x2={end.x}
              y2={end.y}
              className="stroke-emerald-600 stroke-2"
            />
          );
        })}
      {activeAt && isMeasuring && (
        <line
          data-testid="measured-distance"
          x1={at.x}
          y1={at.y}
          x2={activeAt.x}
          y2={activeAt.y}
          className="stroke-slate-900 stroke-2"
        />
      )}

      {drivers.map((driver) => {
        const { cx, cy } = cellOf(driver, cellSize);
        const point = positions.get(driver.id)!;
        const state = states.get(driver.id)!;
        return (
          <g
            key={driver.id}
            transform={`translate(${point.x} ${point.y})`}
            data-driver={driver.id}
            data-state={state}
          >
            <title>
              {`${driver.id} (${driver.x.toFixed(2)}, ${driver.y.toFixed(2)}), ${driver.status}, cell (${cellKey(cx, cy).replace(',', ', ')})`}
            </title>
            <DriverMark state={state} />
            {driver.id === frame.activeDriverId && (
              <circle r={13} className="fill-none stroke-slate-900 stroke-2" />
            )}
            {(hasLabels || driver.id === frame.activeDriverId) && (
              <text x={10} y={-8} className="fill-slate-900 text-[14px] font-semibold max-sm:text-[24px]">
                {driver.id}
              </text>
            )}
          </g>
        );
      })}

      <g transform={`translate(${at.x} ${at.y})`} className="pointer-events-none">
        <path d="M0-11 11 0 0 11-11 0Z" className="fill-violet-700 stroke-white stroke-2" />
      </g>
    </svg>
  );
}

interface GridLineProps {
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
  readonly isAxis: boolean;
}

function GridLine({ isAxis, ...position }: GridLineProps) {
  return (
    <line
      {...position}
      className={isAxis ? 'stroke-slate-500' : 'stroke-slate-300'}
      strokeWidth={isAxis ? 1.5 : 1}
    />
  );
}
