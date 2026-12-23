import { describe, expect, it } from "vitest";
import { alertAt, checkAlerts, withAlert } from "./alerts";
import type { FollowedItem, MarketRow } from "./rows";

const row = (exalted: number, more: Partial<MarketRow> = {}): MarketRow => ({ key: "k", name: "Headhunter", base: "Heavy Belt", exalted, days: [], shaky: false, ...more });
const item = (alert?: FollowedItem["alert"]): FollowedItem => ({ name: "Headhunter", base: "Heavy Belt", exalted: 100, since: 1, alert });

describe("price alerts", () => {
  it("told once when the price gets there, down or up", () => {
    const list = [item(alertAt(80, 100))];
    expect(checkAlerts([row(90)], list)).toEqual({ followed: list, due: [] });
    const hit = checkAlerts([row(79)], list);
    expect([hit.due.length, hit.followed[0]!.alert]).toEqual([1, { exalted: 80, above: false, told: true }]);
    expect(checkAlerts([row(70)], hit.followed)).toEqual({ followed: hit.followed, due: [] });
    expect(checkAlerts([row(121)], [item(alertAt(120, 100))]).due).toHaveLength(1);
  });

  it("told again only after the price really went back", () => {
    const told = [item({ exalted: 80, above: false, told: true })];
    expect(checkAlerts([row(81)], told).followed).toBe(told);
    const ready = checkAlerts([row(85)], told);
    expect([ready.due.length, ready.followed[0]!.alert!.told]).toEqual([0, false]);
    expect(checkAlerts([row(80)], ready.followed).due).toHaveLength(1);
  });

  it("an unsure price, a missing one, or no alert: nothing", () => {
    const list = [item(alertAt(80, 100))];
    expect(checkAlerts([row(10, { shaky: true })], list).due).toEqual([]);
    expect(checkAlerts([], list).due).toEqual([]);
    expect(checkAlerts([row(10)], [item()]).due).toEqual([]);
  });

  it("set and taken away on one item", () => {
    const set = withAlert([item()], row(100), alertAt(80, 100));
    expect(set[0]!.alert!.exalted).toBe(80);
    expect("alert" in withAlert(set, row(100), undefined)[0]!).toBe(false);
  });
});
