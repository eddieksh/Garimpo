import { afterAll, describe, expect, it, vi } from "vitest";
import { language } from "../i18n/i18n";
import { chartOf, datesUnder } from "./chart";
import { parseCounter } from "./count";
import { amount, gained, lasting, moment } from "./format";
import { clicked, ordered, readOrder, spokenOrder, type Column, type Row } from "./row-order";
import { HOUR } from "./samples";
import { createWindowReturn } from "./window-return";

afterAll(() => { language.value = "en"; });

describe("amounts and times", () => {
  it("two decimals at most, and a little isn't nothing", () => {
    expect([1234.567, 12, 0.1, 0.005, 0.004, 0, -0.004, -2.5].map(amount)).toEqual(["1,234.57", "12", "0.1", "0.01", "<0.01", "0", "0", "-2.5"]);
    expect([3, 0.004, 0, -3].map(gained)).toEqual(["+3", "<0.01", "0", "-3"]);
  });
  it("how long, and when", () => {
    expect([0, 59, 60, 3599, 3600, 7500, 90_000].map(lasting)).toEqual(["0 s", "59 s", "1 min", "1 h 00 min", "1 h 00 min", "2 h 05 min", "25 h 00 min"]);
    const at = new Date(2026, 4, 9, 7, 3).getTime();
    expect([moment(at, at), moment(at, new Date(2027, 0, 1).getTime())]).toEqual(["9 May 07:03", "9 May 2026 07:03"]);
    language.value = "pt";
    expect(moment(at, at)).toBe("9 mai 07:03");
    language.value = "en";
  });
});

describe("the curve", () => {
  const points = (...divines: number[]) => divines.map((value, place) => ({ id: `${place}`, at: place * HOUR, divines: value }));
  it("goes from side to side, higher where there is more, within what it is drawn on", () => {
    const { dots, left, right, levels } = chartOf(points(10, 40, 20), 600)!;
    dots.forEach(({ x }, place) => expect(x).toBeCloseTo([left + 6, (left + right) / 2, right - 6][place]!));
    expect(dots[1]!.y).toBeLessThan(dots[2]!.y);
    expect(dots[2]!.y).toBeLessThan(dots[0]!.y);
    for (const { y } of dots) expect(y > levels[2]!.y && y < levels[0]!.y).toBe(true);
    expect(levels.map(({ text }) => text)).toEqual(["7", "25", "43"]);
  });
  it("one point, or always the same: in the middle", () => {
    for (const values of [[5], [5, 5], [0, 0]]) for (const { x, y } of chartOf(points(...values), 300)!.dots) expect([x, y].every(Number.isFinite)).toBe(true);
    const [dot] = chartOf(points(5), 300)!.dots;
    expect(dot!.y).toBeCloseTo((14 + 158) / 2);
    expect(chartOf([], 300)).toBeUndefined();
  });
  it("the dates never touch, and the first and the last are there", () => {
    for (const [count, width] of [[2, 220], [3, 260], [40, 600], [200, 900]] as const) {
      const all = Array.from({ length: count }, (_, place) => ({ x: 60 + (place * (width - 60)) / (count - 1), at: place * HOUR }));
      const labels = datesUnder(all, 50, width);
      const spans = labels.map(({ x, text, anchor }) => {
        const wide = text.length * 6;
        return anchor === "start" ? [x, x + wide] : anchor === "end" ? [x - wide, x] : [x - wide / 2, x + wide / 2];
      });
      for (let place = 1; place < spans.length; place++) expect(spans[place]![0]).toBeGreaterThan(spans[place - 1]![1]!);
      expect(labels[labels.length - 1]!.x).toBe(width);
      if (width > 220) expect(labels[0]!.x).toBe(60);
    }
    expect(datesUnder([], 0, 100)).toEqual([]);
    expect(datesUnder([{ x: 40, at: 0 }], 0, 80)).toHaveLength(1);
  });
});

describe("the order of a tab's currencies", () => {
  const row = (name: string, text: string, each?: number, total?: number): Row => ({ name, count: parseCounter(text), each, total });
  const rows = [row("Vaal", "30", 0.5, 0.08), row("Divine", "?", 200), row("Chaos", "2.4K", 10, 120), row("Alchemy", "2399", undefined, undefined), row("Exalted", "30", 1, 0.15)];
  const names = (by: Column, descending: boolean) => ordered(rows, { by, descending }).map(({ name }) => name[0]).join("");
  it("is the game's until the user chooses a column, and what isn't known is last either way", () => {
    expect(ordered(rows, undefined)).toBe(rows);
    expect([names("name", false), names("name", true)]).toEqual(["ACDEV", "VEDCA"]);
    expect([names("quantity", false), names("quantity", true)]).toEqual(["VEACD", "CAVED"]);
    expect([names("each", false), names("each", true)]).toEqual(["VECDA", "DCEVA"]);
    expect([names("total", false), names("total", true)]).toEqual(["VECDA", "CEVDA"]);
    expect(rows.map(({ name }) => name[0]).join("")).toBe("VDCAE");
  });
  it("a click starts with A or with the most, and the next one turns it around", () => {
    expect(clicked("name")).toEqual({ by: "name", descending: false });
    expect(clicked("total", clicked("name"))).toEqual({ by: "total", descending: true });
    expect(clicked("total", { by: "total", descending: true })).toEqual({ by: "total", descending: false });
    const order = { by: "each", descending: true } as const;
    expect([spokenOrder("each", order), spokenOrder("each", { ...order, descending: false }), spokenOrder("name", order), spokenOrder("name")]).toEqual(["descending", "ascending", "none", "none"]);
  });
  it("is remembered only if it makes sense", () => {
    expect(readOrder({ by: "each", descending: true, more: 1 })).toEqual({ by: "each", descending: true });
    for (const kept of [undefined, null, 5, "each", {}, { by: "each" }, { by: "color", descending: true }]) expect(readOrder(kept)).toBeUndefined();
  });
});

describe("the window that comes back after /played", () => {
  const made = (bringBack = vi.fn(async () => {})) => {
    const waiting: boolean[] = [];
    return { bringBack, waiting, back: createWindowReturn((is) => waiting.push(is), bringBack) };
  };
  it("once for each time, and not when it wasn't asked for", async () => {
    const { bringBack, waiting, back } = made();
    await back.finish();
    expect(bringBack).not.toHaveBeenCalled();
    back.begin();
    await Promise.all([back.finish(), back.finish()]);
    await back.finish();
    expect(bringBack).toHaveBeenCalledOnce();
    expect(waiting).toEqual([true, false]);
  });
  it("not if the user went elsewhere meanwhile", async () => {
    const { bringBack, waiting, back } = made();
    back.begin();
    back.cancel();
    await back.finish();
    expect(bringBack).not.toHaveBeenCalled();
    expect(waiting).toEqual([true, false]);
  });
  it("can't come back once: the next time still works", async () => {
    const { bringBack, waiting, back } = made(vi.fn(async () => {}).mockRejectedValueOnce(new Error("closed")));
    for (let time = 0; time < 2; time++) {
      back.begin();
      await back.finish();
    }
    expect(bringBack).toHaveBeenCalledTimes(2);
    expect(waiting).toEqual([true, false, true, false]);
  });
  it("a slow one of before doesn't end the one of now", async () => {
    let arrive = () => {};
    const { waiting, back } = made(vi.fn(() => new Promise<void>((resolve) => { arrive = resolve; })));
    back.begin();
    const slow = back.finish();
    back.cancel();
    back.begin();
    arrive();
    await slow;
    expect(waiting).toEqual([true, false, true]);
  });
});
