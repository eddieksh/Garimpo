// In what order the currencies of a tab are shown. The user chooses it by clicking on a column.

import { leastOf, type Count } from "./count";

const COLUMNS = ["name", "quantity", "each", "total"] as const;
export type Column = (typeof COLUMNS)[number];
export interface Order { by: Column; descending: boolean }
export interface Row { name: string; count: Count; /** In exalted. */ each?: number; /** In divines. */ total?: number }

/** From what was kept. Undefined: it isn't an order. */
export function readOrder(kept: unknown): Order | undefined {
  const { by, descending } = (kept ?? {}) as Partial<Order>;
  return COLUMNS.includes(by as Column) && typeof descending === "boolean" ? { by: by!, descending } : undefined;
}
/** A click turns the order around. A new column starts with A, or with the most. */
export const clicked = (by: Column, order?: Order): Order => ({ by, descending: order?.by === by ? !order.descending : by !== "name" });
export const spokenOrder = (by: Column, order?: Order) => (order?.by !== by ? "none" : order.descending ? "descending" : "ascending");

const NUMBERS: Record<Exclude<Column, "name">, (row: Row) => number | undefined> = {
  quantity: ({ count }) => leastOf(count), each: ({ each }) => each, total: ({ total }) => total,
};
/** With no order, as in the game. What isn't known is always last. */
export function ordered<T extends Row>(rows: T[], order: Order | undefined, language = "en"): T[] {
  if (!order) return rows;
  const { by, descending } = order;
  const turn = (difference: number) => (descending ? -difference : difference);
  if (by === "name") return [...rows].sort((one, other) => turn(one.name.localeCompare(other.name, language)));
  const [known, unknown] = [true, false].map((isKnown) => rows.filter((row) => (NUMBERS[by](row) !== undefined) === isKnown));
  return [...known!.sort((one, other) => turn(NUMBERS[by](one)! - NUMBERS[by](other)!)), ...unknown!];
}
