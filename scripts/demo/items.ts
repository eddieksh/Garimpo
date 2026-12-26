// The items to show: those copied from the game for the tests, and a few written here.

const COPIED = import.meta.glob<string>("../../src/item/fixtures/*.txt", { query: "?raw", import: "default", eager: true });
const PART = "\n--------\n";
const item = (kind: string, name: string, ...parts: string[]) => [`Item Class: ${kind}\nRarity: Rare\n${name}`, ...parts].join(PART);

const DAGGER = `{ Prefix Modifier "Serrated" (Tier: 7) — Damage, Physical, Attack }
53(50-64)% increased Physical Damage
{ Prefix Modifier "Champion's" (Tier: 4) — Damage, Physical, Attack }
53(45-54)% increased Physical Damage
+120(98-123) to Accuracy Rating
{ Suffix Modifier "of Shining" (Tier: 3) — Attack }
+10(10-20) to Accuracy Rating
5% increased Light Radius`;
const AMULET = `{ Prefix Modifier "Virile" (Tier: 3) — Life }
+92(85-99) to maximum Life`;
const WRITTEN: Record<string, string> = {
  "made-jewel": item("Jewels", "Dusk Shard\nEmerald", "Item Level: 80", `{ Prefix Modifier "Fletcher's" (Tier: 1) — Damage, Attack }
12(6-16)% increased Damage with Bows
{ Suffix Modifier "of Haste" (Tier: 1) — Attack, Speed }
3(2-4)% increased Attack Speed`),
  "made-dagger": item("Daggers", "Viper Stinger\nCharged Dirk", "Quality: +10% (augmented)", "Item Level: 60", DAGGER),
  "made-dagger-full": item("Daggers", "Viper Stinger\nCharged Dirk", "Item Level: 60", `${DAGGER}
{ Suffix Modifier "of Ease" (Tier: 5) — Attack, Speed }
9(8-10)% increased Attack Speed
{ Suffix Modifier "of Menace" (Tier: 6) — Attack, Critical }
12(10-14)% increased Critical Hit Chance`),
  "made-amulet": item("Amulets", "Dusk Charm\nGold Amulet", "Item Level: 80", "{ Implicit Modifier }\n14(12-20)% increased Rarity of Items found", `${AMULET}
{ Suffix Modifier "of the Furnace" (Tier: 6) — Elemental, Fire, Resistance }
+17(16-20)% to Fire Resistance`),
  "made-amulet-instilled": item("Amulets", "Dusk Charm\nGold Amulet", "Item Level: 80", "Allocates Succour (enchant)", AMULET),
  "made-belt-unidentified": ["Item Class: Belts\nRarity: Unique\nHeavy Belt", "Item Level: 80", "Unidentified"].join(PART),
  "made-gem": ["Item Class: Skill Gems\nRarity: Gem\nRepulsion", "Level: 13\nQuality: +5%", "Sockets: G G G"].join(PART),
};

export function itemText(name: string): string {
  const text = WRITTEN[name] ?? COPIED[`../../src/item/fixtures/${name}.txt`];
  if (!text) throw new Error(`no item is called ${name}`);
  return text;
}
