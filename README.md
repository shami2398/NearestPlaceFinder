# NearestPlaceFinder

Find the **K nearest available drivers** to a passenger without checking every driver, and see exactly how and why it works.

The project simulates nearest-driver matching, as in Rapido or Uber. It implements two algorithms, proves with tests that they always agree, replays their real steps on screen, and measures when each one is faster, **including when the clever one loses**.

![Live Visualization: the grid search measuring driver Y in the Exercise scenario](docs/images/visualization.png)

**Contents:** [Quick start](#quick-start) · [What is inside](#what-is-inside) · [The algorithm from zero](#the-algorithm-from-zero) · [Complexity](#complexity) · [Benchmark results](#benchmark-results) · [Architecture](#architecture) · [API](#api) · [Testing](#testing) · [Interview questions](#interview-questions) · [Limitations](#limitations)

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer, or 24. It was tested with 24.14.1 on Windows 11. No database, account or API key is needed.

```sh
git clone https://github.com/shami2398/NearestPlaceFinder.git
cd NearestPlaceFinder
npm install
```

Start the API in one terminal:

```sh
npm run dev:server
```

Start the web app in a second terminal:

```sh
npm run dev
```

Open <http://localhost:5173>. Live Visualization works without the API; the Benchmark Lab and Experiment Lab need it.

| Command | Purpose |
|---|---|
| `npm test` | Run all tests |
| `npm run typecheck` | Check types in all packages |
| `npm run build` | Build the web app and the API for production |
| `npm run start:server` | Start the built API (run `npm run build` first) |

**If something fails**

- *"The API did not answer"*: start `npm run dev:server` in another terminal.
- *"Port 5173 is already in use"*, or `EADDRINUSE` for port 3001: another copy is still running. Close it and try again.

## What is inside

| Page | What you can do |
|---|---|
| **Dashboard** | See both algorithms, the latest dataset statistics, latency and speedup |
| **Live Visualization** | Play, pause and step through a real search, forwards and backwards |
| **Benchmark Lab** | Compare both algorithms on many random queries and several dataset sizes |
| **Experiment Lab** | Generate your own dataset, run one query with both algorithms, and repeat it later |

<details>
<summary>More screenshots</summary>

**Dashboard**

![Dashboard with dataset statistics, latency and speedup](docs/images/dashboard.png)

**Benchmark Lab**

![Benchmark Lab with speedup and latency charts](docs/images/benchmark-lab.png)

**Experiment Lab**

![Experiment Lab with settings, results and past experiments](docs/images/experiment-lab.png)

</details>

## The algorithm from zero

### The problem

Every driver has an id, a position `(x, y)` and a status. Given a query point and a number K, return the K closest **available** drivers, nearest first. Distance is the straight line between two points:

```text
distance = √((x₁ − x₂)² + (y₁ − y₂)²)
```

If two drivers are equally far away, the smaller id wins. Without such a rule, two correct algorithms could give different answers.

### Step 1: brute force

Look at every driver, skip the unavailable ones, calculate each distance, and keep the best K. It is simple and always correct, so it is the reference for the other algorithm. Its weakness: with 20,000 drivers it looks at 20,000 drivers for every query, even those on the other side of the city.

### Step 2: keeping the best K with a max-heap

Both algorithms need to remember the best K drivers seen so far. Sorting all distances would work but does more than needed.

Think of a podium with K places. A new driver only matters if it beats the **worst** driver on the podium. A max-heap keeps exactly that one on top:

- Podium not full: add the driver.
- New driver is not better than the top: ignore it. This takes one comparison.
- New driver is better: replace the top and restore the heap, in O(log K) steps.

The distance of the top driver is the **Kth distance**. The grid search depends on it.

### Step 3: the grid, a spatial index

Divide the map into square cells and put each driver into its cell:

```text
cellX = floor(x / cellSize)
cellY = floor(y / cellSize)
```

The grid is a hash map from `"cellX,cellY"` to the drivers in that cell. Only cells with drivers are stored. `floor` also works for negative coordinates: with cell size 10, x = −0.5 belongs to cell −1, not 0.

It works like a phone book sorted by neighbourhood: you no longer have to read all of it to find someone nearby.

### Step 4: searching in rings

Start in the query's own cell (ring 0), then the 8 cells around it (ring 1), then the next 16 (ring 2), and so on:

```text
2 2 2 2 2
2 1 1 1 2
2 1 0 1 2
2 1 1 1 2
2 2 2 2 2
```

Within a ring, the closest cells are checked first. That makes the Kth distance shrink early, so more cells can be skipped. Rings are cut off at the edge of the area that contains drivers.

### Step 5: why finding K drivers is not enough

This is the most common mistake. The query may be at the edge of its cell, with a much closer driver just across the border.

**Example** (cell size 5, query (4, 4), K = 2), the "Exercise" in the app:

| Step | What happens | Best 2 | Kth distance |
|---|---|---|---|
| Ring 0 | Cell (0, 0) holds W (4.24) and X (1.00) | X, W | 4.24 |
| | K drivers are found, but ring 1 could hold a driver only 1.00 away | | |
| Ring 1 | Cell (1, 0) holds Y (3.61), which replaces W | X, Y | 3.61 |
| Ring 1 | Cell (1, 1) could be as close as 1.41, so it is checked: Z is 7.07 away | X, Y | 3.61 |
| Ring 2 | Its closest occupied area is 6.00 away, farther than 3.61: **stop** | X, Y | 3.61 |

Stopping after ring 0 would have returned W instead of Y.

### Step 6: safe pruning

For any cell, the smallest possible distance to a driver inside it is the distance to the nearest point of its square:

```text
dx = max(xmin − qx, 0, qx − xmax)
dy = max(ymin − qy, 0, qy − ymax)
minimum distance = √(dx² + dy²)
```

If that minimum is **greater** than the Kth distance, no driver in the cell can improve the answer, so the cell is skipped. This is called branch and bound.

The comparison is strictly "greater than". When the minimum equals the Kth distance, the cell may hold an equally distant driver with a smaller id, so it must still be checked.

### Step 7: the stopping condition

The search stops when the minimum distance of a whole **ring** is greater than the Kth distance. This is safe because:

1. Ring minimums never decrease. Every cell in ring r + 1 has a neighbour in ring r, one step towards the query, that is no farther away.
2. So when one ring is too far, all later rings are too.
3. The Kth distance only shrinks, so a cell that was skipped stays irrelevant.

While fewer than K drivers are found, the Kth distance is infinite and nothing can be skipped. If fewer than K are available, all of them are returned.

### One practical detail: sparse maps

If drivers are far apart, rings can contain thousands of empty cells. Once that would take more lookups than there are occupied cells (with a minimum of 256), the search lists the remaining occupied cells directly, sorted by minimum distance. The pruning rule and the answer stay the same.

### Where it is in the code

| Idea | File |
|---|---|
| Brute force | [bruteForceSearch.ts](packages/core/src/bruteForceSearch.ts) |
| Max-heap and tie rule | [kNearestHeap.ts](packages/core/src/kNearestHeap.ts) |
| Grid | [gridIndex.ts](packages/core/src/gridIndex.ts) |
| Cells, rings and minimum distances | [cellGeometry.ts](packages/core/src/cellGeometry.ts), [distance.ts](packages/core/src/distance.ts) |
| Ring search, pruning and stopping | [gridSearch.ts](packages/core/src/gridSearch.ts) |

The code compares **squared** distances. The order is the same, and it saves one square root per driver.

## Complexity

- **n** = drivers, **K** = drivers wanted, **m** = occupied cells (at most n)
- **L** = cells looked up, **C** = occupied cells found, **E** = drivers examined

| | Time | Extra memory |
|---|---|---|
| Brute force, per query | O(n log K) | O(K) |
| Grid, build once | O(n) expected | O(n) |
| Grid, per query | O(L + C log C + E log K + K log K) | O(K + C) |
| Grid, worst-case query | O(n log n) | O(n) |

- `C log C` is ordering cells by distance; `K log K` is ordering the final answer. Brute force has that last part too, but it is never larger than `n log K` once K is capped at n.
- "Expected" because hash map operations are O(1) on average, not in the worst case.
- **The grid is not O(1).** With evenly spread drivers and a suitable cell size, E stays close to K and barely grows with n. But if all drivers share one cell, E = n. If cells are tiny, L and C become large.

## Benchmark results

Real measurements, 1 January 2027: AMD Ryzen 7 5825U, Windows 11, Node 24.14.1, production build. Each dataset uses 200 random queries, each timed 5 times per algorithm after a warm-up. Every setup ran 3 times; the tables show the run with the middle speedup, and the range of all three. Across all runs there were **0 wrong answers in 20,400 query comparisons**.

**Speedup** = brute-force time ÷ grid time. Below 1× the grid is **slower**.

### Standard: K = 10, cell size 25, 1000 × 1000 space

| Drivers | Grid average | p50 | p95 | Brute force average | p50 | p95 | Speedup | Range | Time saved |
|---|---|---|---|---|---|---|---|---|---|
| 1,000 uniform | 0.0138 | 0.0129 | 0.0207 | 0.0181 | 0.0199 | 0.0232 | 1.31× | 1.18–1.71× | 23% |
| 5,000 uniform | 0.00985 | 0.0088 | 0.0172 | 0.0972 | 0.107 | 0.128 | 9.87× | 6.93–10.5× | 90% |
| 20,000 uniform | 0.0131 | 0.0122 | 0.0184 | 0.323 | 0.342 | 0.433 | 24.7× | 22.3–24.9× | 96% |
| 1,000 clustered | 0.0327 | 0.0137 | 0.0955 | 0.0159 | 0.0145 | 0.0249 | **0.486×** | 0.469–0.491× | −106% |
| 5,000 clustered | 0.0444 | 0.0175 | 0.219 | 0.124 | 0.135 | 0.155 | 2.8× | 2.63–2.81× | 64% |
| 20,000 clustered | 0.0423 | 0.0176 | 0.184 | 0.282 | 0.317 | 0.36 | 6.67× | 6.59–8.98× | 85% |

Times are milliseconds per query. Work per query for the same runs:

| Drivers | Examined, grid | Examined, brute force | Distances, grid | Distances, brute force | Cells visited | Cell lookups |
|---|---|---|---|---|---|---|
| 1,000 uniform | 19.3 | 1,000 | 15 | 785 | 14.6 | 43.4 |
| 5,000 uniform | 29.8 | 5,000 | 23.5 | 3,998 | 9.09 | 15.4 |
| 20,000 uniform | 52.9 | 20,000 | 42.4 | 15,999 | 4.23 | 8.78 |
| 1,000 clustered | 28.4 | 1,000 | 24.3 | 823 | 10.7 | 123 |
| 5,000 clustered | 39.9 | 5,000 | 32.6 | 4,045 | 10.4 | 122 |
| 20,000 clustered | 64.8 | 20,000 | 52.5 | 16,116 | 9.64 | 125 |

The grid wins clearly on large datasets. Note two things that the averages hide:

- With **1,000 clustered drivers the grid is about half as fast** as brute force.
- With **5,000 clustered drivers** the grid wins on average, but its p95 is **worse**. Queries that start far from any cluster must search many empty cells.

### Where the grid performs worse

| Setup | Drivers | Uniform | Clustered |
|---|---|---|---|
| Small datasets | 10 | **0.0507×** | **0.0474×** |
| Small datasets | 50 | **0.0787×** | **0.0916×** |
| Small datasets | 100 | **0.0958×** | **0.129×** |
| Small datasets | 250 | **0.319×** | **0.227×** |
| Small datasets | 500 | **0.736×** | **0.317×** |
| Cells too small (2) | 1,000 | **0.0338×** | **0.0364×** |
| Cells too small (2) | 5,000 | **0.623×** | **0.0468×** |
| Cells too small (2) | 20,000 | 2.88× | **0.087×** |
| Cells too large (1000) | 1,000 | **0.908×** | **0.9×** |
| Cells too large (1000) | 5,000 | **0.928×** | **0.922×** |
| Cells too large (1000) | 20,000 | **0.921×** | **0.933×** |
| Large K (1,000) | 1,000 | **0.386×** | **0.697×** |
| Large K (1,000) | 5,000 | 1.46× | 1.63× |
| Large K (1,000) | 20,000 | 3.17× | 3.16× |

Bold means the grid was slower.

Why it loses:

- **Small datasets:** checking 100 drivers takes a few microseconds. Finding and sorting cells takes longer than that.
- **Cells too small:** most cells are empty or hold one driver, so the grid does thousands of lookups to avoid cheap distance checks.
- **Cells too large:** one cell holds everyone. Nothing can be skipped, so the grid is brute force plus overhead.
- **Large K on a small dataset:** the answer needs nearly all drivers anyway.

### Building the grid is not free

Build time is measured separately and not included in the speedup. For 20,000 uniform drivers it took 8.31 ms, so the grid pays off after about **27 queries** on the same driver positions. This project rebuilds the grid whenever a driver changes.

To repeat this, run `npm run build`, start the API with `npm run start:server` and the web app with `npm run dev`, and choose each setup in the Benchmark Lab. Seed 2026 gives the same drivers, queries and work counts. Your times will differ.

## Architecture

```mermaid
flowchart TB
  subgraph browser["Browser (apps/web)"]
    dash["Dashboard"]
    bench["Benchmark Lab"]
    exp["Experiment Lab"]
    vis["Live Visualization"]
  end
  subgraph server["Express API (apps/server)"]
    routes["Routes and validation"]
    services["Driver store, timed searches, benchmarks"]
  end
  core["<b>packages/core</b><br/>grid, brute force, heap, data generator"]
  dash -.->|"shows latest results from"| bench
  dash -.->|"shows latest results from"| exp
  bench -->|"POST /api/benchmarks"| server
  exp -->|"datasets, drivers, search"| server
  routes --> services
  services --> core
  vis -->|"runs in the browser"| core
```

The algorithms live in one package without any UI or HTTP code. The API and the browser run the same code, so what you watch is what is measured.

**Live Visualization**

1. The browser runs both algorithms from `packages/core` with a recorder switched on.
2. The algorithm reports each real step: ring started, cell explored or pruned, distance calculated, stopped.
3. The page rebuilds any step from those events. There is no separate animation logic, so the picture cannot disagree with the algorithm.

**Benchmark Lab and Experiment Lab**

1. The page sends the settings to the API. In development, Vite forwards `/api` to port 3001.
2. The API validates them, then generates drivers from a seed, so the same settings always give the same data.
3. Both algorithms run on the same data, taking turns to go first. Recording is off, so it does not slow them down.
4. The page checks the reply, compares the answers and draws the results.

```text
packages/core    algorithms, data generator, trace events (no UI, no HTTP)
apps/server      Express API: routes → services → core
apps/web         React app: components (display) and lib (logic)
docs             interview guide and screenshots
```

**Technology:** TypeScript, React, Tailwind CSS, SVG, Vite, Node.js, Express and Vitest.

## API

The API listens on `http://127.0.0.1:3001`, only on your own computer.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Check that the API is running |
| `GET /api/drivers` | List all drivers |
| `POST /api/drivers` | Add a driver |
| `PATCH /api/drivers/:id` | Change a driver's position or status |
| `POST /api/datasets` | Replace all drivers with a generated dataset |
| `POST /api/search/grid` | K nearest drivers, using the grid |
| `POST /api/search/brute-force` | K nearest drivers, checking everyone |
| `POST /api/benchmarks` | Measure both algorithms |

Example for macOS, Linux or Git Bash:

```sh
curl -X POST http://127.0.0.1:3001/api/datasets -H "Content-Type: application/json" -d '{"count":1000,"distribution":"uniform","seed":1}'
curl -X POST http://127.0.0.1:3001/api/search/grid -H "Content-Type: application/json" -d '{"query":{"x":500,"y":500},"k":3,"cellSize":25}'
```

All fields, limits, error codes and PowerShell examples are in the [API documentation](apps/server/README.md).

## Testing

`npm test` runs 258 tests in about ten seconds. Correctness is checked in several independent ways:

- **Examples with known answers:** the three supplied examples, ties, negative coordinates, cell borders, empty data and unavailable drivers.
- **Random comparison:** the grid, brute force and a separate simple sort must agree on many random datasets, including duplicates and ties.
- **Replay:** every step of the visualization is compared with an independent ranking.
- **API:** real HTTP requests for valid input, invalid input and failures, such as a server that stops midway.

## Interview questions

Short answers. The [interview guide](docs/INTERVIEW_GUIDE.md) has a two-minute pitch, a demo plan and more questions.

1. **How does cell size affect performance?** Small cells mean many lookups; large cells mean many drivers per cell. The best size puts a handful of drivers in each cell.
2. **How does ring expansion work?** Search the query's cell, then the cells around it, then the next ring, with the closest cells first.
3. **How does it know when to stop?** When the smallest possible distance to the next ring is greater than the Kth distance. Finding K drivers is not enough.
4. **How does clustered data affect it?** Some cells are crowded and large areas are empty, so the slowest queries get slower. The answers stay correct.
5. **Why can the grid beat brute force?** It looks at a few dozen drivers instead of all 20,000.
6. **Why is it not constant time?** The work depends on how drivers are spread, the cell size and K. In the worst case it examines every driver.
7. **How is correctness checked?** By a proof of the stopping rule, and by comparing it with brute force and an independent sort on random data.

## Limitations

- Positions are flat `(x, y)` coordinates, so distances are straight lines, not roads or latitude and longitude.
- Drivers are kept in memory and disappear when the API restarts. Any change to a driver rebuilds the grid on the next search.
- Timings vary between runs and computers. In the Experiment Lab, which times a single query, identical runs have given 1.09× and 2.87×. The Benchmark Lab is more reliable.
- The step-by-step view opens generated datasets of up to 500 drivers.
- The API has no login, which is why it only accepts local connections.
