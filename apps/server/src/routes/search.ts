import type { SearchResult } from '@npf/core';
import { Router } from 'express';
import { parseBruteForceRequest, parseGridRequest } from '../http/requests';
import type { DriverStore } from '../services/driverStore';
import { searchWithBruteForce, searchWithGrid } from '../services/searchService';

const present = ({ neighbours, metrics }: SearchResult) => ({
  neighbours: neighbours.map(({ driver, distance }) => ({
    id: driver.id,
    x: driver.x,
    y: driver.y,
    distance,
  })),
  metrics,
});

export function searchRoutes(store: DriverStore): Router {
  const router = Router();

  router.post('/search/grid', (req, res) => {
    const { query, k, cellSize } = parseGridRequest(req.body);
    const { result, executionTimeMs, index } = searchWithGrid(store, query, k, cellSize);
    res.json({ algorithm: 'grid', query, k, cellSize, ...present(result), executionTimeMs, index });
  });

  router.post('/search/brute-force', (req, res) => {
    const { query, k } = parseBruteForceRequest(req.body);
    const { result, executionTimeMs } = searchWithBruteForce(store, query, k);
    res.json({ algorithm: 'brute-force', query, k, ...present(result), executionTimeMs });
  });

  return router;
}
