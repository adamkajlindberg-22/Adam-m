import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["packages/**/*.test.ts", "tools/**/*.test.ts", "apps/*/lib/**/*.test.ts", "apps/web/preview/**/*.test.ts", "apps/mobile/test/**/*.test.ts"] } });
