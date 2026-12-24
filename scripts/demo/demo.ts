// Any window of Garimpo in a browser, with made-up answers for what Windows, the game and the sites would say. It is to
// look at a page while it is written, and for the pictures of the README.
//
//   npx vite --port 1420   →   http://localhost:1420/scripts/demo/index.html?view=overlay&item=rare-gloves
//
//   view      the window: "main" (as it is without), "overlay", "dock", "offer", "note", "labels"
//   place     a page of the main window: "wealth"
//   item      for the overlay: a file of src/item/fixtures or one of items.ts; "none": no item was under the mouse
//   show      what the key pressed on it is for: "item" or "price"
//   replace   a text of the item's, and another for it: ["Corrupted", ""]
//   settings  what the user set, over what they start with: {"prices":{"units":["divine"]}}
//   answers   what a command answers: {"trade_login_status":true}
//
// A script that drives the browser may set window.DEMO to functions that answer commands, with real prices for instance.

import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { createApp } from "vue";
import { BOTTOM_PLACES, TOP_PLACES } from "../../src/shell/places";
import { answersOf } from "./answers";
import { itemText } from "./items";
import { keepWealth } from "./wealth";

const asked = new URLSearchParams(location.search);
const json = (name: string, otherwise: unknown) => JSON.parse(asked.get(name) ?? "null") ?? otherwise;
const view = asked.get("view") ?? "main";

mockWindows(view);
const answers = { ...answersOf(json("settings", {})), ...Object.fromEntries(Object.entries(json("answers", {})).map(([command, answer]) => [command, () => answer])), ...(window as { DEMO?: object }).DEMO };
mockIPC((command, about) => answers[command]?.(about as never) ?? null, { shouldMockEvents: true });
keepWealth();

document.documentElement.classList.add(`demo-${view}`);
// It reads what the window has kept as soon as it is imported.
const { default: App } = await import("../../src/shell/App.vue");
createApp(App).mount("#app");

const soon = () => new Promise((resolve) => setTimeout(resolve, 300));
await soon();
const place = asked.get("place"), item = asked.get("item");
if (place) {
  // The button that updates the app is between the two groups.
  const buttons = [...document.querySelectorAll<HTMLElement>("nav button")];
  const links = [...buttons.slice(0, TOP_PLACES.length), ...buttons.slice(-BOTTOM_PLACES.length)];
  links[[...TOP_PLACES, ...BOTTOM_PLACES].findIndex(({ id }) => id === place)]?.click();
}
if (item) {
  const [before, after] = json("replace", ["", ""]);
  const copied = item === "none" ? { error: "No item" } : { text: itemText(item).replace(before, after) };
  await emit("item-copy", { show: asked.get("show") ?? "item", window: view, ...copied });
}
await soon();
document.title = "ready";
