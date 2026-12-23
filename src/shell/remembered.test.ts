import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());
/** As after a restart. */
async function start(storage: object) {
  vi.stubGlobal("localStorage", storage);
  vi.resetModules();
  return (await import("./remembered")).remembered;
}

it("is there after a restart, unless it is of another type", async () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) };
  const before = await start(storage);
  before("maps.search", "").value = "life";
  before("items.onlyRuled", false).value = true;
  const after = await start(storage);
  expect([after("maps.search", "").value, after("items.onlyRuled", false).value, after("items.onlyRuled", "none").value, after("other", "x").value]).toEqual(["life", true, "none", "x"]);
});
it("starts anew from what can't be read", async () => {
  for (const text of [null, "", "{", "5", "[]", '{"view":3}', '{"spot":{"section":"a"}}']) expect((await start({ getItem: () => text }))("a", "x").value).toBe("x");
});
it("works without a storage", async () => {
  const blocked = () => { throw new Error("blocked"); };
  const value = (await start({ getItem: blocked, setItem: blocked }))("a", "x");
  value.value = "y";
  expect(value.value).toBe("y");
});
