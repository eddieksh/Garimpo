import { expect, it } from "vitest";
import { listingLinePoints } from "./gear-score";
import { ruleKey, withRule, NO_RULES } from "./tier-rules";

it("a listing's modifier of two lines has the points of its own rule", () => {
  const lines = [{ text: "50% increased Physical Damage", tier: "P3" }, { text: "+100 to Accuracy Rating" }];
  const rules = withRule(NO_RULES, ruleKey(lines.map(({ text }) => text).join("\n")), "", { score: 10 });
  expect(listingLinePoints([{ kind: "explicit", lines }], "Daggers", rules)).toEqual([[8, undefined]]);
  // Without one, as any other.
  expect(listingLinePoints([{ kind: "explicit", lines }], "Daggers", NO_RULES)).toEqual([[80, undefined]]);
});
