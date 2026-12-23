import { expect, test } from "@playwright/test";

test("起動した直後に開くと、データベースまでつながっている", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("画面、API、データベースがつながっています。")).toBeVisible();
});

test("起動した直後から、1,000 件の記事を取得できる", async ({ request }) => {
  const origin = process.env.API_ORIGIN ?? "http://localhost:8000";
  const response = await request.get(`${origin}/api/v1/articles`);

  expect(await response.json()).toMatchObject({ total: 1000 });
});
