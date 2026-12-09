import { defineConfig } from "vitest/config";
import path from "node:path";

/** Only for scripts/capture: one live read saved as a replay file. Not part of pnpm test. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["scripts/capture/**/*.capture.ts"], environment: "node", testTimeout: 180_000 },
});
