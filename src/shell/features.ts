// What Garimpo does: the help page has all of it, the item page what is done with an item.

import type { ShortcutId } from "../options/keys";
import type { Settings } from "../options/settings";
import type { IconName } from "../ui/icons";

export interface Feature {
  id: string;
  icon: IconName;
  name: string;
  /** In one line. */
  gist: string;
  /** {key} is the feature's shortcut, {keep} the one that keeps the overlay open. */
  more: string[];
  key?: ShortcutId;
  /** Only with this option on. */
  needs?: "screenRead" | "chatCommands";
}

const say = (text: string) => text;

export const FEATURES: { title: string; features: Feature[] }[] = [
  {
    title: say("Market"),
    features: [
      {
        id: "hunter", icon: "crosshair", name: say("Deal hunter"), key: "buyOffer",
        gist: say("Watches the trade site for what you choose, and tells you over the game when it is listed far below its price."),
        more: [
          say("Pick an item and the most you would pay, or how far below the market. It needs the trade site's login, in Options → Price check."),
          say("At an alert, {key} goes to the seller's hideout: one press, one travel. You buy it yourself."),
        ],
      },
      {
        id: "market", icon: "trending-up", name: say("Market"),
        gist: say("The league's prices and how they moved in 7 days."),
        more: [
          say("The star follows an item: Home shows how it moved since. The bell tells you once when it gets to a price you set."),
          say("Prices come from poe.ninja, which reads them about once an hour."),
        ],
      },
      {
        id: "profit", icon: "coins", name: say("Craft profit"),
        gist: say("What a craft costs against what its result sells for."),
        more: [
          say("Choose a recipe or make yours, and say how many tries you expect: the margin follows today's prices."),
        ],
      },
      {
        id: "demand", icon: "hammer", name: say("In demand"),
        gist: say("Which kinds of rare items leave the trade site fastest, and with which modifiers: what to craft to sell."),
        more: [
          say("Turn it on and leave Garimpo open. It follows offers just listed and looks at them again hours later, a few at a time, so your own searches always have room."),
          say("The site doesn't tell what was sold: an owner may also have taken an item back. Compare the kinds with one another, and check the price before crafting."),
        ],
      },
      {
        id: "price", icon: "coins", name: say("Price check"), key: "tradeSearch",
        gist: say("What the item under the mouse is asked for on the trade site."),
        more: [
          say("Hover an item and press {key}. The modifiers that matter most are ticked: change them, or their values, and search again."),
          say("Currency, runes, essences and the like show their price, its last 7 days and who sells them."),
        ],
      },
      {
        id: "site", icon: "globe", name: say("Trade site"), key: "tradeSite",
        gist: say("The same search, on the official site in your browser."),
        more: [],
      },
      {
        id: "trading", icon: "search", name: say("Advanced Trading"), key: "advancedTrading",
        gist: say("Every filter of the trade site, over the game."),
        more: [
          say("Open it from a price check, or with a key of its own: over an item it is filled in, and over nothing it is empty."),
          say("Type a filter or a modifier to find it. Unticked, it stays there without counting."),
          say("Nothing is asked of the site until you press Search. Save keeps the whole search under a name."),
        ],
      },
    ],
  },
  {
    title: say("Item"),
    features: [
      {
        id: "mods", icon: "search", name: say("Mod check"), key: "modCheck",
        gist: say("The tier of each modifier of an item, and what it can still get."),
        more: [
          say("Hover an item and press {key}. Click a currency in the bar to see what it would add or take away, and how likely."),
          say("Click a modifier to mark its tiers ★ good, ⚠ fair or ⛔ low: items show those colours from then on."),
        ],
      },
      {
        id: "craft", icon: "hammer", name: say("Advanced Crafting"), key: "advancedCrafting",
        gist: say("Try a craft on a copy of the item, step by step, with its cost. Nothing is done in the game."),
        more: [
          say("Open it with the hammer on an item. ✓ works on it as it is, ✗ doesn't and says why, ? depends on what the copy doesn't tell."),
          say("Pick a method and the result you hope for: the item changes, and the next step starts from there. Undo takes the last one back."),
          say("Save keeps the item and its steps under a name, to go on another day."),
          say("Where the odds or the rules aren't known, it says so rather than guess."),
        ],
      },
      {
        id: "ground", icon: "eye", name: say("Screen read"), key: "screenRead", needs: "screenRead",
        gist: say("The value of what is on the ground, beside its name."),
        more: [
          say("Press Alt, the game's own key that shows the names, or {key}. “min.” is the lowest price asked, “≈” an estimate. An unidentified unique is priced as others sell theirs, unidentified."),
          say("The same key reads the Runeshape tome's rewards, and the options of the Well of Souls once its item was checked."),
          say("One press reads the screen once, with Windows' own reader: the game must be in English, and a line can be missed."),
        ],
      },
    ],
  },
  {
    title: say("In the game"),
    features: [
      {
        id: "maps", icon: "map", name: say("Map check"), key: "modCheck",
        gist: say("Whether your build can run a waystone or a tablet."),
        more: [
          say("Press {key} over one, and mark its modifiers: ⛔ can't run, ⚠ dangerous, ★ wanted. The next ones say it at a glance."),
          say("The Maps page counts your maps, times and deaths, and gives a search to paste in the stash that leaves the bad ones out."),
        ],
      },
      {
        id: "wealth", icon: "vault", name: say("Wealth"),
        gist: say("What your currency is worth, over time."),
        more: [
          say("Open the currency tab in the game and read it: the last 200 readings of each league stay on this computer."),
          say("Send /played types it once in the chat and brings the answer here, if you stay in the game meanwhile."),
        ],
      },
      {
        id: "notes", icon: "notebook-pen", name: say("Notepad"), key: "notepad",
        gist: say("Texts, lists and tasks, that can stay over the game."),
        more: [
          say("Everything is saved as you type, on this computer. Copy gives a text back exactly, for a regex."),
          say("A note on the screen lets the clicks through. With this window in use you can drag it, resize it, close it, or double-click it to edit it."),
        ],
      },
      {
        id: "hideout", icon: "house", name: say("Go to hideout"), key: "hideout", needs: "chatCommands",
        gist: say("One press types /hideout in the chat."),
        more: [],
      },
    ],
  },
  {
    title: "Garimpo",
    features: [
      {
        id: "overlay", icon: "panels-top-left", name: say("The overlay"), key: "closeOverlay",
        gist: say("What the checks show over the game."),
        more: [
          say("It goes when you click beside it, move the mouse away, press {key} or leave the game. {keep} held keeps it."),
          say("The pin makes it stay: it can then be moved, and resized by its edges."),
        ],
      },
      {
        id: "profiles", icon: "user", name: say("Build profiles"),
        gist: say("One for each character, with its own marks for items and maps."),
        more: [
          say("Options → Backup saves them to a file, alone or with everything else. The trade site's login stays out unless you ask for it."),
        ],
      },
    ],
  },
];

/** Those there are with these options. */
export const featuresOf = (settings: Settings | null) =>
  FEATURES.map(({ title, features }) => ({ title, features: features.filter(({ needs }) => !needs || settings?.[needs]) }));
