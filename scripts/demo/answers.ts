// What the part of Garimpo that isn't a page answers to each command. A command that isn't here answers null.

import { applyChanges, type Changes } from "../../src/options/changes";
import type { Settings } from "../../src/options/settings";
import { STARTING_SETTINGS } from "../../src/testing/starting-settings";
import { version } from "../../package.json";
import * as market from "./market";

interface Saved { id: string; kind: string; name: string; data?: unknown }
const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function answersOf(chosen: Changes<Settings>): Record<string, (about: never) => unknown> {
  const now = Math.floor(Date.now() / 1000);
  let settings = applyChanges({ ...STARTING_SETTINGS, lastUpdateCheck: now, lastSeenVersion: "999.0.0" }, chosen);
  let saved: Saved[] = [];
  const one = (id: string) => saved.find((entry) => entry.id === id);
  return {
    get_settings: () => settings,
    save_settings: ({ changes }: { changes: Changes<Settings> }) => copyOf((settings = applyChanges(settings, changes))),

    saved_list: ({ kind }: { kind: string }) => ({ entries: saved.filter((entry) => entry.kind === kind).map((entry) => ({ ...entry, data: undefined })), unreadable: 0, source: "saved" }),
    saved_get: ({ id }: { id: string }) => copyOf(one(id)),
    saved_put: ({ entry }: { entry: Saved }) => void (saved = [...saved.filter(({ id }) => id !== entry.id), copyOf(entry)]),
    saved_rename: ({ id, name }: { id: string; name: string }) => void Object.assign(one(id) ?? {}, { name }),
    saved_delete: ({ id: gone }: { id: string }) => void (saved = saved.filter(({ id }) => id !== gone)),

    price_leagues: () => market.leagues,
    price_overview: market.overview,
    price_pairs: market.pairs,
    unique_overview: market.uniques,
    trade_login_status: () => false,
    trade_exchange: market.exchange,
    trade_search: market.search,
    trade_fetch: market.offers,
    hunter_current: () => ({ offer: { id: "1", title: "Headhunter", detail: "Heavy Belt", price: "5 Exalted Orb", market: "348 div", off: "-99%" }, note: null, waiting: 1, buyKey: "F6", dismissKey: "Escape" }),

    read_note: () => ({
      text: "poison nodes", unlocked: true,
      details: { mode: "text", lines: [], title: "", showTitle: false, appearance: { pinned: true, font: "sans-serif", size: 20, color: "#e8e2d0", background: 0.8, x: 100, y: 200, width: 320, height: 180 } },
    }),
    session_events: () => [],
    overlay_max_height: () => 4000,
    startup_get: () => ({ on: true, locked: false }),
    "plugin:window|outer_position": () => ({ x: 0, y: 0 }),
    "plugin:app|version": () => version,
  };
}
