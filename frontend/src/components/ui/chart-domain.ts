export type ChartDomain = readonly [number, number];

export function chartDomain(previous: ChartDomain | null, values: readonly number[], comparable = true): [number, number] {
  const maximum = Math.max(0, ...values.filter(Number.isFinite));
  if (comparable && previous && previous[0] <= 0 && previous[1] >= maximum) {
    return [previous[0], previous[1]];
  }
  return [0, Math.max(maximum, comparable ? previous?.[1] ?? 0 : 0, 1)];
}
