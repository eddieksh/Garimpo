// What poe.ninja and the trade site would answer. The numbers are made up.

import type { Overview } from "../../src/market/poe-ninja";

export const LEAGUE = "Conquerors of Wraeclast";
const league = (name: string, indexed = false) => ({ name, displayName: name, hardcore: /^(HC|Hardcore)/.test(name), indexed, url: name.toLowerCase().replace(/ /g, "") });
export const leagues = [league(LEAGUE, true), league(`HC ${LEAGUE}`), league("Standard"), league("Hardcore")];

const WEEK = [0, 1.5, 3, 2.2, 6, 9.1, 12.4];
/** In divines. Those of the potent emotions are missing, as some are. */
const PRICES: Record<string, number> = {
  "divine:Divine Orb": 1, "exalted:Exalted Orb": 0.00667, "chaos:Chaos Orb": 0.0383, "greater-chaos:Greater Chaos Orb": 0.21, "annul:Orb of Annulment": 0.12, "regal:Regal Orb": 0.0021, "alch:Orb of Alchemy": 0.0018,
  "ire:Diluted Liquid Ire": 0.0015, "guilt:Diluted Liquid Guilt": 0.0034, "greed:Diluted Liquid Greed": 0.0075, "paranoia:Liquid Paranoia": 0.0221, "envy:Liquid Envy": 0.0216,
  "disgust:Liquid Disgust": 0.0675, "despair:Liquid Despair": 0.217, "fear:Concentrated Liquid Fear": 0.702, "suffering:Concentrated Liquid Suffering": 2.1, "isolation:Concentrated Liquid Isolation": 6.79,
  "simulacrum-splinter:Simulacrum Splinter": 0.03, "simulacrum:Simulacrum": 9.7,
};
export const overview = ({ category }: { category: string }): Overview => {
  if (category !== "Currency") return {};
  const all = Object.entries(PRICES).map(([key, price]) => ({ id: key.split(":")[0]!, name: key.split(":")[1]!, price }));
  return {
    items: all.map(({ id, name }) => ({ id, name, detailsId: name.toLowerCase().replace(/ /g, "-") })),
    lines: all.map(({ id, price }, place) => ({ id, primaryValue: price, volumePrimaryValue: 4.8, sparkline: { totalChange: place % 2 ? -12.4 : 12.4, data: WEEK.map((change) => (place % 2 ? -change : change)) } })),
  };
};
/** Each currency has its own price, as in the game. */
export const pairs = ({ id }: { id: string }) => {
  const price = Object.entries(PRICES).find(([key]) => key.split(":")[1]!.toLowerCase().replace(/ /g, "-") === id || key.startsWith(`${id}:`))?.[1] ?? 0;
  const rates = { exalted: 150, chaos: 26.1 };
  const pair = (unit: string, rate: number, volumePrimaryValue: number) => ({ id: unit, rate, volumePrimaryValue, history: WEEK.map((change, day) => ({ timestamp: `2026-12-${24 - day}`, rate: rate * (1 - change / 200) })) });
  return { core: { primary: "divine", rates }, pairs: [pair("chaos", price * rates.chaos, 40), pair("divine", price * 1.04, 22), pair("exalted", price * rates.exalted * 0.97, 9)] };
};
export const uniques = ({ category }: { category: string }) => ({
  core: { primary: "divine", rates: { exalted: 150 } },
  lines: category !== "UniqueAccessories" ? [] : [{ name: "Headhunter", baseType: "Heavy Belt", detailsId: "headhunter-heavy-belt", primaryValue: 348, listingCount: 238, sparkLine: { totalChange: 9.9, data: [0, 2, 1, 4, 6, 8, 9.9] } }],
});

const SELLERS = ["Oswald", "MistyRain", "Kiwi_Bow", "Tarn", "Farrow"];
const account = (place: number) => ({ name: `${SELLERS[place % SELLERS.length]}#1234`, lastCharacterName: SELLERS[place % SELLERS.length] });
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const wantOf = (query?: { query?: { want?: string[] } }) => query?.query?.want?.[0] ?? "divine";
const DEMO_IDS = new Map(Object.keys(PRICES).map((key) => [key.split(":")[1]!.toLowerCase().replace(/ /g, "-"), PRICES[key]!]));
export const exchange = ({ query }: { query?: { query?: { want?: string[] } } } = {}) => ({
  total: 562,
  result: SELLERS.map((_, place) => ({
    id: `offer${place}`,
    listing: { indexed: minutesAgo(33 * (place + 1)), account: account(place), offers: [{ exchange: { currency: "exalted", amount: Math.round((DEMO_IDS.get(wantOf(query)) ?? 1) * (148 + 2 * place) * 100) / 100 }, item: { currency: wantOf(query), amount: 1, stock: 3 + 7 * place } }] },
  })),
});

export const search = () => ({ id: "demo", total: 1234, result: Array.from({ length: 30 }, (_, place) => `offer${place}`) });
const AMOUNTS = [1, 1, 2, 3, 3, 5, 8, 10, 15, 20];
export const offers = ({ ids }: { ids: string[] }) => ids.map((id, place) => ({
  id,
  listing: { price: { amount: AMOUNTS[place] ?? 25, currency: place < 7 ? "exalted" : "divine" }, account: account(place), indexed: minutesAgo(47 * (place + 1)) },
  item: {
    ilvl: 80, name: ["Eagle Core", "Storm Bolt", "Dread Thirst"][place % 3], typeLine: "Siege Crossbow",
    properties: [["[Crossbow]"], ["[Quality]", "+20%"], ["[Physical] Damage", "48-191"], ["Attacks per Second", "1.65"]].map(([name, value]) => ({ name, values: value ? [[value, 1]] : [] })),
    implicitMods: ["Grenade Skills have +1 Cooldown Use"],
    explicitMods: [["Adds 18 to 31 [Physical] Damage", "P3"], ["Leeches 5.49% of [Physical] Damage as Mana", "S4"], ["Gain 35 Mana per enemy killed", "S2"], ["+30% to [Fire] Resistance", `S${(place % 6) + 1}`]].map(([description, tier]) => ({ description, mods: [{ tier }] })),
  },
}));
