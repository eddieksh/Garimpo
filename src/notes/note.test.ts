import { expect, it } from "vitest";
import model from "../../src-tauri/src/notes/model.rs?raw";
import { LIMITS, LONGEST_TITLE, asText, cleanTitle, inMode, isEmpty, newNote, noteFrom, within } from "./note";

it("fills in what a note was saved without", () => {
  const old = noteFrom("x", JSON.parse('{"mode":"tasks","lines":[{"text":"x","checked":true,"priority":"high"}],"appearance":{"pinned":true,"size":30}}'));
  expect(old).toMatchObject({ text: "x", mode: "tasks", title: "", showTitle: false, appearance: { pinned: true, size: 30, font: "sans-serif", background: 0.8 } });
  expect(noteFrom("x").mode).toBe("text");
  // Only a new one has nothing behind its text.
  expect(newNote().appearance.background).toBe(0);
});
it("copies a text as it is", () => {
  const text = '  [x] "life|res" \\d+\r\n• é🙂\t ';
  expect(asText(noteFrom(text))).toBe(text);
});
it("makes a list of a text, and gives the text back", () => {
  const list = inMode(noteFrom("one\ntwo"), "tasks");
  Object.assign(list.lines[1]!, { checked: true, priority: "high" });
  expect(asText(list)).toBe("[ ] one\n[x] ▲ two");
  expect(asText(inMode(list, "bullets"))).toBe("• one\n• ▲ two");
  const back = inMode(list, "text");
  expect(asText(back)).toBe("one\ntwo");
  // The list is there again as it was left.
  expect(inMode(back, "tasks")).toEqual(list);
  expect(inMode(newNote(), "tasks").lines).toEqual([]);
});
it("keeps a title short and on one line", () => {
  expect(cleanTitle("a\nb\tc")).toBe("abc");
  expect(Array.from(cleanTitle("🙂".repeat(200)))).toHaveLength(LONGEST_TITLE);
});
it("knows a note with nothing in it", () => {
  expect(isEmpty(newNote())).toBe(true);
  expect(isEmpty(inMode({ ...newNote(), lines: [{ text: "", checked: false, priority: "none" }] }, "tasks"))).toBe(true);
  expect(isEmpty({ ...newNote(), title: "Route" })).toBe(false);
});
it("has the limits of the window", () => {
  expect([within("width", 5), within("height", 9999), within("size", 30), within("size", NaN)]).toEqual([160, 1200, 30, 20]);
  expect(model).toContain(`SMALLEST: (i32, i32) = (${LIMITS.width[0]}, ${LIMITS.height[0]})`);
  expect(model).toContain(`LARGEST: (i32, i32) = (${LIMITS.width[1]}, ${LIMITS.height[1]})`);
  expect(model).toContain(`(&mut look.size, usual.size, ${LIMITS.size[0]}.0, ${LIMITS.size[1]}.0)`);
  expect(model).toContain(`LONGEST_TITLE: usize = ${LONGEST_TITLE}`);
});
