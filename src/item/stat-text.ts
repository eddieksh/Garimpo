// A stat's sentence without its numbers, so that "+36(33-41) to maximum Life" on an item and
// "+(33-41) to maximum Life" in the game data are the same stat.

const VALUE = String.raw`\d+(?:\.\d+)?`;
/** 5 · -5 · (3-8) · 5(3-8) · 3-8 */
const NUMBER = new RegExp(String.raw`[+-]?(?:\(${VALUE}(?:[-–—][+-]?${VALUE})?\)|${VALUE}(?:[-–—][+-]?${VALUE})?)(?:\([^)]*\))?`, "g");

/** The trade site writes its own stats with "#" already: "+#% total to Fire Resistance". */
export const statKey = (text: string) => text.toLowerCase().replace(NUMBER, "#").replace(/[+-]#/g, "#").replace(/\s+/g, " ").trim();

/** The game's own plural for a class of the data ("Staff" is copied as "Staves"). */
const COPIED_AS: Record<string, string> = {
  Map: "Waystones", Jewel: "Jewels", TowerAugmentation: "Tablet", AssassinCoin: "Coins",
  LifeFlask: "Life Flasks", ManaFlask: "Mana Flasks", UtilityFlask: "Charms",
  Staff: "Staves", Warstaff: "Quarterstaves", TrapTool: "Traps", Focus: "Foci",
  TowerShield: "Shields", CrestShield: "Shields", Targe: "Shields", Buckler: "Bucklers",
  "Body Armour": "Body Armours", Gloves: "Gloves", Boots: "Boots",
};
export const classLabel = (dataClass: string) => COPIED_AS[dataClass] ?? `${dataClass}s`;
