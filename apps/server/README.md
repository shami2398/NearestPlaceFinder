# NearestPlaceFinder API

An Express API over `@npf/core`. All algorithm logic lives in core; this package validates requests, keeps the current drivers in memory, and measures time.

## Run it

From the repository root:

| Command | Purpose |
|---|---|
| `npm run dev:server` | Development server that restarts on changes |
| `npm run build` then `npm run start:server` | Production build |
| `npm test` | All tests |

The API listens on `http://127.0.0.1:3001`. Set `PORT` to change the port. It accepts local connections only, because it has no authentication. Drivers are lost when it restarts.

## Endpoints

| Method and path | Purpose | Success |
|---|---|---|
| `GET /api/health` | Check that the server is running | 200 |
| `GET /api/drivers` | List all drivers | 200 |
| `POST /api/drivers` | Add a driver | 201 |
| `PATCH /api/drivers/:id` | Update a driver's position or status | 200 |
| `POST /api/datasets` | Replace all drivers with a generated dataset | 201 |
| `POST /api/search/grid` | K nearest available drivers, using the grid | 200 |
| `POST /api/search/brute-force` | K nearest available drivers, checking every driver | 200 |
| `POST /api/benchmarks` | Measure both algorithms on the same data | 200 |

Bodies are JSON and need the header `Content-Type: application/json`. Unknown fields are rejected, so a typo is never silently ignored.

The responses below are real. Times differ on every run, and long decimals are shortened here.

### Add a driver

`POST /api/drivers`

```json
{ "id": "C", "x": 15, "y": 3, "status": "available" }
```

`status` is `available` (the default) or `unavailable`. Coordinates may be negative, up to ±1,000,000,000.

```json
{ "driver": { "id": "C", "x": 15, "y": 3, "status": "available" } }
```

### Update a driver

`PATCH /api/drivers/C` with at least one of `x`, `y` and `status`:

```json
{ "status": "unavailable" }
```

```json
{ "driver": { "id": "C", "x": 15, "y": 3, "status": "unavailable" } }
```

### List drivers

`GET /api/drivers`

```json
{
  "count": 2,
  "availableCount": 1,
  "drivers": [
    { "id": "B", "x": 5, "y": 8, "status": "available" },
    { "id": "C", "x": 15, "y": 3, "status": "unavailable" }
  ]
}
```

### Generate a dataset

`POST /api/datasets` **replaces all current drivers**. The same options always produce the same drivers.

```json
{ "count": 20000, "distribution": "clustered", "seed": 42, "availableRatio": 0.8 }
```

| Field | Rule | Default |
|---|---|---|
| `count` | 0 to 50,000 | required |
| `distribution` | `uniform` or `clustered` | required |
| `seed` | whole number | 1 |
| `bounds` | `{ minX, maxX, minY, maxY }` | 0 to 1000 on both axes |
| `availableRatio` | 0 to 1 | 1 |
| `clusterCount` | 1 to 1000, clustered only | 5 |
| `clusterSpread` | above 0, as a fraction of each side, clustered only | 0.04 |

```json
{
  "count": 20000,
  "availableCount": 15895,
  "options": {
    "count": 20000,
    "distribution": "clustered",
    "seed": 42,
    "bounds": { "minX": 0, "maxX": 1000, "minY": 0, "maxY": 1000 },
    "availableRatio": 0.8,
    "clusterCount": 5,
    "clusterSpread": 0.04
  }
}
```

### Search with the grid

`POST /api/search/grid`. This is Example 2, with drivers A to E loaded:

```json
{ "query": { "x": 18, "y": 2 }, "k": 2, "cellSize": 10 }
```

```json
{
  "algorithm": "grid",
  "query": { "x": 18, "y": 2 },
  "k": 2,
  "cellSize": 10,
  "neighbours": [
    { "id": "C", "x": 15, "y": 3, "distance": 3.1622776601683795 },
    { "id": "B", "x": 5, "y": 8, "distance": 14.317821063276353 }
  ],
  "metrics": {
    "driversExamined": 4,
    "distanceCalculations": 4,
    "visitedCells": 3,
    "prunedCells": 0,
    "cellLookups": 6
  },
  "executionTimeMs": 1.2772,
  "index": { "reused": false, "buildTimeMs": 0.2985 }
}
```

- Results are ordered by distance, then by id. Ids compare as text, so `D10` comes before `D9`.
- If fewer than K drivers are available, all of them are returned.
- The index is built on the first search for a cell size. It is reused until the drivers or the cell size change.
- The first request after a start is slow, because JavaScript has not been optimised yet. Use the benchmark endpoint to compare speed, not single searches.

### Search with brute force

`POST /api/search/brute-force` takes the same body without `cellSize`. Its response has no `cellSize` or `index`, and its cell metrics are 0.

### Run a benchmark

`POST /api/benchmarks`. Every field is optional, and `{}` runs the standard comparison:

```json
{ "sizes": [20000], "distribution": "uniform", "k": 10, "cellSize": 25 }
```

| Field | Rule | Default |
|---|---|---|
| `sizes` | 1 to 5 dataset sizes, each 1 to 50,000 | `[1000, 5000, 20000]` |
| `distribution` | `uniform` or `clustered` | `uniform` |
| `seed` | whole number, 0 or more | 2026 |
| `k` | 1 to 1000 | 10 |
| `cellSize` | 1 to 1000 | 25 |
| `availableRatio` | 0 to 1 | 0.8 |
| `queryCount` | 1 to 500 | 200 |
| `repetitions` | 1 to 10 | 5 |

```json
{
  "measuredAt": "2027-01-01T06:53:09.776Z",
  "environment": { "node": "v24.14.1", "cpu": "AMD Ryzen 7 5825U with Radeon Graphics" },
  "config": { "sizes": [20000], "distribution": "uniform", "seed": 2026, "k": 10, "cellSize": 25, "availableRatio": 0.8, "queryCount": 200, "repetitions": 5 },
  "results": [
    {
      "driverCount": 20000,
      "availableCount": 15999,
      "samplesPerAlgorithm": 1000,
      "indexBuildMs": 7.5404,
      "bruteForce": {
        "averageMs": 0.4069, "p50Ms": 0.409, "p95Ms": 0.6096,
        "work": { "driversExamined": 20000, "distanceCalculations": 15999, "visitedCells": 0, "prunedCells": 0, "cellLookups": 0 }
      },
      "grid": {
        "averageMs": 0.0179, "p50Ms": 0.0167, "p95Ms": 0.0253,
        "work": { "driversExamined": 52.895, "distanceCalculations": 42.35, "visitedCells": 4.23, "prunedCells": 4.545, "cellLookups": 8.775 }
      },
      "speedup": 22.69,
      "improvementPercent": 95.59,
      "mismatches": 0
    }
  ]
}
```

How it measures:

- It generates its own drivers in a 1000 x 1000 space. The stored drivers are not used or changed.
- Both algorithms get identical drivers and queries. Query points are spread uniformly, also for clustered drivers.
- Each query is timed on its own, after a warm-up, and the algorithm that goes first alternates.
- Index building is reported separately and is not part of the grid's query time.
- `speedup` is average brute-force time / average grid time. Below 1, and with a negative `improvementPercent`, the grid was slower.
- `work` holds averages per query, so its values can be fractions.
- Only one benchmark runs at a time. Requests sent during a benchmark are answered, but can add noise to its timings.

## What each metric counts

| Metric | Counts |
|---|---|
| `driversExamined` | Every driver looked at, **including unavailable ones** |
| `distanceCalculations` | Drivers whose distance was computed: **available ones only** |
| `visitedCells` | Occupied cells whose drivers were scanned |
| `prunedCells` | Occupied cells looked up, then skipped because they are too far away |
| `cellLookups` | Hash-map lookups, including empty cells |

`driversExamined` is larger because availability is checked first, and an unavailable driver is skipped before its distance is computed:

```text
driversExamined = distanceCalculations + unavailable drivers skipped
```

With 1,000 drivers of which 785 are available, brute force examines 1,000 and computes 785 distances. The two are equal only when every examined driver is available. Distances to cells are not included in `distanceCalculations`.

[metrics.test.ts](../../packages/core/tests/metrics.test.ts) checks these counters against property reads counted outside the search.

## Errors

Every error has the same form:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "K must be a positive integer, received 0" } }
```

| Status | Code | Cause |
|---|---|---|
| 400 | `VALIDATION_ERROR` | A missing, unknown or invalid field |
| 400 | `INVALID_JSON` | The body is not valid JSON |
| 400 | `BAD_REQUEST` | The request cannot be read, such as a malformed URL |
| 404 | `DRIVER_NOT_FOUND` | No driver has that id |
| 404 | `ROUTE_NOT_FOUND` | No such endpoint |
| 409 | `DRIVER_EXISTS` | The id is already used |
| 409 | `DATASET_FULL` | 50,000 drivers are already stored |
| 409 | `BENCHMARK_RUNNING` | Another benchmark is running |
| 413 | `BODY_TOO_LARGE` | The body is over 100 KB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The body is not labelled as JSON |
| 500 | `INTERNAL_ERROR` | An unexpected server error |

## Try it in PowerShell

With the server running:

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/datasets -Method Post -ContentType 'application/json' -Body '{"count":1000,"distribution":"uniform"}'
```

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/search/grid -Method Post -ContentType 'application/json' -Body '{"query":{"x":500,"y":500},"k":3,"cellSize":25}' | ConvertTo-Json -Depth 5
```

## Structure

```text
src/
  index.ts      starts the server
  app.ts        builds the Express app
  routes/       HTTP only: read the request, call a service, send the response
  http/         request parsing and error responses
  services/     driver store, timed searches, benchmarks (no Express)
```
