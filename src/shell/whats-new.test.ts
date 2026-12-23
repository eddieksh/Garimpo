import { describe, expect, it } from "vitest";
import { version } from "../../package.json";
import { RELEASE_NOTES, recentNotes, unseenNotes, type ReleaseNotes } from "./whats-new";

const [three, two, one] = ["0.10.0", "0.9.2", "0.9.1"].map((v): ReleaseNotes => ({ version: v, kind: "fixes", title: { en: v, pt: v }, sections: [] }));
const notes = [three!, two!, one!];

describe("the notes to show", () => {
  it("after an update: those of every version since the last one seen", () => {
    expect(unseenNotes("0.9.1", "0.10.0", notes)).toEqual([three, two]);
    expect(unseenNotes("0.9.1", "0.9.2", notes)).toEqual([two]);
    expect(unseenNotes("0.10.0", "0.10.0", notes)).toEqual([]);
  });
  it("nothing seen yet: those of the version running", () => expect(unseenNotes("", "0.9.2", notes)).toEqual([two]));
  it("a beta is its version", () => {
    expect(unseenNotes("0.9.1", "0.9.2-beta.3", notes)).toEqual([two]);
    expect(unseenNotes("0.9.2-beta.3", "0.9.2", notes)).toEqual([]);
  });
  it("on demand: the last ones, never one to come", () => {
    expect(recentNotes("0.9.2", 10, notes)).toEqual([two, one]);
    expect(recentNotes("0.10.0", 1, notes)).toEqual([three]);
  });
});

it("this version has its notes, first, and every text in both languages", () => {
  expect(RELEASE_NOTES[0]!.version).toBe(version);
  for (const { title, intro, sections } of RELEASE_NOTES)
    for (const text of [title, intro, ...sections.flatMap((s) => [s.heading, ...s.items])]) if (text) expect(text.pt && text.en, JSON.stringify(text)).toBeTruthy();
});
