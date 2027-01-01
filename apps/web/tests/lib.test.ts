import { scenarios } from '@npf/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GridCanvas } from '../src/components/GridCanvas';
import { replay } from '../src/lib/replay';
import { runSearch } from '../src/lib/runSearch';
import { fitViewport, gridLines, toScreen, toWorld, viewportFor, VIEW_SIZE } from '../src/lib/viewport';

describe('viewport', () => {
  const view = fitViewport([
    { x: -20, y: 5 },
    { x: 60, y: 25 },
  ]);

  it('round-trips between world and screen, with y pointing up', () => {
    const back = toWorld(view, toScreen(view, { x: 12.5, y: -3 }));
    expect(back.x).toBeCloseTo(12.5);
    expect(back.y).toBeCloseTo(-3);
    expect(toScreen(view, { x: 0, y: 10 }).y).toBeLessThan(toScreen(view, { x: 0, y: 0 }).y);
  });

  it('keeps fitted points on screen, including a single point', () => {
    for (const points of [[{ x: 3, y: 3 }], [{ x: -20, y: 5 }, { x: 60, y: 25 }]]) {
      const fitted = fitViewport(points);
      for (const point of points) {
        const { x, y } = toScreen(fitted, point);
        expect(Math.min(x, y)).toBeGreaterThan(0);
        expect(Math.max(x, y)).toBeLessThan(VIEW_SIZE);
      }
    }
  });

  it('widens only when the query is outside the usual view', () => {
    const drivers = [{ x: 0, y: 0 }, { x: 20, y: 20 }];
    const home = { x: 5, y: 5 };
    const usual = fitViewport([...drivers, home]);
    expect(viewportFor(drivers, home, { x: 15, y: 1 })).toEqual(usual);
    for (const query of [{ x: 200, y: 4 }, { x: -1e9, y: 1e9 }]) {
      const { x, y } = toScreen(viewportFor(drivers, home, query), query);
      expect(Math.min(x, y)).toBeGreaterThan(0);
      expect(Math.max(x, y)).toBeLessThan(VIEW_SIZE);
    }
  });

  it('draws cell edges, unless they are too dense', () => {
    expect(gridLines(-12, 21, 10)).toEqual([-10, 0, 10, 20]);
    expect(gridLines(0, 1000, 1)).toEqual([]);
  });
});

describe('runSearch', () => {
  it('derives cell states from the real trace (Example 2)', () => {
    const { drivers, cellSize, query, k } = scenarios.find((s) => s.id === 'example-2')!;
    const search = runSearch(drivers, cellSize, query, k);
    const frame = replay(search.grid.events, search.grid.events.length);
    expect(Object.fromEntries([...frame.cells.values()].map((c) => [c.key, c.state]))).toEqual({
      '1,0': 'explored',
      '0,0': 'explored',
      '0,1': 'explored',
      '2,2': 'unvisited',
    });
    expect(frame.queryCell).toEqual({ cx: 1, cy: 0 });
    expect(search.resultsMatch).toBe(true);
  });
});

describe('Kth-distance circle', () => {
  const render = (id: string) => {
    const { drivers, cellSize, query, k } = scenarios.find((s) => s.id === id)!;
    const { events } = runSearch(drivers, cellSize, query, k).grid;
    const frame = replay(events, events.length);
    const view = viewportFor(drivers, query, query);
    const props = { drivers, cellSize, query, frame, view, onQueryChange: () => {} };
    return { html: renderToStaticMarkup(createElement(GridCanvas, props)), frame, view };
  };

  it('has the Kth distance as its radius', () => {
    const { html, frame, view } = render('example-2');
    const radius = Number(/data-testid="kth-distance"[^>]* r="([\d.]+)"/.exec(html)![1]);
    expect(radius / view.scale).toBeCloseTo(frame.stop!.kthDistance!, 8);
  });

  it.each(['fewer-than-k', 'empty'])('is absent when there is no Kth driver: %s', (id) => {
    expect(render(id).html).not.toContain('kth-distance');
  });
});
