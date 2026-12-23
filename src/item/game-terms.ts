// Words of a modifier worth a short explanation. Only what is certain is explained.

/** Term -> its explanation, in English (translated when shown). */
export const GAME_TERMS: ReadonlyMap<string, string> = new Map(
  ["Fire", "Cold", "Lightning"].map((element) => [`${element.toLowerCase()} damage`, `${element} is an elemental damage type.`]),
);

export interface TextPart { text: string; definition?: string }

/** The text cut around its known terms; joined again, it is the same text. */
export function gameTermParts(text: string): TextPart[] {
  const known = new RegExp(`\\b(${[...GAME_TERMS.keys()].join("|")})\\b`, "i");
  return text.split(known).filter((part) => part !== "").map((part) => ({ text: part, definition: GAME_TERMS.get(part.toLowerCase()) }));
}
