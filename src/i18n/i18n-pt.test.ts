import { afterEach, expect, it, vi } from "vitest";
import { applyLanguage, gameName, language, modText, t } from "./i18n";
import { ES } from "./i18n-es";
import { PT } from "./i18n-pt";
import { PENDING_TRANSLATION } from "./i18n-pending";

vi.stubGlobal("document", { documentElement: { lang: "" } });
afterEach(() => { language.value = "en"; });
const values = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

it("Portuguese has every text of the interface, with the same values in it", () => {
  const wanted = [...Object.keys(ES), ...PENDING_TRANSLATION];
  expect(wanted.filter((text) => !PT[text])).toEqual([]);
  expect(Object.keys(PT).filter((text) => !wanted.includes(text))).toEqual([]);
  expect(Object.entries(PT).filter(([en, pt]) => values(en).join() !== values(pt).join())).toEqual([]);
});

it("Windows in Portuguese gets Portuguese; the choice of the options wins", () => {
  vi.stubGlobal("navigator", { language: "pt-BR" });
  applyLanguage("auto");
  expect(t("Deal hunter")).toBe("Caçador de ofertas");
  expect(t("{n} on sale", { n: 238 })).toBe("238 à venda");
  // An error built by the backend.
  expect(t("the trade site answered 403 Forbidden")).toBe("o site de trocas respondeu 403 Forbidden");
  applyLanguage("en");
  expect(t("Deal hunter")).toBe("Deal hunter");
  applyLanguage("pt");
  expect(t("Market")).toBe("Mercado");
});

it("game names and modifiers stay in English, not in French", () => {
  language.value = "pt";
  expect(gameName("Orb of Annulment")).toBe("Orb of Annulment");
  expect(modText("+#% to Fire Resistance")).toBe("+#% to Fire Resistance");
});
