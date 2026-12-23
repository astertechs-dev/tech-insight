import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

function compose(...args: string[]) {
  execFileSync("docker", ["compose", ...args], { stdio: "pipe" });
}

test.skip(
  !process.env.COMPOSE_PROJECT_NAME,
  "開発用のデータベースを止めないように、make ci-compose で動かしたときだけ実行する",
);

test("データベースが止まると理由を伝え、動き出すと元に戻る", async ({ page }) => {
  compose("stop", "db");
  try {
    await page.goto("/");
    await expect(page.getByText("データベースが応答しません")).toBeVisible();
  } finally {
    compose("up", "--detach", "--wait", "db");
  }

  await page.reload();
  await expect(page.getByText("つながっています")).toBeVisible();
});
