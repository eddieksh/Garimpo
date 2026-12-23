import { describe, expect, it, vi } from "vitest";
import { logTime } from "../data/log-time";
import { markAt, playedAnswers, playedSeconds, sendPlayed } from "./played";
import { HOUR, MINUTE } from "./samples";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("what the game answers to /played", () => {
  it("is read in every form it has", () => {
    const answers: [string, number][] = [
      ["2 days, 3 hours, 4 minutes, and 5 seconds.", 183_845], ["1 day, 1 hour, 1 minute, and 1 second.", 90_061],
      ["12 hours, 30 minutes, and 9 seconds.", 45_009], ["7 minutes and 2 seconds.", 422], ["58 seconds.", 58], ["3 hours, and 6 seconds.", 10_806],
    ];
    for (const [text, seconds] of answers) expect([text, playedSeconds(text)]).toEqual([text, seconds]);
  });
  it("nothing is made of another text", () => {
    for (const text of ["", ".", "5 seconds", "5 minutes, and 2 hours.", "1 hour, 1 hour.", "1 week.", "many hours.", "1.5 hours.", "-2 hours.", "1 hour,, 2 seconds."]) expect([text, playedSeconds(text)]).toEqual([text, undefined]);
  });
  it("comes with the time of the log, and lines that aren't answers are left out", async () => {
    expect(logTime("2026/02/03 04:05:06")).toBe(new Date(2026, 1, 3, 4, 5, 6).getTime());
    for (const text of ["", "2026-02-03 04:05:06", "2026/02/03 04:05", "x 2026/02/03 04:05:06"]) expect(logTime(text)).toBeUndefined();
    invoke.mockResolvedValueOnce([{ at: "2026/02/03 04:05:06", text: "9 seconds." }, { at: "2026/02/03 04:05:07", text: "hello" }, { at: "?", text: "9 seconds." }]);
    expect(await playedAnswers()).toEqual([{ at: new Date(2026, 1, 3, 4, 5, 6).getTime(), seconds: 9 }]);
    invoke.mockResolvedValueOnce(undefined);
    await sendPlayed();
    expect(invoke.mock.calls).toEqual([["played_answers"], ["send_played"]]);
  });
});

describe("what is kept of it with a reading", () => {
  const answers = [{ at: 0, seconds: 100 }, { at: HOUR, seconds: 3000 }];
  it("the last answer, if it had just come", () => {
    expect(markAt(HOUR + MINUTE, answers, null)).toEqual(answers[1]);
    // The log has whole seconds: it can look like the future's.
    expect(markAt(HOUR - 1000, answers, null)).toEqual(answers[1]);
    for (const at of [HOUR + 3 * MINUTE, HOUR - MINUTE]) expect(markAt(at, answers, null)).toBeNull();
    expect(markAt(0, [], null)).toBeNull();
  });
  it("tells if another character answered since the time before, even if this one is back", () => {
    const before = { at: 0, seconds: 1000 }, now = { at: 2 * HOUR, seconds: 5000 };
    expect(markAt(2 * HOUR, [{ at: HOUR, seconds: 4000 }, now], before)).toEqual(now);
    expect(markAt(2 * HOUR, [{ at: HOUR, seconds: 30 }, now], before)).toEqual({ ...now, otherCharacter: true });
    expect(markAt(2 * HOUR, [{ at: HOUR, seconds: 4900 }, now], before)).toEqual({ ...now, otherCharacter: true });
    // What was answered before that doesn't matter.
    expect(markAt(2 * HOUR, [{ at: -HOUR, seconds: 90_000 }, now], before)).toEqual(now);
  });
});
