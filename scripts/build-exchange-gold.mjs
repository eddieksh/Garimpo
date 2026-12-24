// The gold the game's currency exchange takes for one of each thing received, from poe2db's copy of the game's own table.
// node scripts/build-exchange-gold.mjs
import { writeFileSync } from "node:fs";

const SOURCE = "https://poe2db.tw/us/Currency_Exchange";
const answer = await fetch(SOURCE, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) });
if (!answer.ok) throw new Error(`${SOURCE}: ${answer.status}`);
const page = (await answer.text()).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, "");
const text = page.replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div)[^>]*>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&");
const gold = {};
for (const line of text.split("\n")) {
  const [, name, amount] = /^\s*(\S.*?)\s+(\d+)\s*$/.exec(line.replace(/\s+/g, " ")) ?? [];
  if (name && !name.startsWith("/")) gold[name] = Number(amount);
}
if (gold["Divine Orb"] !== 800 || Object.keys(gold).length < 500) throw new Error("The page isn't as it was: read it again before trusting this.");
const sorted = Object.fromEntries(Object.entries(gold).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync("src/data/exchange-gold.json", `${JSON.stringify({ source: SOURCE, snapshot: new Date().toISOString().slice(0, 10), gold: sorted })}\n`);
console.log(`${Object.keys(gold).length} things`);
