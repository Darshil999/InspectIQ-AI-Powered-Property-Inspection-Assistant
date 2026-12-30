import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { environment: "node", include: ["eval/run.test.ts"], testTimeout: 240000 },
});
