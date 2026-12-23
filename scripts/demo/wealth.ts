// Three days of someone's wealth: two tabs, one of them read four times.

import { addReading, ARCHIVE_KEY, saveArchive, type Archive, type Quote } from "../../src/wealth/archive";
import { parseCounter } from "../../src/wealth/count";
import { LEAGUE } from "./market";

const DAY = 86_400_000;
const PRICES = { "Divine Orb": 1, "Exalted Orb": 0.00667, "Chaos Orb": 0.0383, "Regal Orb": 0.0021, "Orb of Transmutation": 0.0018 };
export function keepWealth() {
  if (localStorage.getItem(ARCHIVE_KEY)) return;
  let archive: Archive = { version: 2, points: [], tabs: ["Moedas", "Guilda"].map((name) => ({ id: name, name, league: LEAGUE })) };
  for (const day of [0, 1, 2, 3]) {
    const at = Date.now() - (3 - day) * DAY;
    const quote: Quote = { league: LEAGUE, fetchedAt: at, values: PRICES, units: { exalted: PRICES["Exalted Orb"], divine: 1 } };
    const counts = { "Orb of Transmutation": "204", "Chaos Orb": `${40 + 9 * day}`, "Exalted Orb": "1.2K", "Divine Orb": `${12 + 5 * day}`, "Regal Orb": null, "Orb of Alchemy": "31" };
    const slots = Object.entries(counts).map(([name, text]) => ({ slot: name, name, count: parseCounter(text) }));
    archive = addReading(archive, "Moedas", slots, quote, at, day ? { at: at - 5000, seconds: 40_000 + 5400 * day } : null);
  }
  saveArchive(localStorage, archive);
}
