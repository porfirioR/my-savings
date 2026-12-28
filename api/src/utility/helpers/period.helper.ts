/** Absolute month index, so calendar months can be compared and added. */
export function toPeriod(month: number, year: number): number {
  return year * 12 + (month - 1);
}

export function fromPeriod(period: number): { month: number; year: number } {
  return { month: (period % 12) + 1, year: Math.floor(period / 12) };
}
