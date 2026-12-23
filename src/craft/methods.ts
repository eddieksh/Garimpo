// Every way to craft there is, by family: what the game's exchange lists, and what the rules here know
// besides. Whether one works on an item is in method-status.ts.

import catalogue from "../data/crafting-catalogue.json";
import runeforging from "../data/runeforging.json";
import type { EssenceDef, ModData } from "../item/possible-mods";
import {
  CURRENCIES, LEGACY_OMENS, OMENS_BY_CURRENCY, QUALITY_CLASSES, REFORGE_MATERIALS, omensFor, type CurrencyId, type Grade,
} from "./currencies";
import { INSTIL_PASSIVES } from "./instilling";
import { SPECIALISED_CURRENCIES } from "./specialised-crafting";
import { thaumaturgicFluxes, utilityData } from "./utility-crafting";

export interface CatalogueEntry {
  name: string;
  /** Its page of the exchange; none: only the game's data has it. */
  category?: string;
  description?: string;
  directions?: string;
}
export const CATALOGUE = catalogue as { version: string; source: string; snapshot: string; entries: CatalogueEntry[] };

/** As shown, from top to bottom. */
export const CRAFT_FAMILIES = [
  { id: "orbs", name: "Basic orbs" },
  { id: "omens", name: "Omens" },
  { id: "essences", name: "Essences" },
  { id: "desecration", name: "Desecration (abyssal bones)" },
  { id: "reforging", name: "Reforging (Forgemarks, Bloodvials)" },
  { id: "instilling", name: "Instilling (amulets)" },
  { id: "emotions", name: "Liquid Emotions" },
  { id: "alloys", name: "Alloys" },
  { id: "flux", name: "Fluxes" },
  { id: "runeforging", name: "Verisium Runeforging" },
  { id: "quality", name: "Quality" },
  { id: "catalysts", name: "Catalysts" },
  { id: "sockets", name: "Sockets" },
  { id: "runes", name: "Runes" },
  { id: "soulcores", name: "Soul Cores" },
  { id: "idols", name: "Idols" },
  { id: "augments", name: "Other augments" },
  { id: "corruption", name: "Corruption" },
  { id: "gems", name: "Gems" },
  { id: "special", name: "Copy, preview and extraction" },
  { id: "other", name: "Not used on an item: access, progress and encounters" },
  { id: "removed", name: "Removed from the game" },
] as const;
export type CraftFamilyId = (typeof CRAFT_FAMILIES)[number]["id"];

/** Which rules tell what a method does. */
export type CraftEngine =
  | { by: "currency"; currency: CurrencyId; grade: Grade }
  | { by: "guaranteed"; currency: "essence" | "alloy" | "emotion"; essence: EssenceDef }
  /** It changes what these do. */
  | { by: "omen"; currencies: CurrencyId[] }
  | { by: "utility" }
  | { by: "instilling" }
  /** `material`: with it only, of all the anvil's recipes. */
  | { by: "runeforging"; material?: string }
  | { by: "none"; why: string };

export interface CraftMethod {
  /** In English, as in the game. No two have the same. */
  name: string;
  family: CraftFamilyId;
  engine: CraftEngine;
  effect: string;
  directions?: string;
  category?: string;
}

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;

export const RUNEFORGING = "Verisium Runeforging";
export const INSTILLING = say("Instilling");

const nothing = (why: string): CraftEngine => ({ by: "none", why });
const NOT_FOR_ITEMS = nothing(say("This isn't used on an item: shown for completeness, with nothing to simulate."));
const NO_RULE = nothing(say("Garimpo has no verified rule for this method: only the game's own text is shown."));
const GONE = nothing(say("No longer obtainable: GGG removed it. An old copy may still exist, but it isn't offered as a current method."));

type Place = [family: CraftFamilyId, engine: CraftEngine];

// ---- What the rules know

function* orbs(): Iterable<[string, Place]> {
  const families = ["essence", "alloy", "emotion", "desecrate", "reforge"];
  for (const { id, name, grades = [{ id: "normal" as const, label: "Normal" }] } of CURRENCIES) {
    if (families.includes(id)) continue;
    const family = id === "vaal" ? "corruption" : id in QUALITY_CLASSES ? "quality" : "orbs";
    for (const grade of grades) yield [grade.id === "normal" ? name : `${grade.label} ${name}`, [family, { by: "currency", currency: id, grade: grade.id }]];
  }
}

function* guaranteed(essences: EssenceDef[]): Iterable<[string, Place]> {
  const families = { essence: "essences", alloy: "alloys", emotion: "emotions" } as const;
  for (const essence of essences) {
    const currency = essence.category ?? "essence";
    yield [essence.name, [families[currency], { by: "guaranteed", currency, essence }]];
  }
}

/** `exists`: not every bone comes in every grade. */
function* bones(exists: (name: string) => boolean): Iterable<[string, Place]> {
  for (const { id, label } of CURRENCIES.find((currency) => currency.id === "desecrate")!.grades!)
    for (const bone of ["Jawbone", "Rib", "Collarbone", "Cranium", "Vertebrae"]) {
      const name = `${label} ${bone}`;
      if (exists(name)) yield [name, ["desecration", { by: "currency", currency: "desecrate", grade: id }]];
    }
  yield ["Altered Collarbone", ["desecration", nothing(say("Its \"otherworldly modifiers\" and their chances aren't in Garimpo's data: its result can't be simulated."))]];
}

function* marks(): Iterable<[string, Place]> {
  for (const materials of Object.values(REFORGE_MATERIALS))
    for (const [grade, names] of Object.entries(materials)) for (const name of names) yield [name, ["reforging", { by: "currency", currency: "reforge", grade: grade as Grade }]];
}

function* omens(names: string[]): Iterable<[string, Place]> {
  const changes = Object.entries(OMENS_BY_CURRENCY) as [CurrencyId, string[]][];
  for (const name of names) {
    const currencies = changes.filter(([, list]) => list.includes(name.replace("Omen of ", ""))).map(([currency]) => currency);
    // GGG took the Omen of Recombination away in 0.5.0.
    if (LEGACY_OMENS.has(name) || name === "Omen of Recombination") yield [name, ["removed", GONE]];
    else if (currencies.length) yield [name, ["omens", { by: "omen", currencies }]];
    else if (name.startsWith("Omen of Chaotic "))
      yield [name, ["omens", nothing(say("It works on Waystones only and isn't simulated. Players report that patch 1.0 removed it; Garimpo couldn't confirm it from an official source."))]];
    else yield [name, ["other", NOT_FOR_ITEMS]];
  }
}

function* utilities(): Iterable<[string, Place]> {
  const by: CraftEngine = { by: "utility" };
  const all = (family: CraftFamilyId, ...names: string[]) => names.map((name): [string, Place] => [name, [family, by]]);
  yield* all("catalysts", ...utilityData.catalysts.map(({ name }) => name));
  for (const { name } of utilityData.augments) yield* all(/\bRune\b/.test(name) ? "runes" : name.startsWith("Soul Core") ? "soulcores" : /\bIdol\b/.test(name) ? "idols" : "augments", name);
  yield* all("corruption", ...SPECIALISED_CURRENCIES, "Ancient Infuser");
  yield* all("special", "Mirror of Kalandra", "Hinekora's Lock", "Orb of Extraction");
  yield* all("flux", ...[...SPECIALISED_CURRENCIES].filter((name) => name.endsWith(" Flux")), "Perfect Flux");
  yield* all("gems", ...thaumaturgicFluxes, "Crystallised Corruption", "Gemcutter's Prism", "Lesser Jeweller's Orb", "Greater Jeweller's Orb", "Perfect Jeweller's Orb");
  yield* all("quality", ...["Armourer's", "Blacksmith's", "Arcanist's", "Catalysing"].map((kind) => `Vaal ${kind} Infuser`));
  yield* all("sockets", "Artificer's Orb");
}

function* benches(): Iterable<[string, Place]> {
  yield [RUNEFORGING, ["runeforging", { by: "runeforging" }]];
  yield [INSTILLING, ["instilling", { by: "instilling" }]];
  for (const { materials } of runeforging.recipes) for (const { name } of materials) yield [name, ["runeforging", { by: "runeforging", material: name }]];
}

/** Listed by the exchange, and no rule knows it. */
function placeOf({ name, category = "" }: CatalogueEntry): Place {
  const augments: Record<string, CraftFamilyId> = { Runes: "runes", SoulCores: "soulcores", Idols: "idols" };
  if (augments[category]) return [augments[category], NO_RULE];
  if (category === "LineageSupportGems") return ["gems", nothing(say("A support gem, socketed into a skill gem in the game: it doesn't change the item shown here."))];
  if (category === "UncutGems") return ["gems", nothing(say("Used on its own to create or level a gem in the game: it doesn't change the item shown here."))];
  if (name.endsWith(" Shard")) return ["orbs", nothing(say("A shard isn't used on an item: a full stack turns into its orb."))];
  if (name === "Starlit Ore") return ["runeforging", NO_RULE];
  if (name === "Bloodstone of Sevira") return ["reforging", NO_RULE];
  return ["other", NOT_FOR_ITEMS];
}

// ---- The list

const NOT_IN_THE_GAME_DATA: Record<string, { description: string; directions?: string }> = {
  [RUNEFORGING]: { description: say("Transforms the equipment base at the Verisium Anvil.") },
  [INSTILLING]: {
    description: say("Three Liquid Emotions, placed in order, instil an amulet with a passive skill."),
    directions: say("Done at the Withered Willow in the game. A passive skill you have already allocated yourself doesn't count a second time."),
  },
};

function list(data: ModData): CraftMethod[] {
  const entries = new Map(CATALOGUE.entries.map((entry) => [entry.name, entry]));
  const exchange = data.exchange ?? {};
  // What comes later has the last word on a name.
  const known = new Map([
    ...orbs(), ...guaranteed(data.essences), ...bones((name) => entries.has(name) || name in exchange), ...marks(), ...omens(Object.keys(data.omens)), ...utilities(), ...benches(),
  ]);
  // The game's data may be newer than the catalogue.
  const newer = [...known.keys(), ...Object.keys(exchange).filter((name) => name.startsWith("Omen of "))];
  for (const name of newer) if (!entries.has(name)) entries.set(name, { name });
  const effects = new Map(utilityData.catalysts.map(({ name, effect }) => [name, effect]));
  return [...entries.values()].map((entry) => {
    const { name, category } = entry;
    const [family, engine] = known.get(name) ?? placeOf(entry);
    const { description, directions } = { ...NOT_IN_THE_GAME_DATA[name], ...entry };
    return { name, family, engine, effect: description ?? effects.get(name) ?? data.omens[name] ?? "", directions, category };
  });
}

/** Compared number by number: the family, the bench before its materials and what isn't simulated last,
 *  the orbs as in the overlay's bar, then from the weakest version to the strongest. */
function position({ name, family, engine }: CraftMethod): number[] {
  const strength = [/^(Lesser|Gnawed|Diluted) /, /./, /^(Greater|Preserved) /, /^(Perfect|Ancient) /];
  return [
    CRAFT_FAMILIES.findIndex(({ id }) => id === family),
    name === RUNEFORGING ? 0 : engine.by === "none" ? 2 : 1,
    engine.by === "currency" ? CURRENCIES.findIndex(({ id }) => id === engine.currency) : CURRENCIES.length,
    [0, 2, 3].find((n) => strength[n]!.test(name)) ?? 1,
  ];
}

const lists = new WeakMap<ModData, CraftMethod[]>();
export function craftMethods(data: ModData): CraftMethod[] {
  let methods = lists.get(data);
  if (!methods) {
    const placed = list(data).map((method) => ({ method, at: position(method) }));
    placed.sort((a, b) => a.at.map((n, i) => n - b.at[i]!).find((n) => n) ?? a.method.name.localeCompare(b.method.name, "en", { numeric: true }));
    methods = placed.map(({ method }) => method);
    lists.set(data, methods);
  }
  return methods;
}

// ---- About one of them

/** Those for Magic items turn them Rare: nothing is replaced, and no omen helps. */
export const isForMagic = ({ tier }: EssenceDef) => ["lesser", "normal", "greater"].includes(tier);

/** The currency omens would look at. */
function currencyOf({ engine }: CraftMethod): CurrencyId | undefined {
  if (engine.by === "currency") return engine.currency;
  return engine.by === "guaranteed" && !isForMagic(engine.essence) ? engine.currency : undefined;
}
export function methodOmens(method: CraftMethod, itemClass?: string) {
  const currency = currencyOf(method);
  return currency ? omensFor(currency, itemClass) : [];
}
/** What an omen changes. */
export function omenTargets({ engine }: CraftMethod, data: ModData): CraftMethod[] {
  if (engine.by !== "omen") return [];
  return craftMethods(data).filter((method) => engine.currencies.includes(currencyOf(method)!));
}

/** "unknown": the game's data doesn't say. */
export type ModSide = "prefix" | "suffix" | "unknown";
const KINDS: Record<keyof typeof REFORGE_MATERIALS, string> = {
  weapon: say("Weapons and quivers"), armour: say("Armour pieces"), belt: say("Belts"), amulet: say("Amulets"), ring: say("Rings"), jewel: say("Jewels"),
};
/** What it works on and what it gives there, as far as that is known without an item. */
export function methodTargets({ name, engine }: CraftMethod): { classes: string[]; bases?: string[]; text: string; side?: ModSide }[] {
  if (engine.by === "guaranteed") return engine.essence.targets.map(({ classes, bases, text, kind }) => ({ classes, bases, text, side: kind ?? "unknown" }));
  let texts: string[] = [];
  if (engine.by === "currency" && engine.currency === "reforge")
    texts = (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((kind) => REFORGE_MATERIALS[kind][engine.grade]?.includes(name)).map((kind) => KINDS[kind]);
  if (engine.by === "utility")
    texts = utilityData.augments.find((augment) => augment.name === name)?.effects.map(({ bonded, text }) => (bonded ? `Bonded — ${text}` : text)) ?? [];
  return texts.map((text) => ({ classes: [], text }));
}

/** Of the Verisium Anvil. */
export const anvilRecipes = (material?: string) => runeforging.recipes.filter(({ materials }) => !material || materials.some(({ name }) => name === material));

/** With all these words, in what is shown of it. */
export function searchMethods(methods: CraftMethod[], query: string, translate = (name: string) => name): CraftMethod[] {
  const words = query.toLowerCase().match(/\S+/g);
  if (!words) return methods;
  return methods.filter((method) => {
    const shown = [method.name, translate(method.name), CRAFT_FAMILIES.find(({ id }) => id === method.family)!.name, method.effect, ...methodTargets(method).map(({ text }) => text)];
    if (method.engine.by === "instilling") shown.push(...INSTIL_PASSIVES.map(({ name }) => name));
    const text = shown.join("\n").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
