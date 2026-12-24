import { describe, expect, it } from "vitest";
import { fetchBoundedBatches, hasListingPrice, instantBuyoutFromSearch, isOwnAccount, listingItem, plainText, sellerQuery, withPriceCurrency } from "./offers";
import { tripError } from "./listing";

it("says why a trip wasn't made, not that prices are missing", () => {
  expect(tripError("This item is in demand: press again to confirm.")).toBe("This item is in demand: press again to confirm.");
  expect(tripError("the trade site answered 502 Bad Gateway")).toBe("The trip wasn't made: the trade site answered 502 Bad Gateway");
  expect(tripError("wait:12")).toContain("12 s");
});

describe("listing item", () => {
  it("drops the trade site's markup", () => {
    expect(plainText("45% increased [Evasion|Evasion] Rating")).toBe("45% increased Evasion Rating");
    expect(plainText("[Physical] Damage")).toBe("Physical Damage");
  });

  it("reads a fetched item: properties, mods with their tiers, both mod shapes", () => {
    const item = listingItem({
      name: "Loath Hunger",
      typeLine: "Imperial Sword",
      ilvl: 81,
      properties: [
        { name: "[Sword|One Hand Sword]", values: [] },
        { name: "[Quality]", values: [["+12%", 1]] },
        { name: "[Physical] Damage", values: [["81-121", 1]] },
        { name: "Requires {0} or {1}", values: [["A", 0], ["B", 0]], displayMode: 3 },
      ],
      implicitMods: ["Rallies for 10% of Weapon Damage"],
      explicitMods: [
        { description: "45% increased [Evasion|Evasion] Rating", mods: [{ tier: "P6" }] },
        { description: "+36 to maximum Life", mods: [{}] },
      ],
      corrupted: true,
    })!;
    expect(item.name).toBe("Loath Hunger");
    expect(item.base).toBe("Imperial Sword");
    expect(item.properties).toEqual(["One Hand Sword", "Quality: +12%", "Physical Damage: 81-121", "Requires A or B"]);
    expect(item.sections).toEqual([
      { kind: "implicit", lines: [{ text: "Rallies for 10% of Weapon Damage" }] },
      { kind: "explicit", lines: [{ text: "45% increased Evasion Rating", tier: "P6" }, { text: "+36 to maximum Life" }] },
    ]);
    expect(item.corrupted).toBe(true);
  });
});

it("marks every result of an Instant Buyout search regardless of whisper availability",()=>{
 const query=JSON.stringify({query:{status:{option:"securable"}}});
 expect(instantBuyoutFromSearch(query)).toBe(true);
});
it("does not turn missing whispers or missing search context into an Instant claim",()=>{
 expect(instantBuyoutFromSearch(JSON.stringify({query:{status:{option:"online"}}}))).toBeUndefined();
 expect(instantBuyoutFromSearch(JSON.stringify({query:{status:{option:"any"}}}))).toBeUndefined();
 expect(instantBuyoutFromSearch("{}")).toBeUndefined();
 expect(instantBuyoutFromSearch("bad json")).toBeUndefined();
});

it("does not present missing or invalid listing prices as zero",()=>{
 for(const row of [{},{listing:{}},{listing:{price:{amount:0,currency:"chaos"}}},{listing:{price:{amount:NaN,currency:"chaos"}}}])expect(hasListingPrice(row)).toBe(false);
 expect(hasListingPrice({listing:{price:{amount:1,currency:"chaos"}}})).toBe(true);
});
it("uses the verified server price option without removing stats or other filters",()=>{
 const q={query:{stats:[{type:"and",filters:[]}],filters:{misc_filters:{filters:{corrupted:{option:"false"}}}}},sort:{price:"asc"}};
 const result=withPriceCurrency(q,"exalted_divine") as any;
 expect(result.query.filters.trade_filters.filters.price.option).toBe("exalted_divine");
 expect(result.query.filters.misc_filters).toEqual(q.query.filters.misc_filters);
 expect((q.query.filters as any).trade_filters).toBeUndefined();
 expect(withPriceCurrency(q,"chance")).toBe(q); // Not advertised by the public server price filter.
});
it("asks for ten offers at a time, three times at most, and only while more are wanted", async () => {
  const times = async (wanted: number) => {
    let calls = 0;
    await fetchBoundedBatches(() => calls < wanted, async () => { calls++; });
    return calls;
  };
  expect(await Promise.all([0, 1, 9].map(times))).toEqual([0, 1, 3]);
});
it("keeps a search to one seller, with all else it asks", () => {
  const search = { query: { type: "Gold Ring", filters: { trade_filters: { filters: { price: { max: 5 } } } } }, sort: { price: "asc" } };
  expect(sellerQuery(search, "Name#1234")).toEqual({
    query: { type: "Gold Ring", filters: { trade_filters: { filters: { price: { max: 5 }, account: { input: "Name#1234" } } } } }, sort: { price: "asc" },
  });
  expect(search.query.filters.trade_filters.filters).toEqual({ price: { max: 5 } });
});
it("tells the user's own offers, with the account's number or without", () => {
  expect(["Name", " name#1234 ", "Name#1", "Nam", "", undefined].map((own) => isOwnAccount("Name#1234", own))).toEqual([true, true, false, false, false, false]);
});
