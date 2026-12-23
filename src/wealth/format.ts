// How the amounts and the times of Wealth are written.

import { language } from "../i18n/i18n";

const SMALLEST = 0.005;
const decimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
/** With two decimals at most. A little isn't nothing: "<0.01". */
export function amount(value: number): string {
  if (Math.abs(value) >= SMALLEST) return decimals.format(value);
  return value > 0 ? "<0.01" : "0";
}
export const gained = (value: number) => (value >= SMALLEST ? "+" : "") + amount(value);

const twoDigits = (value: number) => `${value}`.padStart(2, "0");
/** "45 s", "12 min", "1 h 02 min". */
export function lasting(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const all = Math.round(seconds / 60);
  const [hours, minutes] = [Math.floor(all / 60), all % 60];
  return hours ? `${hours} h ${twoDigits(minutes)} min` : `${minutes} min`;
}

const MONTHS = { en: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), pt: "jan fev mar abr mai jun jul ago set out nov dez".split(" ") };
/** "20 Dec 17:25", and the year too where it isn't that of `today`. */
export function moment(at: number, today = Date.now()): string {
  const date = new Date(at);
  const year = date.getFullYear();
  const day = [date.getDate(), MONTHS[language.value][date.getMonth()], ...(year === new Date(today).getFullYear() ? [] : [year])];
  return `${day.join(" ")} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}
