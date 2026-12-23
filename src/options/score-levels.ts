import type { ScoreLevel } from "./settings";

/** Those of src-tauri/src/settings/model.rs. A usual rare has six modifiers of the fourth or fifth tier: some 360 points. */
export const DEFAULT_LEVELS: ScoreLevel[] = [
  { min: null, max: 300, label: "Bad gear", color: "#ff8a8a", listing: "dim" },
  { min: 300, max: 420, label: "Good gear", color: "#f0a65a", listing: "normal" },
  { min: 420, max: null, label: "Awesome gear", color: "#8fd6a8", listing: "highlight" },
];

/** What is typed in a box for a number, with a comma or a dot. Null: nothing, or no number. */
export function numberOf(typed: string): number | null {
  const number = typed.trim() ? Number(typed.replace(",", ".")) : NaN;
  return Number.isFinite(number) ? number : null;
}
