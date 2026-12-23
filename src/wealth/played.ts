// How long the user has played, as the game answers to /played.

import { invoke } from "@tauri-apps/api/core";
import { logTime } from "../data/log-time";
import { lastOf } from "./archive";

export interface PlayedAnswer { at: number; /** Played until then, by the character. */ seconds: number }
/** Kept with a point. */
export interface PlayedMark extends PlayedAnswer {
  /** Another one answered since the tab was last read: how long was played can't be told. */
  otherCharacter?: boolean;
}

const UNITS = { day: 86_400, hour: 3_600, minute: 60, second: 1 };
/** "1 day, 6 hours, 48 minutes, and 50 seconds.": each unit once, the largest first. Undefined for anything else. */
export function playedSeconds(answer: string): number | undefined {
  const [, all] = /^(.+)\.$/.exec(answer) ?? [];
  let total = 0, last = Infinity;
  for (const part of all?.split(/, and | and |, /) ?? [""]) {
    const [, count, unit] = /^(\d{1,6}) (day|hour|minute|second)s?$/.exec(part) ?? [];
    const worth = UNITS[unit as keyof typeof UNITS] ?? Infinity;
    if (worth >= last || !unit) return undefined;
    total += +count! * worth;
    last = worth;
  }
  return total;
}

/** Types it in the game's chat, and waits for the answer. It is one press of the user's, on its own button. */
export const sendPlayed = () => invoke<void>("send_played");
/** The last ones in the game's log, which is only read. */
export async function playedAnswers(): Promise<PlayedAnswer[]> {
  const lines = await invoke<{ at: string; text: string }[]>("played_answers");
  return lines.flatMap((line) => {
    const [at, seconds] = [logTime(line.at), playedSeconds(line.text)];
    return at === undefined || seconds === undefined ? [] : [{ at, seconds }];
  });
}

const SECOND = 1000;
/** The log has no parts of a second. */
const ROUNDED = 2 * SECOND;
/** An older answer doesn't tell how long was played until the tab was read. */
const RECENT = 120 * SECOND;

/** The time of one character only goes up, and never faster than the clock. */
export function isSameCharacter(before: PlayedAnswer, now: PlayedAnswer): boolean {
  const played = (now.seconds - before.seconds) * SECOND;
  return played >= 0 && played <= now.at - before.at + ROUNDED;
}
/** What to keep with a tab read `at` this time. `before`: with the last time it was. */
export function markAt(at: number, answers: PlayedAnswer[], before: PlayedMark | null): PlayedMark | null {
  const answer = lastOf(answers);
  const age = answer && at - answer.at;
  if (age === undefined || age > RECENT || age < -ROUNDED) return null;
  const chain = before ? [before, ...answers.filter((one) => one.at > before.at)] : [];
  const isOther = chain.some((one, place) => place > 0 && !isSameCharacter(chain[place - 1]!, one));
  return isOther ? { ...answer!, otherCharacter: true } : answer!;
}
