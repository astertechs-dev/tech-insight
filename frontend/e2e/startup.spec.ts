import { expect, test } from "@playwright/test";

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("起動した直後に開くと、サーバーが取得した 1,000 件の記事が見える", async ({ page }) => {
    await page.goto("/articles");

    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  });
});

test("起動した直後から、ブラウザーからも 1,000 件の記事を取得できる", async ({ request }) => {
  const response = await request.get("/api/v1/articles");

  expect(await response.json()).toMatchObject({ total: 1000 });
});
