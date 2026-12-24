import { expect, type Page } from "@playwright/test";
import { pathTo, results, test } from "./support";

const DEPLOY = "デプロイ中にサービスを止めたくない";

const figure = (page: Page) => results(page).getByRole("figure");

/** 薄くしていない粒がある、いちばん左といちばん右を、図の幅に対する割合で答える。 */
function vivid(page: Page): Promise<[left: number, right: number]> {
  return figure(page)
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
      const columns = [...Array(width).keys()].filter((x) =>
        [...Array(height).keys()].some((y) => data[4 * (y * width + x) + 3] === 255),
      );
      return [columns[0]! / width, columns.at(-1)! / width];
    });
}

test("近いと言える記事の粒だけが、破線の右にあって、濃い", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));

  const { x, width } = (await figure(page).locator("canvas").boundingBox())!;
  const edge = (await figure(page).getByText("ここから右が、近い記事").boundingBox())!;
  // 粒は、左の半分まで破線に掛かることがある
  const HALF = 4.5;
  await expect
    .poll(async () => (await vivid(page))[0])
    .toBeGreaterThan((edge.x - x - HALF) / width);
});
