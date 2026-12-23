// The user's press on Refresh: the screen is read once, and that makes a point. It never happens by itself.

import { currentLeague, type PriceLeague } from "../market/prices";
import { addReading, isSameName, type Archive, type Quote } from "./archive";
import { markAt, type PlayedAnswer } from "./played";
import { lastReading } from "./rate";
import type { ReadSlot } from "./reader";
import type { Screen } from "./screen";

/** `chosen` in the options: "" for the league of the moment. "" where it isn't known yet. */
export function wealthLeague(chosen: string | undefined, leagues: PriceLeague[], ofPrices = ""): string {
  if (chosen === undefined) return "";
  return chosen || (leagues.length ? currentLeague(leagues) : ofPrices);
}

export interface Sources {
  screen: () => Promise<Screen>;
  read: (screen: Screen) => ReadSlot[];
  prices: () => Promise<Quote | null>;
  played: () => Promise<PlayedAnswer[]>;
  now: () => number;
}
export async function refresh(archive: Archive, league: string, tabId: string, from: Sources): Promise<Archive> {
  const tab = archive.tabs.find(({ id }) => id === tabId);
  if (!tab || !isSameName(tab.league, league)) throw new Error("Choose the tab open in the game.");
  // The screen first: the user may go on playing while the prices load.
  const pricing = from.prices().catch(() => null);
  const screen = await from.screen();
  const at = from.now();
  const slots = from.read(screen);
  const quote = await pricing;
  if (!quote?.units.divine || !isSameName(quote.league, league)) throw new Error(`No prices for ${league} yet. Nothing was saved.`);
  const answers = await from.played().catch(() => []);
  const before = lastReading(archive.points, league, tabId)?.played ?? null;
  return addReading(archive, tabId, slots, quote, at, markAt(at, answers, before));
}
