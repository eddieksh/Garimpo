// What is in a field of a form, from its event.

export const textIn = (event: Event): string => (event.target as HTMLInputElement).value;
/** "2,5" as Brazilians write it too. Undefined: nothing, or no number. */
export function numberIn(event: Event): number | undefined {
  const text = textIn(event).trim();
  const value = Number(text.replace(",", "."));
  return text && Number.isFinite(value) ? value : undefined;
}
