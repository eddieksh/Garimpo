// How many there are of a currency, from what is written on its stack.

export type Count =
  | { kind: "exact"; value: number }
  /** The game shortens large ones: "21.6K" is 21,600 or a little more. */
  | { kind: "approximate"; lower: number; upperExclusive: number }
  /** Not read, or not surely. It isn't zero: that would look like a loss. */
  | { kind: "unknown" };

export function parseCounter(text: string | null): Count {
  if (text && /^[1-9]\d{0,8}$/.test(text)) return { kind: "exact", value: +text };
  const [, whole, tenth] = /^([1-9]\d{0,3})(?:\.(\d))?K$/.exec(text ?? "") ?? [];
  if (!whole) return { kind: "unknown" };
  const lower = 1000 * +whole + 100 * +(tenth ?? 0);
  return { kind: "approximate", lower, upperExclusive: lower + (tenth ? 100 : 1000) };
}
/** The least there is for sure. Undefined: unknown. */
export const leastOf = (count: Count | undefined): number | undefined =>
  count?.kind === "exact" ? count.value : count?.kind === "approximate" ? count.lower : undefined;
