// The keys and mouse buttons of the shortcuts, as src-tauri/src/settings/keys.rs has them.

export type Modifier = "Ctrl" | "Alt" | "Shift";
export interface Binding {
  /** What it types on a QWERTY keyboard ("KeyV", "F5", "AltLeft"), whatever the user's; or "MouseLeft" and the like. "": none. */
  code: string;
  /** Windows' number for it. */
  vk: number;
  modifiers: Modifier[];
  /** As the user reads it. */
  label: string;
}

export const NO_BINDING: Binding = { code: "", vk: 0, modifiers: [], label: "Not set" };
const bind = (code: string, vk: number, name: string, modifiers: Modifier[] = []): Binding => ({ code, vk, modifiers, label: [...modifiers, name].join(" + ") });
const alt = (letter: string) => bind(`Key${letter}`, letter.charCodeAt(0), letter, ["Alt"]);
/** The game's own, that shows the names of what is on the ground. */
export const NAMES_KEY = bind("AltLeft", 0x12, "Alt");

/** What each shortcut starts with. */
export const DEFAULT_SHORTCUTS = {
  modCheck: alt("V"),
  modCheckSticky: NO_BINDING,
  keepOpen: bind("AltLeft", 0x12, "Alt"),
  closeOverlay: bind("Escape", 0x1b, "Escape"),
  showWindow: NO_BINDING,
  tradeSearch: alt("F"),
  tradeSite: alt("T"),
  hideout: bind("F5", 0x74, "F5"),
  screenRead: alt("B"),
  compare: NO_BINDING,
  advancedCrafting: NO_BINDING,
  advancedTrading: NO_BINDING,
  notepad: NO_BINDING,
  buyOffer: bind("F6", 0x75, "F6"),
  dismissOffer: bind("Escape", 0x1b, "Escape"),
};
export type ShortcutId = keyof typeof DEFAULT_SHORTCUTS;
export type Shortcuts = Record<ShortcutId, Binding>;
export const NO_SHORTCUTS = Object.fromEntries(Object.keys(DEFAULT_SHORTCUTS).map((id) => [id, NO_BINDING])) as Shortcuts;

// ---- What the user pressed. A browser's `code` is a place on the keyboard: the A of a French one is "KeyQ". Its `keyCode` is
// Windows' number for what the key types.

/** What each place types: navigator.keyboard.getLayoutMap(). */
export type KeyboardLayout = { get(place: string): string | undefined };

const PUNCTUATION = new Map([
  [0xba, "Semicolon"], [0xbb, "Equal"], [0xbc, "Comma"], [0xbd, "Minus"], [0xbe, "Period"], [0xbf, "Slash"], [0xc0, "Backquote"],
  [0xdb, "BracketLeft"], [0xdc, "Backslash"], [0xdd, "BracketRight"], [0xde, "Quote"], [0xdf, "Oem8"], [0xe2, "IntlBackslash"],
]);
/** The places where a layout can put something else: not F5, the arrows or the numeric pad. */
const MOVABLE = new RegExp(`^(Key.|Digit.|Intl.+|${[...PUNCTUATION.values()].join("|")})$`);

function codeOf({ code, keyCode }: KeyboardEvent): string {
  if (!MOVABLE.test(code)) return code;
  const typed = String.fromCharCode(keyCode);
  if (/^[A-Z]$/.test(typed)) return `Key${typed}`;
  if (/^\d$/.test(typed)) return `Digit${typed}`;
  return PUNCTUATION.get(keyCode) ?? code;
}

const MODIFIER = /^(Control|Alt|Shift)(Left|Right)$/;
export const isModifierCode = (code: string) => MODIFIER.test(code);

function nameOf({ code: place, key }: KeyboardEvent, code: string, layout?: KeyboardLayout): string {
  const modifier = MODIFIER.exec(code)?.[1];
  if (modifier) return modifier.replace("Control", "Ctrl");
  const [, kind, rest] = /^(Key|Digit|Numpad)(.+)$/.exec(code) ?? [];
  if (kind) return kind === "Numpad" ? `Num ${rest}` : rest!;
  if (code === "Space") return code;
  // An accent key types nothing by itself. And no key types the "SS" that a capital "ß" is.
  const typed = key === "Dead" ? layout?.get(place) : [...key].length === 1 ? key : undefined;
  return (typed === "ß" ? typed : typed?.toUpperCase()) || code;
}

const held = ({ ctrlKey, altKey, shiftKey }: KeyboardEvent | MouseEvent): Modifier[] =>
  ([["Ctrl", ctrlKey], ["Alt", altKey], ["Shift", shiftKey]] as [Modifier, boolean][]).flatMap(([name, down]) => (down ? [name] : []));

/** `alone`: for a key that is held, a modifier too, and nothing with it. Null: only a modifier so far. */
export function bindingFromKey(event: KeyboardEvent, alone: boolean, layout?: KeyboardLayout): Binding | null {
  if (!alone && isModifierCode(event.code)) return null;
  const code = codeOf(event);
  return bind(code, event.keyCode, nameOf(event, code, layout), alone ? [] : held(event));
}

/** By the browser's number for them. */
const BUTTONS: [code: string, vk: number, name: string][] = [
  ["MouseLeft", 1, "Left click"], ["MouseMiddle", 4, "Middle click"], ["MouseRight", 2, "Right click"], ["MouseBack", 5, "Mouse back"], ["MouseForward", 6, "Mouse forward"],
];
/** Null: a click the game can't do without. */
export function bindingFromMouse(event: MouseEvent, alone: boolean): Binding | null {
  const button = BUTTONS[event.button];
  const modifiers = alone ? [] : held(event);
  if (!button || (!alone && !modifiers.length && /Left|Right/.test(button[0]))) return null;
  return bind(...button, modifiers);
}
