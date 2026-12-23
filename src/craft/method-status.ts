// Whether a method works on an item, why not, and what it would do.

import { boneFor, omensFor, reforgeMaterials } from "./currencies";
import { applyCurrency, type CurrencyOutcome } from "./currency-rules";
import type { CraftContext } from "./craft-item";
import { INSTILLING_EMOTIONS, isRavenTouched } from "./instilling";
import { RUNEFORGING, isForMagic, omenTargets, type CraftEngine, type CraftMethod } from "./methods";
import { utilityPreview, type UtilityPreview } from "./utility-crafting";

export interface MethodStatus {
  /** maybe: the copy doesn't tell. info: there is nothing to use. */
  state: "yes" | "maybe" | "no" | "info";
  reason?: string;
  outcome?: CurrencyOutcome;
  preview?: UtilityPreview;
}

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;
const no = (reason: string | undefined, more: Partial<MethodStatus> = {}): MethodStatus => ({ ...more, state: "no", reason });
const NOT_FOR_GEMS = say("This is for equipment, not for gems.");

type By<K extends CraftEngine["by"]> = Extract<CraftEngine, { by: K }>;

export function methodStatus(method: CraftMethod, context: CraftContext): MethodStatus {
  const { engine } = method;
  if (engine.by === "none") return { state: "info", reason: engine.why };
  if (context.blocked) return no(context.blocked);
  const { item } = context;
  if (item.gem) {
    if (engine.by === "currency" && engine.currency === "vaal" && !item.corrupted)
      return { state: "info", reason: say("A Vaal Orb can corrupt a gem too, but its results on gems aren't in Garimpo's data: it can't be simulated.") };
    if (engine.by === "instilling" || engine.by === "runeforging" || method.family === "catalysts") return no(NOT_FOR_GEMS);
  }
  switch (engine.by) {
    case "instilling": return instilling(context);
    case "utility": return utility(method.name, context);
    case "runeforging": return anvil(engine, context);
  }
  if (!context.possible) return no(item.gem ? say("A gem has no prefixes or suffixes: only the gem methods apply.") : say("Unknown base type."));
  switch (engine.by) {
    case "omen": return omen(method, engine, context);
    case "guaranteed": return guaranteed(method.name, engine, context);
    case "currency": return currency(method.name, engine, context);
  }
}

/** The game's text speaks of amulets, and of Raven-Touched items. */
function instilling({ item, itemClass }: CraftContext): MethodStatus {
  if (itemClass !== "Amulet" && !isRavenTouched(item)) return no(say("Only amulets can be instilled, and Raven-Touched items: this copy doesn't say it is one."));
  if (!item.corrupted && !item.mirrored && !item.sanctified && !item.unidentified) return { state: "yes" };
  return { state: "maybe", reason: say("Not established: Garimpo found no official text saying whether a Corrupted, Mirrored, Sanctified or unidentified item can still be instilled. The simulation lets you try it: check in the game before spending anything.") };
}

function utility(name: string, { item, itemClass, assumptions, baseName }: CraftContext): MethodStatus {
  const preview = utilityPreview(item, itemClass, name, assumptions, baseName ?? item.baseType);
  if (preview.eligible === false) return no(preview.limit, { preview });
  return { state: preview.eligible ? "yes" : "maybe", preview };
}

function anvil({ material }: By<"runeforging">, context: CraftContext): MethodStatus {
  const status = utility(RUNEFORGING, context);
  const recipe = status.preview?.materials;
  if (!material || status.state === "no" || recipe?.some(({ name }) => name === material)) return status;
  return no(recipe ? say("The verified recipe for this base doesn't use this material.") : say("No verified recipe for this item uses this material."));
}

function omen(method: CraftMethod, { currencies }: By<"omen">, context: CraftContext): MethodStatus {
  if (!currencies.some((id) => omensFor(id, context.itemClass).some(({ name }) => name === method.name))) return no(say("This omen has no effect on this item type."));
  const active = { ...context, currency: { ...context.currency, omens: [...(context.currency.omens ?? []), method.name] } };
  if (omenTargets(method, context.data).some((target) => methodStatus(target, active).state === "yes")) return { state: "yes" };
  return no(say("None of the methods this omen changes can be used on the item as it is now."));
}

function guaranteed(name: string, { currency: id, essence }: By<"guaranteed">, context: CraftContext): MethodStatus {
  const { item, itemClass = "" } = context;
  const { baseName } = context.possible!;
  const outcome = applyCurrency(item, context.possible!, id, "normal", { ...context.currency, essences: [essence] });
  if (!outcome.error) return { state: outcome.essences ? "yes" : "maybe", outcome };
  if (!essence.targets.some(({ classes, bases }) => classes.includes(itemClass) && (bases?.includes(baseName) ?? true))) {
    const instils = INSTILLING_EMOTIONS.includes(name) && instilling(context).state !== "no";
    return no(instils ? say("Alone, it only changes jewels. On this item, three emotions instil a passive skill: see Instilling.") : say("It has no modifier for this item type."), { outcome });
  }
  // The rules speak of all the essences at once; here it is one, for items of one rarity.
  const rarity = isForMagic(essence) ? "Magic" : "Rare";
  const untouchable = item.corrupted || item.sanctified || item.mirrored;
  return no(untouchable || item.rarity === rarity ? outcome.error : `Needs a ${rarity} item.`, { outcome });
}

function currency(name: string, { currency: id, grade }: By<"currency">, context: CraftContext): MethodStatus {
  if (id === "desecrate" && !name.endsWith(` ${boneFor(context.itemClass)?.name}`)) return no(say("This bone is for another item type."));
  if (id === "reforge" && !reforgeMaterials(context.itemClass)?.[grade]?.includes(name)) return no(say("This material is for another item type."));
  const outcome = applyCurrency(context.item, context.possible!, id, grade, context.currency);
  return outcome.error ? no(outcome.error, { outcome }) : { state: "yes", outcome };
}
