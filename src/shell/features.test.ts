import { expect, it } from "vitest";
import type { Settings } from "../options/settings";
import { FEATURES, featuresOf } from "./features";

const all = FEATURES.flatMap(({ features }) => features);
it("has each feature once, and {key} only where there is one", () => {
  expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
  expect(all.filter(({ key, gist, more }) => !key && [gist, ...more].some((text) => text.includes("{key}")))).toEqual([]);
});
it("leaves out what is off in the options", () => {
  const ids = (settings: Partial<Settings>) => featuresOf(settings as Settings).flatMap(({ features }) => features.map(({ id }) => id));
  expect(ids({ screenRead: true, chatCommands: true })).toHaveLength(all.length);
  expect(all.map(({ id }) => id).filter((id) => !ids({ screenRead: false, chatCommands: false }).includes(id))).toEqual(["ground", "hideout"]);
});
