import type { MarkerPoint } from "@calci/shared";

export interface TrendPoint extends MarkerPoint {
  /** Percent from the left, by real time between tests. */
  x: number;
  /** Percent from the top. */
  y: number;
}

/** Places one marker's readings (oldest first) on a 100 × 100 chart (feature 044). */
export class LabTrendLine {
  readonly points: readonly TrendPoint[];

  constructor(readings: readonly MarkerPoint[]) {
    const times = readings.map((r) => Date.parse(r.date));
    const values = readings.map((r) => r.value);
    this.points = readings.map((r, i) => ({ ...r, x: this.share(times[i]!, times), y: 100 - this.share(r.value, values) }));
  }

  /** For an SVG polyline with viewBox "0 0 100 100". */
  polyline(): string {
    return this.points.map((p) => `${p.x},${p.y}`).join(" ");
  }

  /** Where `n` sits between the lowest and highest, in percent; the middle when all are equal. */
  private share(n: number, all: readonly number[]): number {
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    return hi === lo ? 50 : ((n - lo) / (hi - lo)) * 100;
  }
}
