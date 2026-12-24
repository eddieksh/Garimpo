import { afterEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null });
});
import { formatPrice } from "../market/prices";
import { percent } from "../market/rows";
import { language, writeNumber } from "./i18n";

afterEach(() => { language.value = "en"; });

it("writes numbers as the user does", () => {
  const all = () => [writeNumber(1234.5), writeNumber(0.00004), formatPrice(2.154), formatPrice(54270.4), percent(-12.44), percent(1400)];
  expect(all()).toEqual(["1,234.5", "0.00004", "2.15", "54,270", "-12.4%", "+1,400%"]);
  language.value = "pt";
  expect(all()).toEqual(["1.234,5", "0,00004", "2,15", "54.270", "-12,4%", "+1.400%"]);
});
