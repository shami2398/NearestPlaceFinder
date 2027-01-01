import { GridIndex, type Driver } from '@npf/core';

export const MAX_DRIVERS = 50_000;

/** Holds the current drivers in memory. They are lost when the server restarts. */
export class DriverStore {
  private readonly drivers = new Map<string, Driver>();
  private list: readonly Driver[] | null = null;
  private index: GridIndex | null = null;

  /** All drivers in insertion order. */
  all(): readonly Driver[] {
    this.list ??= [...this.drivers.values()];
    return this.list;
  }

  find(id: string): Driver | undefined {
    return this.drivers.get(id);
  }

  get isFull(): boolean {
    return this.drivers.size >= MAX_DRIVERS;
  }

  /** Adds a driver, or replaces the one with the same id. */
  save(driver: Driver): void {
    this.drivers.set(driver.id, driver);
    this.invalidate();
  }

  replaceAll(drivers: readonly Driver[]): void {
    this.drivers.clear();
    for (const driver of drivers) this.drivers.set(driver.id, driver);
    this.invalidate();
  }

  /**
   * GridIndex is immutable, so it is rebuilt after any change. The latest index is
   * kept, because repeated queries normally use the same cell size.
   */
  gridIndex(cellSize: number): { index: GridIndex; reused: boolean } {
    if (this.index?.cellSize === cellSize) return { index: this.index, reused: true };
    this.index = new GridIndex(this.all(), cellSize);
    return { index: this.index, reused: false };
  }

  private invalidate(): void {
    this.list = null;
    this.index = null;
  }
}
