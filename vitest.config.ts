import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    include: ["tests/**/*.test.ts"],
    // Without this, a `?raw` import of a .css file resolves to an empty string, so
    // tests/pwa.test.ts could not guard the phone-layout rules in src/style.css.
    css: true,
  },
});
