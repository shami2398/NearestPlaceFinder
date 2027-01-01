import { expect, it } from 'vitest';
import { categories, compareRandomQueries } from './randomQueries';

// 5 categories x 150 datasets x 20 queries = 15,000 queries.
it.each(Object.keys(categories))('%s: 3,000 seeded queries match the oracle', (category) => {
  const report = compareRandomQueries(category, 2026, 150);
  expect(report.mismatches).toEqual([]);
  expect(report.queries).toBe(3000);
  // Guards the test itself: the tie category must really exercise tie-breaking.
  if (category.startsWith('equal')) expect(report.decidedById).toBeGreaterThan(1000);
});
