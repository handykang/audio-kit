/// <reference types="vitest/config" />
// Vite is only used to run Vitest. The library itself is built with `tsc`
// (see tsconfig.build.json), one ESM file per module, so bundlers can
// tree-shake each subpath.
import { defineConfig } from "vite";

export default defineConfig({
  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{js,ts,jsx,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/**/*.test.{js,ts,jsx,tsx}",
        "src/**/index.{js,ts,jsx,tsx}",
        "src/test-utils/**",
      ],
      reporter: ["text", "json-summary"],
      reportsDirectory: "./coverage",
    },
  },
});
