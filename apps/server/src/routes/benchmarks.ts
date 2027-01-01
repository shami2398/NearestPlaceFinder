import { Router } from 'express';
import { cpus } from 'node:os';
import { ApiError } from '../http/errors';
import { parseBenchmarkConfig } from '../http/requests';
import { runBenchmark } from '../services/benchmarkService';

export function benchmarkRoutes(): Router {
  const router = Router();
  let running = false;

  router.post('/benchmarks', async (req, res) => {
    const config = parseBenchmarkConfig(req.body);
    // Two benchmarks at once would distort each other's timings.
    if (running) {
      throw new ApiError(409, 'BENCHMARK_RUNNING', 'A benchmark is already running. Try again soon');
    }
    running = true;
    try {
      const measuredAt = new Date().toISOString();
      const results = await runBenchmark(config);
      const environment = { node: process.version, cpu: cpus()[0]?.model.trim() ?? 'unknown' };
      res.json({ measuredAt, environment, config, results });
    } finally {
      running = false;
    }
  });

  return router;
}
