import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import vite from "./vite.config.ts";

export default mergeConfig(vite, defineConfig({
  // A test that shows a component starts with "@vitest-environment view".
  resolve: { alias: { "vitest-environment-view": fileURLToPath(new URL("./src/testing/view-environment.ts", import.meta.url)) } },
}));
