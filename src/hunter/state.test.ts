import { expect, it } from "vitest";
import type { WatchStatus } from "./service";
import { hunterState, LOGIN_REFUSED, type HunterFacts } from "./state";

const facts = (more: Partial<HunterFacts> = {}): HunterFacts => ({ enabled: true, login: true, ticked: 1, priced: 1, prices: true, statuses: [], ...more });
const is = (...states: WatchStatus["state"][]) => states.map((state) => ({ state, message: "" }));

it("says the first thing that is missing, and what fixes it", () => {
  expect(hunterState(facts({ login: false, ticked: 0, enabled: false }))).toMatchObject({ watching: 0, action: "login" });
  expect(hunterState(facts({ ticked: 0, enabled: false })).text).toContain("choose an item");
  expect(hunterState(facts({ enabled: false }))).toMatchObject({ action: "enable" });
  expect(hunterState(facts({ prices: false, priced: 0 })).text).toContain("prices");
  expect(hunterState(facts({ priced: 0 })).text).toContain("top price");
});
it("is watching only once the trade site accepted a search", () => {
  expect(hunterState(facts({ statuses: is("connecting") }))).toMatchObject({ watching: 0 });
  expect(hunterState(facts({ statuses: is("paused") })).text).toContain("open Path of Exile 2");
  const waiting = (message: string) => hunterState(facts({ statuses: [{ state: "waiting", message }] })).text;
  expect(waiting("3600")).toContain("in a day");
  expect(waiting("12")).toContain("under each item");
  expect(hunterState(facts({ statuses: [{ state: "stopped", message: LOGIN_REFUSED }] }))).toMatchObject({ watching: 0, action: "login" });
  expect(hunterState(facts({ statuses: is("stopped", "retrying") })).text).toContain("under each item");
  expect(hunterState(facts({ statuses: is("watching", "stopped", "watching") }))).toEqual({ watching: 2, text: "" });
  // Turned off: the last states may still be there.
  expect(hunterState(facts({ enabled: false, statuses: is("watching") })).watching).toBe(0);
});
