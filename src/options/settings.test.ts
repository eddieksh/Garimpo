import { describe, expect, it } from "vitest";
import rust from "../../src-tauri/src/settings/keys.rs?raw";
import { DEFAULT_SHORTCUTS, NO_BINDING, NO_SHORTCUTS, bindingFromKey, bindingFromMouse, type Binding, type ShortcutId } from "./keys";
import { applyChanges, changesBetween } from "./changes";
import { numberOf } from "./score-levels";
import { CHAT_SHORTCUTS, SHORTCUTS, takenBy, warnings } from "./shortcut-list";

describe("settings changes", () => {
  const before = { language: "en", overlay: { scale: 1, position: { x: 1, y: 2 } as { x: number; y: number } | null }, hidden: ["a", "b"], gear: { Gloves: "g", Helmets: "h" } as Record<string, string> };

  it("merges objects, replaces lists, and null removes a key", () => {
    const after = applyChanges(before, { overlay: { scale: 2 }, hidden: ["c"], gear: { Gloves: null, Boots: "b" } });
    expect(after).toEqual({ ...before, overlay: { scale: 2, position: { x: 1, y: 2 } }, hidden: ["c"], gear: { Helmets: "h", Boots: "b" } });
    expect(before.gear.Gloves).toBe("g");
  });
  it("gives only what changed, and applying it gives the same result", () => {
    const after = { ...before, overlay: { ...before.overlay, scale: 2 }, hidden: [], gear: { Helmets: "h" } };
    const changes = changesBetween(before, after);
    expect(changes).toEqual({ overlay: { scale: 2 }, hidden: [], gear: { Gloves: null } });
    expect(applyChanges(before, changes)).toEqual(after);
    expect(changesBetween(before, { ...before })).toEqual({});
  });
  it("keeps the changes waiting to be saved together", () => {
    const pending = applyChanges<object>({ overlay: { scale: 2 } }, { overlay: { opacity: 0.5 }, textColors: { canRoll: "#fff" } });
    expect(pending).toEqual({ overlay: { scale: 2, opacity: 0.5 }, textColors: { canRoll: "#fff" } });
  });
});

it("starts each shortcut with the key the app has for it, and shows them all", () => {
  const list = rust.slice(rust.indexOf("\nshortcuts! {"), rust.indexOf("/// The second keys"));
  const said = Array.from(list.matchAll(/^    (\w+) = Binding::(?:(none)\(\)|alt\('(.)'\)|plain\("(\w+)", (0x\w+), "(\w+)"\));$/gm), ([, name, none, letter, code, vk, label]) => [
    name!.replace(/_(.)/g, (_, next: string) => next.toUpperCase()),
    none ? NO_BINDING : letter ? { code: `Key${letter}`, vk: letter.charCodeAt(0), modifiers: ["Alt"], label: `Alt + ${letter}` } : { code, vk: Number(vk), modifiers: [], label },
  ]);
  expect(said.length).toBe(list.match(/ = /g)!.length);
  expect(Object.fromEntries(said)).toEqual(DEFAULT_SHORTCUTS);
  expect([...SHORTCUTS, ...CHAT_SHORTCUTS].flatMap(({ shortcuts }) => shortcuts.map(({ id }) => id)).sort()).toEqual(Object.keys(DEFAULT_SHORTCUTS).sort());
});

describe("keys the user chooses", () => {
  const shortcut = (id: ShortcutId) => [...SHORTCUTS, ...CHAT_SHORTCUTS].flatMap(({ shortcuts }) => shortcuts).find((one) => one.id === id)!;
  const key = (code: string, label: string, ...modifiers: Binding["modifiers"]): Binding => ({ code, vk: 1, modifiers, label });
  const keys = { shortcuts: DEFAULT_SHORTCUTS, altShortcuts: { ...NO_SHORTCUTS, compare: key("KeyG", "Alt + G", "Alt") } };
  const taken = (id: ShortcutId, wanted: Binding, slot: "shortcuts" | "altShortcuts" = "shortcuts") => takenBy(keys, slot, shortcut(id), wanted)?.id;

  it("are not another shortcut's, by either of its keys", () => {
    expect(taken("tradeSite", DEFAULT_SHORTCUTS.modCheck)).toBe("modCheck");
    expect(taken("tradeSite", key("KeyG", "Alt + G", "Alt"))).toBe("compare");
    expect(taken("compare", key("KeyG", "Alt + G", "Alt"))).toBe("compare");
    expect(taken("compare", key("KeyG", "Alt + G", "Alt"), "altShortcuts")).toBeUndefined();
    expect(taken("tradeSite", NO_BINDING)).toBeUndefined();
  });
  it("can be the same to close the overlay and an offer, or where one is held", () => {
    expect(taken("closeOverlay", DEFAULT_SHORTCUTS.dismissOffer)).toBeUndefined();
    expect(taken("notepad", DEFAULT_SHORTCUTS.dismissOffer)).toBe("closeOverlay");
    expect(taken("keepOpen", DEFAULT_SHORTCUTS.modCheck)).toBeUndefined();
    expect(taken("notepad", DEFAULT_SHORTCUTS.keepOpen)).toBeUndefined();
  });
  it("come with a warning where they get in the way", () => {
    const warned = (id: ShortcutId, wanted: Binding) => warnings({ shortcuts: { ...NO_SHORTCUTS, [id]: wanted }, altShortcuts: NO_SHORTCUTS }, shortcut(id));
    expect(warned("notepad", key("KeyV", "Ctrl + V", "Ctrl"))[0]).toContain("paste");
    expect(warned("notepad", key("KeyC", "Ctrl + Alt + C", "Ctrl", "Alt"))[0]).toContain("item copy");
    expect(warned("tradeSite", key("F5", "F5"))[0]).toContain("go to your hideout");
    for (const fine of [warned("notepad", key("F5", "F5")), warned("tradeSite", key("MouseBack", "Mouse back")), warned("keepOpen", key("KeyV", "V")), warned("tradeSite", DEFAULT_SHORTCUTS.tradeSite)]) expect(fine).toEqual([]);
  });
});

describe("recorded shortcuts", () => {
  const press = (code: string, keyCode: number, key: string, mods: Partial<KeyboardEvent> = { altKey: true }) => ({ code, keyCode, key, ...mods }) as KeyboardEvent;
  const layout = new Map([["BracketLeft", "^"]]);

  it.each([
    ["QWERTY A", press("KeyA", 0x41, "a"), "KeyA", "Alt + A"],
    ["QWERTY ;", press("Semicolon", 0xba, ";"), "Semicolon", "Alt + ;"],
    ["AZERTY A", press("KeyQ", 0x41, "a"), "KeyA", "Alt + A"],
    ["AZERTY M", press("Semicolon", 0x4d, "m"), "KeyM", "Alt + M"],
    ["AZERTY ,", press("KeyM", 0xbc, ","), "Comma", "Alt + ,"],
    ["AZERTY &", press("Digit1", 0x31, "&"), "Digit1", "Alt + 1"],
    ["AZERTY ^", press("BracketLeft", 0xdd, "Dead"), "BracketRight", "Alt + ^"],
    ["AZERTY !", press("Slash", 0xdf, "!"), "Oem8", "Alt + !"],
    ["QWERTZ Z", press("KeyY", 0x5a, "z"), "KeyZ", "Alt + Z"],
    ["QWERTZ ß", press("Minus", 0xdb, "ß"), "BracketLeft", "Alt + ß"],
    ["numpad", press("Numpad1", 0x61, "1"), "Numpad1", "Alt + Num 1"],
    ["function key", press("F5", 0x74, "F5", {}), "F5", "F5"],
    ["input method", press("KeyA", 229, "Process"), "KeyA", "Alt + A"],
  ])("%s: the key typed is saved and shown", (_, e, code, label) => {
    expect(bindingFromKey(e, false, layout)).toEqual({ code, vk: e.keyCode, modifiers: e.altKey ? ["Alt"] : [], label });
  });
  it("keeps lone modifiers and mouse buttons as they are", () => {
    expect(bindingFromKey(press("AltRight", 0x12, "AltGraph"), true)).toEqual({ code: "AltRight", vk: 0x12, modifiers: [], label: "Alt" });
    expect(bindingFromKey(press("AltLeft", 0x12, "Alt"), false)).toBeNull();
    expect(bindingFromMouse({ button: 3, ctrlKey: true } as MouseEvent, false)).toEqual({ code: "MouseBack", vk: 5, modifiers: ["Ctrl"], label: "Ctrl + Mouse back" });
  });
});

it("reads a number typed with a comma or a dot", () => {
  expect(["300", " 1,5 ", "1.5", "", "  ", "x", "0"].map(numberOf)).toEqual([300, 1.5, 1.5, null, null, null, 0]);
});
