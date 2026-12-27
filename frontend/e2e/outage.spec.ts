import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { expectAccessible } from "./accessibility";

function compose(...args: string[]) {
  execFileSync("docker", ["compose", ...args], { stdio: "pipe" });
}

test.skip(
  !process.env.COMPOSE_PROJECT_NAME,
  "開発用のサービスを止めないように、make ci-compose で動かしたときだけ実行する",
);

for (const [service, name, reason] of [
  ["db", "データベース", "データベースが応答しません"],
  ["api", "API", "API から返事がありません"],
] as const) {
  test(`${name}が止まると理由を伝え、動き出したら、開き直さずに続けられる`, async ({ page }) => {
    compose("stop", service);
    try {
      await page.goto("/articles");
      await expect(page.getByRole("heading", { name: reason })).toBeVisible();
      await expectAccessible(page);
    } finally {
      compose("up", "--detach", "--wait", "--no-deps", service);
    }

    await page.getByRole("button", { name: "もう一度試す" }).press("Enter");
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
    // 押したボタンは消えるので、現在地を、届いた一覧に残す
    await expect(page.locator(":focus").getByRole("listitem")).toHaveCount(20);
  });
}
