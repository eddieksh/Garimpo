import { beforeEach, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { saveSettings, type Settings } from "../options/settings";
import { newNote, noteFrom } from "./note";
import { useNotes } from "./use-notes";

vi.mock("../options/settings", () => ({ saveSettings: vi.fn() }));
const save = vi.mocked(saveSettings);
beforeEach(() => { save.mockReset().mockImplementation(async (changes) => JSON.parse(JSON.stringify(changes)) as Settings); });

function open(texts: string[]) {
  const props = reactive({ settings: { notepad: texts, noteDetails: [] } as unknown as Settings });
  const told = vi.fn((settings: Settings) => { props.settings = settings; });
  return { props, told, ...useNotes(() => props.settings, told) };
}

it("adds, changes and removes one, and leaves the others", async () => {
  const { notes, add, edit, remove, told } = open(["a", "b"]);
  expect(await add({ ...newNote(), title: "c" })).toBe(true);
  await edit(1, (note) => ({ ...note, text: "B" }));
  await remove(0);
  expect(notes.value.map(({ text, title }) => text || title)).toEqual(["B", "c"]);
  expect(save.mock.lastCall![0]).toEqual({ notepad: ["B", ""], noteDetails: [expect.not.objectContaining({ text: "B" }), expect.objectContaining({ title: "c" })] });
  expect(told).toHaveBeenCalledTimes(3);
});
it("keeps both of two changes made at once", async () => {
  const { notes, edit } = open(["a"]);
  await Promise.all([edit(0, (note) => ({ ...note, text: "b" })), edit(0, (note) => ({ ...note, title: "t" }))]);
  expect(notes.value[0]).toEqual({ ...noteFrom("b"), title: "t" });
});
it("changes a note as it is now, moved on the screen meanwhile", async () => {
  const { notes, edit, props } = open(["a"]);
  const moved = noteFrom("a");
  moved.appearance.x = 700;
  props.settings = { notepad: ["a"], noteDetails: [moved] } as unknown as Settings;
  await nextTick();
  await edit(0, (note) => ({ ...note, title: "t" }));
  expect(notes.value[0]).toMatchObject({ title: "t", appearance: { x: 700 } });
});
it("says when it could not save, and goes on", async () => {
  const { notes, edit, told } = open(["a"]);
  save.mockRejectedValueOnce(new Error("disk full"));
  expect(await edit(0, (note) => ({ ...note, text: "b" }))).toBe(false);
  expect([notes.value[0]!.text, told.mock.calls.length]).toEqual(["a", 0]);
  expect(await edit(0, (note) => ({ ...note, text: "c" }))).toBe(true);
  expect(notes.value[0]!.text).toBe("c");
});
