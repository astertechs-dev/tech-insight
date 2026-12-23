import { expect, test } from "@playwright/test";

test("起動した直後に開くと、データベースまでつながっている", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("画面、API、データベースがつながっています。")).toBeVisible();
});
