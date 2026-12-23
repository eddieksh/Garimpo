// The search of the options goes by what is on the pages, in the user's language.

/** "Opções" is found by "opcoes". */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const LINES = "label, li, p, h3, tr, summary, option, .row, .shortcut";
/** Enough to go through: a letter alone is on every line. */
const MOST = 200;

/** The smallest lines of a page that have the text. */
export function linesWith(page: Element, text: string): Element[] {
  const has = (element: Element) => plain(element.textContent ?? "").includes(text);
  const lines = Array.from(page.querySelectorAll(LINES)).filter(has);
  const around = new Set<Element | null>();
  for (const line of lines) for (let up = line.parentElement; up && up !== page && !around.has(up); up = up.parentElement) around.add(up);
  return lines.filter((line) => !around.has(line)).slice(0, MOST);
}
