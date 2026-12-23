import { expect, it } from "vitest";
import { EDGES, Hold, type Edge } from "./note-pointer";

const start = { x: 100, y: 200, width: 320, height: 180 };
const at = (screenX: number, screenY: number) => ({ screenX, screenY });
const hold = (edge?: Edge, scale = 1) => new Hold(at(500, 500), start, scale, edge);

it("moves with the mouse, in the screen's pixels", () => {
  expect(hold().to(at(550, 480))).toEqual({ ...start, x: 150, y: 180 });
  expect(hold(undefined, 1.5).to(at(510, 510))).toEqual({ ...start, x: 115, y: 215 });
  for (const unknown of [0, NaN]) expect(hold(undefined, unknown).to(at(510, 510))).toEqual({ ...start, x: 110, y: 210 });
});
it("takes a click for a click, and a drag for a drag to its end", () => {
  const held = hold();
  expect([held.to(at(500, 500)), held.to(at(502, 502)), held.moved]).toEqual([undefined, undefined, false]);
  held.to(at(510, 500));
  expect([held.to(at(500, 500)), held.moved]).toEqual([start, true]);
});
it("grows on the side that is held, and the other one stays", () => {
  const grown = Object.fromEntries(EDGES.map((edge) => [edge, hold(edge).to(at(460, 520))]));
  expect(grown).toEqual({
    e: { ...start, width: 280 },
    w: { ...start, x: 60, width: 360 },
    s: { ...start, height: 200 },
    n: { ...start, y: 220, height: 160 },
    se: { ...start, width: 280, height: 200 },
    ne: { x: 100, y: 220, width: 280, height: 160 },
    sw: { x: 60, y: 200, width: 360, height: 200 },
    nw: { x: 60, y: 220, width: 360, height: 160 },
  });
  expect(hold("e", 1.5).to(at(540, 500))!.width).toBe(380);
});
it("stops at its limits, with the other side in place", () => {
  expect(hold("nw").to(at(5000, 5000))).toEqual({ x: 260, y: 300, width: 160, height: 80 });
  expect(hold("nw").to(at(-5000, -5000))).toEqual({ x: 420 - 1600, y: 380 - 1200, width: 1600, height: 1200 });
});
