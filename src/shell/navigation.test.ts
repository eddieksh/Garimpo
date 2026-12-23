import { expect, it, vi } from "vitest";
import { useNavigation } from "./navigation";
import { BOTTOM_PLACES, TOP_PLACES } from "./places";

function start() {
  const back = vi.fn();
  return { back, nav: useNavigation(back) };
}

it("goes back to the overlay that opened the options, and to where the window was", () => {
  const { back, nav } = start();
  nav.go("market");
  nav.open("options", { fromOverlay: true, wasVisible: true });
  nav.open("help", { fromOverlay: true, wasVisible: true });
  expect([nav.place.value, nav.canGoBack.value]).toEqual(["help", true]);
  nav.back();
  expect([nav.place.value, nav.canGoBack.value]).toEqual(["market", false]);
  expect(back.mock.calls).toEqual([[false]]);
});
it("puts the window away when the overlay is what showed it", () => {
  const { back, nav } = start();
  nav.open("options", { fromOverlay: true, wasVisible: false });
  nav.back();
  expect(back.mock.calls).toEqual([[true]]);
});
it("the overlay stays closed once the user goes elsewhere, or closes the window", () => {
  for (const move of ["go", "leave"] as const) {
    const { back, nav } = start();
    nav.open("options", { fromOverlay: true, wasVisible: false });
    if (move === "go") nav.go("maps"); else nav.leave();
    nav.back();
    expect([nav.canGoBack.value, back.mock.calls.length]).toEqual([false, 0]);
  }
});
it("opened from the tray, there is nothing to go back to", () => {
  const { nav } = start();
  nav.open("options", null);
  expect(nav.canGoBack.value).toBe(false);
});
it("opens at home the next time, or still in Wealth", () => {
  const { nav } = start();
  nav.go("hunter");
  nav.leave();
  expect(nav.place.value).toBe("home");
  nav.go("wealth");
  nav.leave();
  expect(nav.place.value).toBe("wealth");
});
it("only goes to places that exist, all in the menu", () => {
  const { nav } = start();
  nav.goTo("nowhere");
  expect(nav.place.value).toBe("home");
  for (const { id } of [...TOP_PLACES, ...BOTTOM_PLACES]) {
    nav.goTo(id);
    expect(nav.place.value).toBe(id);
  }
});
