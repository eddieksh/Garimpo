// A note: its text, and what is saved next to it (src-tauri/src/notes/model.rs has the same).

export type NoteMode = "text" | "bullets" | "tasks";
export type Priority = "none" | "low" | "normal" | "high";
export interface NoteLine { text: string; checked: boolean; priority: Priority }

/** On the screen. Its place and size are in the screen's pixels, its text's in the page's. */
export interface NoteAppearance {
  pinned: boolean;
  font: "sans-serif" | "serif" | "monospace";
  size: number;
  color: string;
  background: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface NoteDetails { mode: NoteMode; lines: NoteLine[]; appearance: NoteAppearance; title: string; showTitle: boolean }
export interface Note extends NoteDetails { text: string }

/** What a note can be set to. */
export const LIMITS = { size: [12, 72], width: [160, 1600], height: [80, 1200] } as const;
export const LONGEST_TITLE = 80;
export const PRIORITY_SIGNS: Record<Priority, string> = { none: "", low: "▽", normal: "◆", high: "▲" };

export const newLine = (text = ""): NoteLine => ({ text, checked: false, priority: "none" });

const USUAL: NoteAppearance = { pinned: false, font: "sans-serif", size: 20, color: "#e8e2d0", background: 0.8, x: 80, y: 80, width: 320, height: 180 };

/** As saved, by any version: what is missing has its usual value. */
export function noteFrom(text: string, saved: Partial<NoteDetails> = {}): Note {
  return { mode: "text", lines: [], title: "", showTitle: false, ...saved, appearance: { ...USUAL, ...saved.appearance }, text };
}

/** A new one: its text alone over the game, with nothing behind. */
export const newNote = (): Note => noteFrom("", { appearance: { ...USUAL, background: 0 } });

/** On one line, and no longer than what is kept. */
export const cleanTitle = (typed: string) => Array.from(typed.replace(/\p{Cc}/gu, "")).slice(0, LONGEST_TITLE).join("");

/** The first list made of a note is of its text's lines. Its text stays, for when it is one again. */
export function inMode(note: Note, mode: NoteMode): Note {
  const first = mode !== "text" && !note.lines.length && note.text;
  return { ...note, mode, lines: first ? note.text.split("\n").map((text) => newLine(text)) : note.lines };
}

/** A text is copied as it is, to the last space: it may be a regex. */
export function asText({ mode, text, lines }: Note): string {
  if (mode === "text") return text;
  const mark = ({ checked }: NoteLine) => (mode === "bullets" ? "•" : checked ? "[x]" : "[ ]");
  return lines.map((line) => [mark(line), PRIORITY_SIGNS[line.priority], line.text].filter(Boolean).join(" ")).join("\n");
}

export const isEmpty = ({ text, lines, title }: Note) => !text && !title && !lines.some((line) => line.text);

/** A number typed in the note's options, within its limits. */
export function within(option: keyof typeof LIMITS, typed: number): number {
  const [least, most] = LIMITS[option];
  return Number.isFinite(typed) ? Math.min(most, Math.max(least, typed)) : USUAL[option];
}
