import { expect, it } from "vitest";
import { renameOldKeys } from "./old-keys";

function store(start: Record<string, string>, room = Infinity) {
  const data = new Map(Object.entries(start));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem(key: string, value: string) {
      if (key.length > room) throw new Error("QuotaExceededError");
      data.set(key, value);
    },
  };
}

it("what was remembered is found under its new name", () => {
  const s = store({ "lazypoe2-wealth-v2": "points", "lazypoe2.theme": "minimal", "lazypoe2.modData": "big", other: "x" });
  renameOldKeys(s);
  expect(Object.fromEntries(s.data)).toEqual({ "garimpo.wealth2": "points", "garimpo.theme": "minimal", other: "x" });
});
it("never over something newer", () => {
  const s = store({ "lazypoe2-prices": "old", "garimpo.prices": "new" });
  renameOldKeys(s);
  expect(Object.fromEntries(s.data)).toEqual({ "garimpo.prices": "new" });
});
it("nothing is lost when it can't be written", () => {
  const s = store({ "lazypoe2-uniques": "kept" }, 0);
  s.setItem = (key, value) => { if (key.startsWith("garimpo")) throw new Error("full"); s.data.set(key, value); };
  renameOldKeys(s);
  expect(Object.fromEntries(s.data)).toEqual({ "lazypoe2-uniques": "kept" });
});
