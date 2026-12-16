import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 30000,
  expect: { timeout: 4000 },
  use: {
    baseURL: "http://127.0.0.1:5189",
    channel: process.env.TEST_BROWSER || "msedge",
    actionTimeout: 5000,
  },
  globalSetup: "./tests/server.js",
});
