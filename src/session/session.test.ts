import { describe, expect, it } from "vitest";
import { areaName, clock, PAUSE, placeOf, readSession, type LogEvent } from "./session";

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const area = (minute: number, id: string, seed = "1", level = 79): LogEvent => ({ at: T0 + minute * MIN, kind: "area", area: id, seed, level });
const death = (minute: number): LogEvent => ({ at: T0 + minute * MIN, kind: "death" });
const read = (events: LogEvent[], minute: number) => readSession(events, T0 + minute * MIN);

describe("the mapping session", () => {
  it("times each map without the trips home, and counts it once whatever the portals", () => {
    const s = read([area(0, "HideoutFelled"), area(2, "MapMesa", "7"), area(6, "HideoutFelled"), area(8, "MapMesa", "7"), death(9), area(10, "HideoutFelled"), area(12, "MapRustbowl", "8")], 15)!;
    expect(s.runs.map((r) => [r.name, r.time / MIN, r.deaths, r.current])).toEqual([["Rustbowl", 3, 0, true], ["Mesa", 6, 1, false]]);
    expect([s.done, s.deaths, s.average! / MIN, s.length / MIN, s.perHour]).toEqual([1, 1, 6, 15, 4]);
    expect(s.inMaps).toBeCloseTo(9 / 15);
  });

  it("the same map with another seed is another run; areas inside a map belong to it", () => {
    const s = read([area(0, "MapMesa", "1"), area(3, "MapSideArea_Vault", "2"), area(5, "MapMesa", "1"), area(6, "MapMesa", "3")], 10)!;
    expect(s.runs.map((r) => r.time / MIN)).toEqual([4, 6]);
  });

  it("a long pause starts another session, and a stopped one keeps its own end", () => {
    const events = [area(0, "MapMesa", "1"), area(5, "HideoutFelled"), area(5 + PAUSE / MIN + 1, "MapBasin", "2")];
    expect(read(events, 60)!.runs.map((r) => r.name)).toEqual(["Basin"]);
    const over = read(events.slice(0, 2), 24 * 60)!;
    expect([over.length / MIN, over.done, over.runs[0]!.current, over.perHour]).toEqual([5, 1, false, undefined]);
  });

  it("nothing to show without a map", () => {
    expect(read([], 5)).toBeUndefined();
    expect(read([death(1)], 5)).toBeUndefined();
    expect(read([area(0, "G1_town"), area(1, "G1_4")], 5)).toBeUndefined();
  });

  it("tells places apart by the log's own names", () => {
    expect(["MapWorldsMesa", "HideoutFelled", "G3_town", "G1_4", "MapSideArea_1", "MapAtlasEncounter_X"].map(placeOf)).toEqual(["map", "home", "home", "side", "side", "side"]);
    expect(["MapWorldsMesa", "MapRustbowl_NoBoss", "MapSandswept"].map(areaName)).toEqual(["Mesa", "Rustbowl", "Sandswept"]);
    expect([clock(245_000), clock(3_729_000)]).toEqual(["4:05", "1:02:09"]);
  });
});
