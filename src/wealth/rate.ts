// How much was earned for each hour played, between the last two times a tab was read.

import { isSameName, lastOf, pointsOf, type Archive, type Point } from "./archive";
import { isSameCharacter } from "./played";
import { worthOf } from "./worth";

export interface Earned {
  /** Divines. */
  perHour: number;
  gain: number;
  seconds: number;
  tabId: string;
  /** Currencies compared. */
  compared: number;
}
export type Rate = Earned | { reason: string };

const say = (text: string) => text;
const no = (reason: string): Rate => ({ reason });

/** The last time this tab was read. */
export const lastReading = (points: Point[], league: string, tabId: string): Point | undefined =>
  lastOf(points.filter((point) => point.tabId === tabId && isSameName(point.league, league)));

/** `hint`: what to do where the user didn't ask for the time played. */
export function rateOf(archive: Archive, league: string, hint: string): Rate {
  const points = pointsOf(archive, league);
  const now = points.pop();
  // The other tabs are as they were: only this one can tell something.
  if (!now?.tabId) return no(say("Refresh twice to measure it."));
  if (!now.played) return no(hint);
  const { tabId, played } = now;
  const before = lastReading(points, league, tabId);
  if (!before) return no(say("First reading of this tab."));
  if (!before.played) return no(say("No /played at the previous reading. It will show at the next one."));
  if (played.at <= before.played.at) return no(say("No new /played since the previous reading."));
  if (played.otherCharacter || !isSameCharacter(before.played, played)) return no(say("/played is from another character."));
  const seconds = played.seconds - before.played.seconds;
  if (!seconds) return no(say("No time played since the previous reading."));
  // Each answer comes a while before its reading. If they differ much, it isn't the same stretch of time.
  const late = Math.abs(now.at - played.at - (before.at - before.played.at)) / 1000;
  if (late > seconds / 10) return no(say("Too little time played to measure."));

  // What wasn't read, or had no price, either time isn't a gain or a loss.
  const gains = Object.keys(now.readings[tabId]!.counts).flatMap((name) => {
    const [then, today] = [before, now].map((point) => worthOf(point, tabId, name));
    return then === undefined || today === undefined ? [] : [today - then];
  });
  if (!gains.length) return no(say("No counter was readable in both readings."));
  const gain = gains.reduce((sum, one) => sum + one, 0);
  return { perHour: (gain / seconds) * 3600, gain, seconds, tabId, compared: gains.length };
}
