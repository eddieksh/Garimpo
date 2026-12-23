/** The item's colours, which the overlay takes for its title or its edge. */
import type { ItemCheck } from "../options/settings";

export interface ItemColours { grade?: string; score?: string }

/**
 * Each view says its item's colours, and null when it leaves. The next view speaks before the one before
 * it has left: its colours stay.
 */
export function lastToSpeak(change: (colours: ItemColours) => void) {
  let last = "";
  return (view: string, colours: ItemColours | null) => {
    if (!colours && view !== last) return;
    last = colours ? view : "";
    change(colours ?? {});
  };
}

export function colourOf(place: "title" | "border", { grade, score }: ItemColours, options?: Pick<ItemCheck, "gradeFrame" | "scoreFrame">): string | undefined {
  return (options?.gradeFrame === place && grade) || (options?.scoreFrame === place && score) || undefined;
}
