// The mapping session, from the areas the game's log names (session.rs): how long each map took, how
// many an hour, and the deaths. Pure: the panel gives it the events and the time.

export interface LogEvent {
  /** Milliseconds. */
  at: number;
  kind: "area" | "death";
  area?: string;
  level?: number;
  seed?: string;
}
export interface MapRun {
  key: string;
  name: string;
  level: number;
  start: number;
  /** Time inside, the trips to the hideout left out, in milliseconds. */
  time: number;
  deaths: number;
  /** The one being played. */
  current: boolean;
}
export interface Session {
  start: number;
  /** From its first area to its last (or now), in milliseconds. */
  length: number;
  runs: MapRun[];
  /** Maps left behind for another one. */
  done: number;
  average?: number;
  perHour?: number;
  deaths: number;
  /** Share of the session spent inside maps, 0 to 1. */
  inMaps: number;
}

/** Nothing new in the log for this long: the player had stopped. */
export const PAUSE = 45 * 60 * 1000;

type Place = "map" | "home" | "side";
/** A map, a place to rest, or an area entered from a map (counted with it). */
export function placeOf(area: string): Place {
  const id = area.toLowerCase();
  if (/^(?:personal|guild|playeratlas)?hideout/.test(id) || /_town(?:_|$)/.test(id)) return "home";
  return id.startsWith("map") && !/^map(?:sidearea|atlasencounter)/.test(id) ? "map" : "side";
}

/** "MapWorldsMesa" → "Mesa", "MapRustbowl_NoBoss" → "Rustbowl". */
export const areaName = (area: string) =>
  area.replace(/^Map(?:Worlds)?(?=[A-Z])/, "").replace(/_.*$/, "").replace(/([a-z])([A-Z])/g, "$1 $2") || area;

/** The last session of these events (oldest first), or undefined without a map in it. */
export function readSession(events: LogEvent[], now: number): Session | undefined {
  let from = events.length;
  while (from > 0 && (from === events.length ? now : events[from]!.at) - events[from - 1]!.at <= PAUSE) from--;
  // Stopped a while ago: that session, as it ended.
  const over = from === events.length;
  if (over) {
    from = Math.max(0, events.length - 1);
    while (from > 0 && events[from]!.at - events[from - 1]!.at <= PAUSE) from--;
  }
  const list = events.slice(from);
  const first = list.find((e) => e.kind === "area");
  if (!first) return undefined;
  const end = over ? list[list.length - 1]!.at : now;

  const runs = new Map<string, MapRun>();
  let run: MapRun | undefined;
  let inside = false;
  let since = first.at;
  let deaths = 0;
  const settle = (at: number) => {
    if (run && inside) run.time += Math.max(0, at - since);
    since = at;
  };
  for (const e of list) {
    if (e.kind === "death") {
      deaths++;
      if (run && inside) run.deaths++;
      continue;
    }
    settle(e.at);
    const place = placeOf(e.area ?? "");
    if (place === "map") {
      const key = `${e.area}/${e.seed}`;
      run = runs.get(key) ?? { key, name: areaName(e.area!), level: e.level ?? 0, start: e.at, time: 0, deaths: 0, current: false };
      runs.set(key, run);
    }
    // An area entered from a map belongs to it; one entered from home doesn't.
    inside = place === "map" || (place === "side" && inside);
  }
  settle(end);
  if (!runs.size) return undefined;
  const all = [...runs.values()];
  // The last map opened may still have portals: it is done once another one is opened.
  if (!over && run) run.current = true;
  const finished = all.filter((r) => !r.current);
  const length = Math.max(0, end - first.at);
  const time = all.reduce((sum, r) => sum + r.time, 0);
  return {
    start: first.at, length, runs: all.reverse(), done: finished.length, deaths,
    average: finished.length ? finished.reduce((sum, r) => sum + r.time, 0) / finished.length : undefined,
    // Under ten minutes, one map more or less changes everything.
    perHour: finished.length && length >= 10 * 60 * 1000 ? finished.length / (length / 3_600_000) : undefined,
    inMaps: length ? Math.min(1, time / length) : 0,
  };
}

/** "4:05", "1:02:09". */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
