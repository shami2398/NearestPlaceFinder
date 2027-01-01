import type { Driver, Neighbour } from './types';

export interface Candidate {
  readonly driver: Driver;
  readonly squaredDistance: number;
}

/**
 * The single ordering policy: nearer first, then smaller id (code-unit order).
 * Both algorithms use it, which is what makes their results comparable on ties.
 */
export function compareCandidates(a: Candidate, b: Candidate): number {
  if (a.squaredDistance !== b.squaredDistance) return a.squaredDistance - b.squaredDistance;
  if (a.driver.id === b.driver.id) return 0;
  return a.driver.id < b.driver.id ? -1 : 1;
}

/** Bounded max-heap holding the best K candidates, with the worst of them at the root. */
export class KNearestHeap {
  private readonly items: Candidate[] = [];

  constructor(private readonly k: number) {}

  /** Squared Kth-nearest distance, or Infinity while fewer than K candidates are held. */
  get squaredKthDistance(): number {
    return this.items.length < this.k ? Infinity : this.items[0]!.squaredDistance;
  }

  /** Keeps the candidate if it belongs in the best K. Returns whether it was kept. */
  offer(candidate: Candidate): boolean {
    if (this.items.length < this.k) {
      this.items.push(candidate);
      this.siftUp(this.items.length - 1);
      return true;
    }
    if (compareCandidates(candidate, this.items[0]!) >= 0) return false;
    this.items[0] = candidate;
    this.siftDown(0);
    return true;
  }

  /** Current candidates, nearest first. */
  toNeighbours(): Neighbour[] {
    return [...this.items]
      .sort(compareCandidates)
      .map(({ driver, squaredDistance }) => ({ driver, distance: Math.sqrt(squaredDistance) }));
  }

  private siftUp(start: number): void {
    let index = start;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (compareCandidates(this.items[index]!, this.items[parent]!) <= 0) return;
      this.swap(index, parent);
      index = parent;
    }
  }

  private siftDown(start: number): void {
    let index = start;
    for (;;) {
      const left = 2 * index + 1;
      const right = left + 1;
      let worst = index;
      for (const child of [left, right]) {
        if (
          child < this.items.length &&
          compareCandidates(this.items[child]!, this.items[worst]!) > 0
        ) {
          worst = child;
        }
      }
      if (worst === index) return;
      this.swap(index, worst);
      index = worst;
    }
  }

  private swap(i: number, j: number): void {
    const held = this.items[i]!;
    this.items[i] = this.items[j]!;
    this.items[j] = held;
  }
}
