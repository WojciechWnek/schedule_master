import { defineConfig } from "vitest/config";

// Date helpers depend on the process time zone; pin one that has DST so the tests are the same everywhere.
export default defineConfig({ test: { globalSetup: ["./src/test-setup.ts"], include: ["src/**/*.test.ts"] } });
