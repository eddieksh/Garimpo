// What a list of materials is worth, in the prices' own unit.

export interface Material { name: string; count: number }

/** undefined as soon as one of them has no price: a part of the cost would pass for all of it. */
export function materialsValue(materials: Material[], values: Record<string, number> = {}): number | undefined {
  const costs = materials.map(({ name, count }) => (Number.isSafeInteger(count) ? count * (values[name] ?? 0) : 0));
  return costs.length && costs.every((cost) => cost > 0 && Number.isFinite(cost)) ? costs.reduce((sum, cost) => sum + cost) : undefined;
}
