import { expect, it } from "vitest";
import { asRatio, wholeOrder } from "./order";

const parts = [{ name: "Liquid Envy", count: 3 }];
it("finds the fewest whole numbers that keep the profit", () => {
  const order = wholeOrder(parts, [1 / 1.73], 2.08, "chaos")!;
  expect(order.buy[0]!.pay).toBeGreaterThanOrEqual(order.buy[0]!.count / 1.73);
  expect(order.get).toBeLessThanOrEqual(order.times * 2.08);
  expect(order.profit).toBe(order.get - order.cost);
  expect(order.profit / order.cost).toBeGreaterThan(0.16);
  expect(order.gold).toBe(order.times * 900 + order.get * 160);
});
it("asks for nothing when it doesn't pay, or when rounding eats it all", () => {
  // What the game really gave for Liquid Disgust.
  expect(wholeOrder(parts, [1 / 1.73], 1.6, "chaos")).toBeUndefined();
  expect(wholeOrder([{ name: "a", count: 1 }], [0.001], 0.0011, "chaos")).toBeUndefined();
});
it("adds up several things, each a whole number", () => {
  expect(wholeOrder([{ name: "Spark", count: 1 }, { name: "Cradle", count: 1 }], [16.5, 9.2], 31, "chaos")).toMatchObject({ times: 2, buy: [{ count: 2, pay: 33 }, { count: 2, pay: 19 }], get: 62, profit: 10 });
});
it("writes a ratio as the game does", () => {
  expect([asRatio(1, 1 / 1.73), asRatio(1.6, 1), asRatio(1, 18.05), asRatio(1, 1)]).toEqual(["1.73 : 1", "1.60 : 1", "1 : 18.05", "1.00 : 1"]);
});
