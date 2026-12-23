/**
 * The overlay's own window: as large as what it shows, up to the game's height, and where overlay.rs
 * puts it, until the user takes it: moved, resized (which sizes the text too) or pinned.
 */
import { nextTick, onMounted, onUnmounted, ref, type Ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, LogicalSize, PhysicalPosition } from "@tauri-apps/api/window";

export const COLUMN = 520;
/** A resize this soon after one made here is its echo, not the user's. */
const ECHO = 600;
const SETTLED = 400;
/** What keeps the mouse for itself when it is pressed there. */
const CONTROLS = "button, input, select, textarea, label, a, summary, [role='button']";

export type Edge = Parameters<ReturnType<typeof getCurrentWindow>["startResizeDragging"]>[0];

export interface Contents {
  panel: Ref<HTMLElement | null>;
  /** Room beside the columns, in pixels, at the usual size. */
  extra: () => number;
  /** two: side by side; tall: only when one is too high for the game. */
  columns: () => "one" | "tall" | "two";
  scale: () => number;
  saveScale: (scale: number) => Promise<unknown>;
  /** The read of the screen that is shown: it may be over. */
  session: () => number | undefined;
}

export function useOverlayWindow({ panel, extra, columns: wanted, scale, saveScale, session }: Contents) {
  const columns = ref(1);
  const zoom = ref(1);
  const pinned = ref(false);
  /** Was pinned: its place and width are the user's until it closes. */
  const taken = ref(false);
  const moving = ref(false);
  const visible = ref(false);

  const width = () => (COLUMN * columns.value + extra()) * zoom.value;

  // What was begun for one opening is dropped once it closes, or opens anew.
  let opening = 0;
  let gone = false;
  const stillOpen = () => {
    const mine = opening;
    return () => !gone && visible.value && mine === opening;
  };

  let echoUntil = 0;
  const expectEcho = () => { echoUntil = performance.now() + ECHO; };

  /** All of it, with its borders, were there no limit. */
  function height(): number {
    const box = panel.value;
    if (!box) return 0;
    const set = box.style.height;
    if (taken.value) box.style.height = "auto";
    const all = Math.ceil(box.scrollHeight + box.offsetHeight - box.clientHeight) + 1;
    box.style.height = set;
    return all;
  }

  /** Where it was put, to know whether the user's resize moved it too. */
  let put = { x: NaN, y: NaN };
  async function fit(contentWidth: number, contentHeight: number) {
    expectEcho();
    await invoke("show_overlay", { contentWidth, contentHeight, ocrSession: session() });
    put = await getCurrentWindow().outerPosition();
  }

  /** `again`: the same thing, changed; what the user clicked stays where it is. */
  async function open(again = false) {
    if (gone) return;
    opening++;
    visible.value = true;
    const current = stillOpen();
    if (pinned.value) return fit(window.innerWidth, window.innerHeight);

    taken.value = false;
    zoom.value = scale();
    const how = wanted();
    if (how === "two") columns.value = COLUMN * 2 * zoom.value <= window.screen.availWidth * 0.75 ? 2 : 1;
    else if (!again || how === "one") columns.value = 1;
    await nextTick();
    const most = await invoke<number>("overlay_max_height");
    if (current() && how === "tall" && columns.value === 1 && height() > most) {
      columns.value = 2;
      await nextTick();
    }
    if (current()) await fit(width(), Math.min(height(), most));
  }

  /** What it shows has another size now. */
  async function refit() {
    if (!visible.value) return;
    if (!taken.value) return open(true);
    expectEcho();
    await invoke("fit_overlay_height", { contentHeight: height() });
  }

  function closed() {
    opening++;
    visible.value = pinned.value = taken.value = moving.value = false;
    window.clearTimeout(settling);
  }
  async function close() {
    opening++;
    visible.value = false;
    window.clearTimeout(settling);
    await invoke("hide_overlay");
  }

  async function togglePin() {
    pinned.value = !pinned.value;
    taken.value ||= pinned.value;
    await invoke("set_overlay_pinned", { pinned: pinned.value });
  }

  // ---- The user resizes it, by an edge
  let settling: number | undefined;
  function resized() {
    // A window that isn't shown yet is resized by Windows alone.
    if (!visible.value || (!taken.value && performance.now() < echoUntil)) return;
    zoom.value *= window.innerWidth / width();
    window.clearTimeout(settling);
    const current = stillOpen();
    settling = window.setTimeout(async () => {
      if (!current()) return;
      if (Number.isFinite(zoom.value) && Math.abs(zoom.value - scale()) > 0.01) await saveScale(zoom.value);
      const at = await getCurrentWindow().outerPosition();
      if (!current()) return;
      if (taken.value || at.x !== put.x || at.y !== put.y) await invoke("remember_overlay_position");
      if (!taken.value) await open();
    }, SETTLED);
  }
  const resizeFrom = (edge: Edge) => getCurrentWindow().startResizeDragging(edge);

  /** Something was added beside the columns, or taken away: the text keeps its size. */
  async function widen() {
    if (!taken.value) return;
    expectEcho();
    await getCurrentWindow().setSize(new LogicalSize(width(), window.innerHeight));
  }

  // ---- The user moves it, by anything that isn't a control. Not by Windows' own way, which would show
  // the "move" pointer before anything is pressed.
  let from: { mouse: [number, number]; x: number; y: number } | null = null;
  let moved = false;
  let frame = 0;
  async function grab(event: PointerEvent) {
    if (event.button !== 0 || (event.target as Element).closest(CONTROLS)) return;
    panel.value?.setPointerCapture(event.pointerId);
    moving.value = true;
    moved = false;
    from = null;
    const { x, y } = await getCurrentWindow().outerPosition();
    from = { mouse: [event.screenX, event.screenY], x, y };
  }
  function move({ screenX, screenY }: PointerEvent) {
    if (!moving.value || !from) return;
    moved = true;
    const { mouse, x, y } = from;
    const pixels = window.devicePixelRatio;
    const to = new PhysicalPosition(Math.round(x + (screenX - mouse[0]) * pixels), Math.round(y + (screenY - mouse[1]) * pixels));
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { getCurrentWindow().setPosition(to).catch(() => {}); });
  }
  function drop({ pointerId }: PointerEvent) {
    if (!moving.value) return;
    moving.value = false;
    panel.value?.releasePointerCapture(pointerId);
    // Once the last move is made.
    if (moved) window.setTimeout(() => { invoke("remember_overlay_position").catch(() => {}); }, 70);
  }

  /** A tooltip higher than the window (AppTooltip.vue). It is made to fit again when the tooltip goes. */
  async function makeRoom(event: Event) {
    if (!visible.value || taken.value) return;
    const current = stillOpen();
    const most = await invoke<number>("overlay_max_height");
    if (!current()) return;
    const high = Math.min(Math.max(height(), (event as CustomEvent<{ height: number }>).detail.height), most);
    if (Math.abs(high - window.innerHeight) >= 2) await fit(window.innerWidth, high);
  }

  onMounted(() => {
    window.addEventListener("resize", resized);
    window.addEventListener("tooltip-space", makeRoom);
  });
  onUnmounted(() => {
    gone = true;
    closed();
    window.removeEventListener("resize", resized);
    window.removeEventListener("tooltip-space", makeRoom);
  });

  return { columns, zoom, pinned, taken, moving, visible, width, open, refit, close, closed, togglePin, widen, resizeFrom, grab, move, drop };
}
