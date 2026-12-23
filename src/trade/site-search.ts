// A search as the trade site answers it: how many it found and their ids, and the offers themselves ten at a time.

import { invoke } from "@tauri-apps/api/core";
import { reactive } from "vue";
import { debugLog } from "../shell/debug";
import { instantBuyoutFromSearch, toListing, type Listing } from "./offers";

type Json = Record<string, any>;
export interface Found {
  id: string;
  total: number;
  ids: string[];
  /** How many of `ids` were asked for. */
  fetched: number;
  listings: Listing[];
  /** Not kept. */
  leftOut: number;
  /** What was asked, to tell when the user changes it. */
  query: string;
  league: string;
}

export async function searchSite(league: string, query: object): Promise<Found> {
  const text = JSON.stringify(query);
  debugLog(`trade search in ${league}: ${text}`);
  const { id, total, result } = await invoke<{ id: string; total: number; result?: string[] }>("trade_search", { league, query });
  return reactive({ id, total, ids: result ?? [], fetched: 0, listings: [], leftOut: 0, query: text, league });
}

const AT_ONCE = 10;
export const hasMore = ({ ids, fetched }: Found) => fetched < ids.length;
/** The next ten: one request. */
export async function fetchTen(found: Found, keep: (offer: Json) => boolean): Promise<void> {
  const ids = found.ids.slice(found.fetched, found.fetched + AT_ONCE);
  if (!ids.length) return;
  const offers = (await invoke<(Json | null)[]>("trade_fetch", { searchId: found.id, ids })).filter((offer) => offer !== null);
  const kept = offers.filter(keep);
  found.fetched += ids.length;
  found.leftOut += offers.length - kept.length;
  found.listings.push(...kept.map((offer) => toListing(offer, instantBuyoutFromSearch(found.query))));
}
export const accountOf = (offer: Json): string => offer.listing?.account?.name ?? "";
