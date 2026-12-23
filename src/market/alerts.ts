// Price alerts on the items followed: told once when the market reaches the price asked for, and
// again only after it went back to the other side. The prices are poe.ninja's, about once an hour.
import { isSame, type FollowedItem, type MarketRow } from "./rows";

export interface PriceAlert {
  /** In Exalted Orbs. */
  exalted: number;
  /** Tell when the price goes up to it (true) or down to it. */
  above: boolean;
  /** Already told, and the price hasn't gone back since. */
  told?: boolean;
}

/** An alert at this price: on the side the market has to move to. */
export const alertAt = (exalted: number, now: number): PriceAlert => ({ exalted, above: exalted > now, told: false });
export const reached = (alert: PriceAlert, price: number) => (alert.above ? price >= alert.exalted : price <= alert.exalted);
/** Back over the line by this much: a price that hovers around it isn't told every hour. */
const BACK = 0.03;

/** The items followed as they must be saved, and those to tell now. The same list when nothing changed. */
export function checkAlerts(rows: MarketRow[], followed: FollowedItem[]): { followed: FollowedItem[]; due: { item: FollowedItem; row: MarketRow }[] } {
  const due: { item: FollowedItem; row: MarketRow }[] = [];
  let changed = false;
  const next = followed.map((item) => {
    const alert = item.alert;
    const row = alert && rows.find((r) => isSame(r, item));
    // A price made by a couple of listings proves nothing.
    if (!alert || !row || row.shaky) return item;
    const hit = reached(alert, row.exalted);
    const back = alert.above ? row.exalted <= alert.exalted * (1 - BACK) : row.exalted >= alert.exalted * (1 + BACK);
    if (hit === !!alert.told || (!hit && !back)) return item;
    changed = true;
    const saved = { ...item, alert: { ...alert, told: hit } };
    if (hit) due.push({ item: saved, row });
    return saved;
  });
  return { followed: changed ? next : followed, due };
}

export const withAlert = (list: FollowedItem[], r: { name: string; base: string }, alert: PriceAlert | undefined): FollowedItem[] =>
  list.map((x) => {
    if (!isSame(x, r)) return x;
    const { alert: _, ...rest } = x;
    return alert ? { ...rest, alert } : rest;
  });
