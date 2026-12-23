import { afterEach, describe, expect, it, vi } from "vitest";
import ts from "typescript";
import { CRAFT_FAMILIES } from "../craft/methods";
import { utilityData } from "../craft/utility-crafting";
import modData from "../data/mod-data.json";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem } from "../item/item";
import { desecratedMods, possibleMods } from "../item/pools";
import type { ModData } from "../data/game-data";
import { CURRENCIES, omensFor, type Grade } from "../craft/currencies";
import { applyCurrency } from "../craft/currency-rules";
import { TRADE_DATA } from "../trade/advanced-trade";
import { applyLanguage, language, t } from "./i18n";
import { PT } from "./pt";
import ptSource from "./pt.ts?raw";

const SOURCES = import.meta.glob<string>(["../**/*.vue", "../**/*.ts", "!../**/*.test.ts", "!./pt.ts"], { query: "?raw", import: "default", eager: true });
const RUST = import.meta.glob<string>("../../src-tauri/src/*.rs", { query: "?raw", import: "default", eager: true });
const from = (folder: string) => Object.entries(SOURCES).filter(([file]) => file.startsWith(`../${folder}/`)).map(([, code]) => code);

afterEach(() => { language.value = "en"; vi.unstubAllGlobals(); });

/** English texts left as they are in Portuguese. */
function untranslated(texts: Iterable<string>): string[] {
  language.value = "pt";
  const holes = (text: string) => text.match(/\{\w+\}/g)?.sort().join() ?? "";
  return [...new Set(texts)].filter((text) => !(text in PT) && t(text) === text).filter((text) => /[a-z]{2}/i.test(text.replace(/\{\w+\}/g, "")) || holes(text));
}

/** Literal texts inside the first argument of these functions: say("…"), t(a ? "…" : "…"). */
function saidBy(code: string, functions: string[]): string[] {
  const script = code.includes("<template>") ? [...code.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]) : [code];
  // A template's expressions, as code: {{ … }} and :title="…".
  const bound = code.includes("<template>") ? [...code.matchAll(/\{\{([\s\S]*?)\}\}|\s(?::|v-|@)[\w.:-]+="([^"]*)"/g)].map((m) => `(${m[1] ?? m[2]});`) : [];
  const found: string[] = [];
  const texts = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) found.push(node.text);
    else if (ts.isConditionalExpression(node)) { texts(node.whenTrue); texts(node.whenFalse); }
    else if (ts.isBinaryExpression(node) || ts.isParenthesizedExpression(node)) ts.forEachChild(node, texts);
  };
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && functions.includes(node.expression.text) && node.arguments[0]) texts(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  for (const part of [...script, ...bound]) visit(ts.createSourceFile("part.ts", part!, ts.ScriptTarget.Latest, true));
  return found;
}
/** Values of these properties, in any object: { label: "…" }. */
function properties(code: string, names: string[]): string[] {
  return Array.from(code.matchAll(new RegExp(`\\b(?:${names.join("|")}):\\s*"((?:\\\\.|[^"\\\\])+)"`, "g")), (m) => JSON.parse(`"${m[1]}"`) as string);
}

describe("choosing the language", () => {
  const chosen = (setting: string | undefined, windows: string) => {
    vi.stubGlobal("document", { documentElement: {} });
    vi.stubGlobal("navigator", { language: windows });
    applyLanguage(setting);
    return language.value;
  };
  it("the options win, then Windows; anything unknown is English", () => {
    expect(chosen("en", "pt-BR")).toBe("en");
    expect(chosen("pt", "en-US")).toBe("pt");
    expect([chosen("auto", "pt-BR"), chosen(undefined, "pt-PT"), chosen("auto", "de-DE")]).toEqual(["pt", "pt", "en"]);
  });
  it("a language Garimpo no longer has falls back on Windows'", () => {
    expect([chosen("fr", "pt-BR"), chosen("es", "en-US")]).toEqual(["pt", "en"]);
  });
});

describe("Portuguese", () => {
  it("fills values in, and recognises finished sentences", () => {
    language.value = "pt";
    expect(t("Deal hunter")).toBe("Caçador de ofertas");
    expect(t("{n} on sale", { n: 238 })).toBe("238 à venda");
    expect(t("the trade site answered 403 Forbidden")).toBe("o site de trocas respondeu 403 Forbidden");
    expect(t("Nothing like this is known.")).toBe("Nothing like this is known.");
    language.value = "en";
    expect(t("{n} on sale", { n: 238 })).toBe("238 on sale");
  });
  it("has each text once, with the values of the English one", () => {
    const keys = Array.from(ptSource.matchAll(/^\s+("(?:\\.|[^"\\])+"|'(?:\\.|[^'\\])+'|\w+):/gm), (m) => m[1]!);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
    expect(keys).toHaveLength(Object.keys(PT).length);
    const holes = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort().join();
    expect(Object.entries(PT).filter(([en, pt]) => holes(en) !== holes(pt)).map(([en]) => en)).toEqual([]);
  });
  it("has every text of the interface", () => {
    const texts = Object.values(SOURCES).flatMap((code) => saidBy(code, ["t", "say", "no"]));
    expect(texts.length).toBeGreaterThan(700);
    expect(untranslated(texts)).toEqual([]);
  });
  it("has the texts that reach the screen through data", () => {
    // Keys and mouse buttons have one name in every language of Garimpo.
    const keyNames = new Set(Array.from(SOURCES["../options/settings.ts"]!.matchAll(/\bcode: "\w+".*?label: "([^"]+)"/g), (m) => m[1]!));
    const texts = [
      ...CRAFT_FAMILIES.map((f) => f.name),
      ...utilityData.catalysts.map((c) => c.effect),
      ...["craft", "trade", "options", "shell"].flatMap(from).flatMap((code) => properties(code, ["label", "limit", "help"])).filter((text) => !keyNames.has(text)),
      ...[...TRADE_DATA.statGroups, ...TRADE_DATA.items, ...TRADE_DATA.exchange].map((g) => g.label),
      ...TRADE_DATA.filters.flatMap((g) => [g.title, ...g.filters.flatMap((f) => [f.text, f.tip, f.input?.placeholder, ...(f.option?.options.map((o) => o.text) ?? [])])]),
    ].filter((text): text is string => !!text);
    expect(untranslated(texts)).toEqual([]);
  });
  it("has the errors the backend can show", () => {
    const shown = ["wealth", "played", "chat_command", "library", "transfer", "trade", "hunter"].map((name) => RUST[`../../src-tauri/src/${name}.rs`]!.split("#[cfg(test)]")[0]!);
    const errors = shown.flatMap((code) => Array.from(code.matchAll(/(?:Err\(|ok_or\(|map_err\(\|_\| )"([A-Z](?:\\.|[^"\\])+\.)"/g), (m) => m[1]!));
    expect(errors.length).toBeGreaterThan(10);
    expect(untranslated(errors)).toEqual([]);
  });
  it("has whatever a currency can answer, on any item", () => {
    const data = modData as unknown as ModData;
    const rare = readItem(rareGloves)!;
    const said = new Set<string>();
    for (const item of [rare, { ...rare, rarity: "Magic", mods: rare.mods.slice(0, 1) }, { ...rare, rarity: "Normal", mods: [] }, { ...rare, corrupted: true }])
      for (const currency of CURRENCIES) {
        said.add(currency.effect);
        for (const grade of (currency.grades?.map((g) => g.id) ?? ["normal"]) as Grade[])
          for (const omens of [[], ...omensFor(currency.id).map((o) => [o.name])]) {
            const { error, note, info } = applyCurrency(item, possibleMods(item, data)!, currency.id, grade, { omens, desecrated: desecratedMods(item, data), essences: data.essences, itemClass: "Gloves" });
            for (const text of [error, note, info]) if (text) for (const part of text in PT ? [text] : text.split(/(?<=[.!?])\s+/)) said.add(part);
          }
      }
    expect(untranslated(said)).toEqual([]);
  });
});

it("a template writes no English by itself", () => {
  const free = /^(?:Garimpo|Reddit|English|Português|· ilvl|ilvl|·\s+div|OCR ON|POESESSID|Name#1234|XXXX-XXXX-XXXX-XXXX)$/;
  const loose: string[] = [];
  for (const [file, code] of Object.entries(SOURCES)) {
    const template = /<template>([\s\S]*)<\/template>/.exec(code)?.[1]?.replace(/<!--[\s\S]*?-->|<option>[^<]*<\/option>|\{\{[\s\S]*?\}\}/g, "");
    if (!template) continue;
    const tag = /<\/?[a-zA-Z](?:[^"'>]|"[^"]*"|'[^']*')*>/g;
    const attributes = Array.from(template.matchAll(/\s(?:title|placeholder|alt|label|aria-label)="([^"]*)"/g), (m) => m[1]!);
    for (const text of [...template.split(tag), ...attributes].map((s) => s.trim())) if (/[A-Za-z]{3}/.test(text) && !free.test(text)) loose.push(`${file}: ${text}`);
  }
  expect(loose).toEqual([]);
});
