// @vitest-environment view
import { beforeEach, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { click, createViewApp, ViewNode } from "../testing/view-nodes";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { check: vi.fn(), relaunch: vi.fn() };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => ({})) }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: calls.check }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: calls.relaunch }));

const { default: UpdateButton } = await import("./UpdateButton.vue");
const { updateState } = await import("./updates");
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
function open() {
  const root = new ViewNode("root");
  createViewApp(UpdateButton as Component).mount(root);
  return { root, button: () => root.all("button")[0] };
}
beforeEach(() => {
  calls.check.mockReset();
  calls.relaunch.mockReset();
  Object.assign(updateState, { available: null, checking: false, progress: null, message: "", failed: false });
});

it("looks for a version and says when there is none", async () => {
  calls.check.mockResolvedValue(null);
  const { root, button } = open();
  expect(button().text).toContain("Update app");
  await click(button());
  await flush();
  expect(calls.check).toHaveBeenCalledTimes(1);
  expect(root.all("p", "message")[0].text).toBe("Garimpo is up to date.");
});

it("installs the version found on the second press, then restarts", async () => {
  const downloadAndInstall = vi.fn(async () => {});
  calls.check.mockResolvedValue({ version: "9.9.9", downloadAndInstall });
  const { button } = open();
  await click(button());
  await flush();
  expect(button().text).toContain("Install 9.9.9");
  expect(downloadAndInstall).not.toHaveBeenCalled();
  await click(button());
  await flush();
  expect(downloadAndInstall).toHaveBeenCalledTimes(1);
  expect(calls.relaunch).toHaveBeenCalledTimes(1);
});

it("says so when the check fails, and can be pressed again", async () => {
  calls.check.mockRejectedValue(new Error("404"));
  const { root, button } = open();
  await click(button());
  await flush();
  expect(root.all("p", "message")[0].text).toBe("Couldn't check for updates.");
  expect(button().props.disabled).toBe(false);
});

it("no version published yet: said as such, not as a failure", async () => {
  calls.check.mockRejectedValue("Could not fetch a valid release JSON from the remote");
  const { root, button } = open();
  await click(button());
  await flush();
  expect(root.all("p", "message")[0].text).toBe("No published version was found yet.");
});
