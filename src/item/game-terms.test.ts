import { afterEach, expect, it } from "vitest";
import { language, t } from "../i18n/i18n";
import { GAME_TERMS, gameTermParts } from "./game-terms";

afterEach(() => { language.value = "en"; });

it("finds a term as one phrase and leaves the text as it was", () => {
  const text = "16% increased Fire Damage while on Full Energy Shield";
  const parts = gameTermParts(text);
  expect(parts.map((p) => p.text).join("")).toBe(text);
  expect(parts.filter((p) => p.definition).map((p) => p.text)).toEqual(["Fire Damage"]);
});
it("a longer word that ends the same is not the term", () => {
  expect(gameTermParts("Wildfire Damage").some((p) => p.definition)).toBe(false);
});
it("every explanation has its Portuguese", () => {
  language.value = "pt";
  for (const definition of GAME_TERMS.values()) expect(t(definition)).not.toBe(definition);
});
