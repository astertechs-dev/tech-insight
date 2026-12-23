import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  outputDir: "../artifacts/e2e",
  reporter: [["list"], ["html", { outputFolder: "../artifacts/e2e-report", open: "never" }]],
  forbidOnly: !!process.env.CI,
  // どのテストも同じデータベースを使うので、1 つずつ実行する
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    locale: "ja-JP",
    trace: process.env.CI ? "retain-on-failure" : "off",
    // すでに入っているブラウザーを使うときに、その場所を渡す
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: "main", testIgnore: "outage.spec.ts" },
    // サービスを止めるテストは、ほかがすべて成功してから最後に実行する
    { name: "outage", testMatch: "outage.spec.ts", dependencies: ["main"] },
  ],
});
