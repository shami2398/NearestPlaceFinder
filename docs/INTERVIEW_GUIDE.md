# Interview guide

Read the [README](../README.md) first. It explains the algorithm from zero. This guide helps you talk about it.

## The two-minute pitch

> "When you book a ride, the app must find the nearest available drivers quickly. The simple way is to measure the distance to every driver. That is always correct, but it gets slower with every driver you add.
>
> I built a grid index. The map is divided into square cells, and a hash map stores which drivers are in each cell. A search starts in the passenger's cell and moves outwards, ring by ring.
>
> The interesting part is knowing when to stop. Finding K drivers is not enough, because a closer one may be just across a cell border. So I calculate the smallest possible distance to the cells that are left, and stop only when that is greater than the distance of my Kth driver.
>
> I check it against brute force on random data, and I can replay every real step on screen. On my laptop the grid was about 25 times faster with 20,000 evenly spread drivers. It was also about twice as slow with 1,000 clustered drivers, and I can explain both."

## A three-minute demo

1. **Live Visualization, scenario "Exercise".** Press Reset, then Next until step 9. Two drivers are found, but the page says stopping would not be safe.
2. **Keep pressing Next.** At step 11, driver Y is measured at 3.61 and then replaces W. This shows why the stopping rule matters.
3. **Go to the last step.** Show "Why the search stopped".
4. **Benchmark Lab, setup "Standard".** Show the speedup, then point at the red bar where the grid loses.
5. **Setup "Small datasets".** Explain why a simple loop wins there.

Start the API before the interview, and run each benchmark once beforehand.

## Words to know

| Word | Meaning |
|---|---|
| **Query point** | The passenger's position |
| **K nearest neighbours** | The K closest drivers |
| **Brute force** | Check everything |
| **Spatial index** | A structure that lets you find things by position |
| **Ring** | All cells the same number of steps from the query cell, diagonals included |
| **Max-heap** | A structure that always has its largest item on top |
| **Kth distance** | Distance of the worst driver in the current best K |
| **Lower bound** | The smallest distance a cell could possibly offer |
| **Pruning** | Skipping something because it cannot improve the answer |
| **p50 and p95** | Half of the queries, and 95% of them, are at least this fast |

## The algorithm

**What problem does it solve?**
Given many points, a query point and K, find the K closest without measuring the distance to all of them.

**Why not calculate all distances and sort them?**
It is correct but does unnecessary work: O(n log n) to order all drivers when only K are needed. A heap of size K brings that to O(n log K), and the grid avoids looking at most drivers at all.

**Why a max-heap? You want the smallest distances.**
Because the question for every new driver is "are you better than the worst one I kept?" A max-heap has that worst one on top, so the check takes one comparison. A min-heap would have the best driver on top, which does not help.

**How do you find a driver's cell?**
Divide each coordinate by the cell size and round down. Rounding down, not towards zero, matters for negative coordinates: −0.5 with cell size 10 is in cell −1.

**Why a hash map and not a 2D array?**
Only cells with drivers are stored, so a huge, mostly empty map costs nothing. Negative cell numbers also work without special handling.

**When does the search stop?**
When the smallest possible distance to the next ring is greater than the Kth distance. Until K drivers are found, the Kth distance is infinite, so it cannot stop early.

**Why is that safe?**
Rings never get closer as you move outwards. If ring 3 is too far, so are rings 4, 5 and all others. The Kth distance only gets smaller, so a cell that was too far stays too far.

**How do you calculate the smallest distance to a cell?**
Take the nearest point of its square. On each axis the gap is `max(min − q, 0, q − max)`: zero if the query is within that range. Combine both gaps with Pythagoras.

**Why "greater than" and not "greater than or equal"?**
Because of ties. A cell exactly at the Kth distance could hold an equally distant driver with a smaller id, and that driver should win.

**What is the difference between pruning a cell and stopping?**
Pruning skips one cell. Stopping ends the search because the whole next ring, and everything after it, is too far.

**What if fewer than K drivers are available?**
All of them are returned. An empty dataset returns an empty list. Neither is an error.

**How do you treat unavailable drivers?**
They stay in the grid but are skipped before their distance is calculated. That is why "drivers examined" can be higher than "distances calculated".

## Complexity and performance

**What is the complexity?**
Brute force is O(n log K) per query. The grid takes O(n) to build. A query costs O(L + C log C + E log K + K log K): cells looked up, cells sorted, drivers examined and the final ordering. The worst case is O(n log n).

**So is the grid O(1)?**
No. With evenly spread drivers and a good cell size, the work hardly grows with n. But it depends on the data: if all drivers are in one cell, it examines all of them.

**How would you choose the cell size?**
Aim for a handful of drivers per cell, then measure. In my tests with 20,000 uniform drivers, size 25 gave about 12 drivers per cell and was about 25 times faster than brute force. Size 2 was only about 3 times faster, and size 1000 was slightly slower than brute force.

**When does the grid lose?**
With few drivers, cells that are far too small or too large, or a K close to the number of drivers. Looking up and sorting cells costs more than a simple loop over an array, so it must save enough work to pay for itself.

**The grid did less work but was slower. How is that possible?**
Operations do not cost the same. With 1,000 clustered drivers it examined about 28 drivers instead of 1,000, but needed 123 cell lookups, each with a text key and a hash map access. Brute force runs through an array, which processors do very fast.

**Why report p95 and not only the average?**
The average hides slow queries. With 5,000 clustered drivers, the grid wins on average but its p95 is worse than brute force. Users notice the slow ones.

**How did you keep the benchmark fair?**
Same drivers and queries for both, a warm-up so the JavaScript engine can optimise the code, many repetitions, and alternating which algorithm goes first. Build time is reported separately.

## Correctness and design

**How do you know the grid is right?**
Two ways. There is an argument for why stopping is safe. And tests compare it with brute force and a third, independent sort on random datasets with ties, duplicates and negative coordinates.

**Couldn't both algorithms share the same bug?**
They share the distance and heap code, so yes, in principle. That is why the tests also use the independent sort, and examples with known answers.

**How does the visualization stay honest?**
The algorithm reports its own steps while it runs, and the page replays them. There is no second version of the algorithm for the animation.

**Does that reporting slow down the benchmark?**
It is optional and switched off when measuring.

**Why are experiments reproducible?**
Drivers come from a random generator with a seed. The same seed and settings always give the same drivers, answers and work counts. Only the times change.

**Why compare squared distances?**
If a² < b², then a < b, because distances are never negative. Comparing squares gives the same order without a square root for every driver.

## Going further

These are not built. Say so, then explain your idea.

**What if drivers move all the time?**
Now the grid is rebuilt after a change. Better: when a driver moves to another cell, remove it from the old list and add it to the new one. Most moves stay within the same cell.

**How would you handle real latitude and longitude?**
Use the distance on a sphere, and a cell system made for it, such as geohash, S2 or H3. The stopping rule stays the same, but the minimum distance to a cell must be calculated for that system.

**When would you use a k-d tree or an R-tree?**
When data is very uneven, because they adapt to dense and empty areas. A grid is simpler and easier to update, and it works well when drivers are spread fairly evenly.

**How would you scale this to a whole country?**
Split the map by region, keep each region's grid in memory on its own server, and ask neighbouring regions when a search is close to a border.

**What would you improve first?**
Updating single drivers without a rebuild. Then choosing the cell size automatically from the number of drivers and the area.

## Mistakes to avoid

- Saying "it is O(1)". It is not guaranteed.
- Saying "it stops when it has found K drivers". That gives wrong answers.
- Saying "the grid is always faster". Show where it loses; it makes the rest more convincing.
- Quoting the numbers as universal. They come from one laptop.
