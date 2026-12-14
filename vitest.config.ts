import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets tests import components that use the app's "@/..." paths (tsconfig "paths").
export default defineConfig({
  resolve: { alias: [{ find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) }] },
});
