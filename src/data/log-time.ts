/** "2026/12/13 20:50:08", as the game's log writes it: the clock of this computer. Undefined for anything else. */
export function logTime(text: string): number | undefined {
  const [, year, month, ...rest] = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text) ?? [];
  if (!year) return undefined;
  const [day, hour, minute, second] = rest.map(Number);
  return new Date(+year, +month! - 1, day, hour, minute, second).getTime();
}
