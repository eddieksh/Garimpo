// A view put on the page of view-nodes.ts, which has to go without a warning of Vue's from start to end.
import type { Component } from "vue";
import { expect } from "vitest";
import { createViewApp, ViewNode } from "./view-nodes";

/** Until what was asked of the app has been answered. */
export async function settled() {
  for (let turn = 0; turn < 6; turn++) await new Promise((resolve) => setTimeout(resolve, 0));
}

export async function mounted(view: unknown, props: Record<string, unknown>) {
  const root = new ViewNode("root");
  const app = createViewApp(view as Component, props as never);
  const complaints: string[] = [];
  app.config.warnHandler = (warning) => { complaints.push(warning); };
  app.config.errorHandler = (error) => { complaints.push(String(error)); };
  app.mount(root);
  await settled();
  expect(complaints).toEqual([]);
  return { root, close() { app.unmount(); expect(complaints).toEqual([]); } };
}

export const only = <T>(all: T[]): T => {
  expect(all).toHaveLength(1);
  return all[0]!;
};
