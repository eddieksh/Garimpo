import { expect, it } from "vitest";
import titleBar from "./components/TitleBar.vue?raw";
import { BOTTOM_PLACES, TOP_PLACES } from "./places";
import mainView from "./views/MainView.vue?raw";

// No component mount harness exists, so this checks the wiring in the sources.
it("the title bar's back arrow only returns to the overlay that opened the options or help", () => {
  expect(titleBar).toMatch(/v-if="backOpen"[\s\S]*?:aria-label="t\('Back'\)"[\s\S]*?@click="\$emit\('back'\)"/);
  expect(mainView).toContain(':back-open="!!openedFrom?.fromOverlay && (optionsOpen || helpOpen)"');
  expect(mainView).toContain('@back="optionsOpen = helpOpen = false"');
  // Choosing a view in the menu stays in the main window.
  expect(mainView).toMatch(/function go\(to: Place\) \{\s*openedFrom\.value = null;/);
});
it("every view of the menu is reachable", () => {
  expect([...TOP_PLACES, ...BOTTOM_PLACES].map((p) => p.id)).toEqual(["home", "hunter", "market", "profit", "item", "maps", "wealth", "notepad", "help", "options"]);
  // The notepad hotkey still opens it.
  expect(mainView).toContain('listen("open-notepad", openNotepad)');
});
