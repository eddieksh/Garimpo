// The shortcuts as the options show them, and what is wrong with a key.

import { t } from "../i18n/i18n";
import { NO_BINDING, type Binding, type ShortcutId } from "./keys";
import type { Settings } from "./settings";

const say = (text: string) => text;

export interface Shortcut {
  id: ShortcutId;
  name: string;
  help: string;
  /** Held, not pressed: one key alone, which others can use too. */
  hold?: boolean;
  /** It can do without a key. */
  optional?: boolean;
}
export interface ShortcutGroup {
  title: string;
  shortcuts: Shortcut[];
}

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: say("The item under the mouse"),
    shortcuts: [
      { id: "modCheck", name: say("Mod check"), help: say("Copies the hovered item and shows the overlay.") },
      { id: "modCheckSticky", optional: true, name: say("Mod check (stays open)"), help: say("Same, but the overlay stays open when the mouse moves away: no key to hold.") },
      { id: "tradeSearch", optional: true, name: say("Price check"), help: say("Copies the hovered item and shows the price check in the overlay: tick what to search, then open it on the trade site.") },
      { id: "tradeSite", optional: true, name: say("Search on the trade site"), help: say("Copies the hovered item and opens its search straight on the official trade site, in your browser, with the price check's usual ticks.") },
      { id: "compare", optional: true, name: say("Compare with my gear"), help: say("Copies the hovered item and compares it with the one you saved as yours (\"This is my gear\" on an item). Not set by default: the Compare button on the item does the same.") },
      { id: "advancedCrafting", optional: true, name: say("Advanced Crafting"), help: say("Copies the hovered item and opens every crafting method on it, simulated: nothing is crafted in the game. Not set by default: the hammer button on the item and the price check does the same.") },
      { id: "advancedTrading", optional: true, name: say("Advanced Trading"), help: say("Copies the hovered item and opens every filter of the trade site, filled from it; with no item under the cursor, an empty search. Nothing is searched until you press Search. Not set by default: the button in the price check does the same.") },
    ],
  },
  {
    title: say("On screen"),
    shortcuts: [
      { id: "screenRead", optional: true, name: say("Read the screen (experimental)"), help: say("For what can't be copied: the tiers of the Well of Souls' options, the prices of the Runeshape tome's runes. With the game's currency exchange open: its Market Ratio, for Craft profit. Nothing is sent to the game. Turn it on or off in Options → Experimental.") },
      { id: "keepOpen", hold: true, name: say("Keep overlay open (hold)"), help: say("Hold it, or the mod check key, while moving the mouse away.") },
      { id: "closeOverlay", name: say("Close overlay"), help: say("Only active while the overlay is shown.") },
    ],
  },
  {
    title: say("Deal hunter"),
    shortcuts: [
      { id: "buyOffer", optional: true, name: say("Deal hunter: travel to the offer"), help: say("Only while an offer is on screen: one press travels once to its seller's hideout. You buy the item yourself.") },
      { id: "dismissOffer", optional: true, name: say("Deal hunter: put the offer away"), help: say("Only while an offer is on screen.") },
    ],
  },
  {
    title: "Garimpo",
    shortcuts: [
      { id: "showWindow", optional: true, name: say("Open the Garimpo window"), help: say("Works anywhere, even outside the game, and the key keeps working in other apps and in the game. Not set by default.") },
      { id: "notepad", optional: true, name: say("Notepad"), help: say("Open saved texts and regex rules. Not set by default.") },
    ],
  },
];
/** In the section of the chat commands, with the warning about them. */
export const CHAT_SHORTCUTS: ShortcutGroup[] = [
  {
    title: "",
    shortcuts: [{ id: "hideout", optional: true, name: say("Go to hideout (/hideout)"), help: say("Types /hideout in the game's chat and sends it. If Exiled Exchange also sends /hideout with this key, keep only one of them.") }],
  },
];
const ALL = [...SHORTCUTS, ...CHAT_SHORTCUTS].flatMap(({ shortcuts }) => shortcuts);

export const SLOTS = ["shortcuts", "altShortcuts"] as const;
export type Slot = (typeof SLOTS)[number];
type Keys = Pick<Settings, Slot>;
export const keyOf = (settings: Keys, slot: Slot, id: ShortcutId): Binding => settings[slot]?.[id] ?? NO_BINDING;

/** Escape puts the offer on screen away, and closes the overlay at the next press. */
const TOGETHER: ShortcutId[] = ["closeOverlay", "dismissOffer"];

/** The shortcut that has this key already, be it the same one by its other key. */
export function takenBy(settings: Keys, slot: Slot, { id, hold }: Shortcut, key: Binding): Shortcut | undefined {
  if (hold || !key.code) return undefined;
  return ALL.find((other) => {
    if (other.hold || (other.id !== id && TOGETHER.includes(id) && TOGETHER.includes(other.id))) return false;
    return SLOTS.some((its) => (other.id !== id || its !== slot) && keyOf(settings, its, other.id).label === key.label);
  });
}

/** What Windows does with Ctrl and these: the game's chat needs them, and so do other tools. */
const WINDOWS = new Map([["KeyC", say("copy")], ["KeyV", say("paste")], ["KeyX", say("cut")], ["KeyA", say("select all")], ["KeyZ", say("undo")], ["KeyY", say("redo")]]);
/** Garimpo takes their key from everything else while the game is in front. */
const TAKES_KEY: ShortcutId[] = ["modCheck", "modCheckSticky", "tradeSearch", "tradeSite", "compare"];

function warning(id: ShortcutId, { code, label: key, modifiers }: Binding): string {
  const only = (...names: string[]) => modifiers.length === names.length && modifiers.every((held) => names.includes(held));
  const action = only("Ctrl") && WINDOWS.get(code);
  if (action)
    return t("{key} is Windows' own \"{action}\" shortcut: while the game is in front, Garimpo would take it from the game chat and from other tools (Exiled Exchange pastes its chat commands, like /hideout, with Ctrl + V). Pick another key.", { key, action: t(action) });
  if (only("Ctrl", "Alt") && code === "KeyC") return t("{key} is the game's own item copy, which Garimpo sends itself. Pick another key.", { key });
  if (modifiers.length || !TAKES_KEY.includes(id)) return "";
  const known = code === "F5" ? t(" Exiled Exchange uses F5 to go to your hideout.") : "";
  return t("While the game is in front, {key} is kept for this shortcut: the game and other tools (Exiled Exchange…) no longer receive it. GGG's rules allow one action in the game per key press, and this one already copies the item. Add Ctrl, Alt or Shift to avoid that.{known}", { key, known });
}

/** What the user should know of the keys of a shortcut. */
export function warnings(settings: Keys, { id, hold }: Shortcut): string[] {
  if (hold) return [];
  const keys = SLOTS.map((slot) => keyOf(settings, slot, id)).filter(({ code }) => code && !code.startsWith("Mouse"));
  return [...new Set(keys.map((key) => warning(id, key)).filter(Boolean))];
}
