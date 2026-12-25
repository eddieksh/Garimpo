// The views of the main window: its menu (SideNav.vue) and the floating bar (DockView.vue).
import type { IconName } from "../ui/icons";

export type Place = "home" | "hunter" | "market" | "profit" | "demand" | "item" | "maps" | "wealth" | "notepad" | "help" | "options";
export interface PlaceLink { id: Place; icon: IconName; name: string }

export const TOP_PLACES: readonly PlaceLink[] = [
  { id: "home", icon: "house", name: "Home" },
  { id: "hunter", icon: "crosshair", name: "Hunter" },
  { id: "market", icon: "trending-up", name: "Market" },
  { id: "profit", icon: "coins", name: "Craft profit" },
  { id: "demand", icon: "hammer", name: "In demand" },
  { id: "item", icon: "search", name: "Item" },
  { id: "maps", icon: "map", name: "Maps" },
  { id: "wealth", icon: "vault", name: "Wealth" },
  { id: "notepad", icon: "notebook-pen", name: "Notepad" },
];
export const BOTTOM_PLACES: readonly PlaceLink[] = [
  { id: "help", icon: "circle-question-mark", name: "Help" },
  { id: "options", icon: "settings", name: "Options" },
];
export const isPlace = (id: unknown): id is Place => [...TOP_PLACES, ...BOTTOM_PLACES].some((p) => p.id === id);
