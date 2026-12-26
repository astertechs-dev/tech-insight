import { dehydrate } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { renderInApp } from "@/test/render";
import { Prefetched } from "./prefetched";

const KEY = ["article", 5];

/** サーバーが `updatedAt` に記事を受け取って、返した画面 */
function pageWith(title: string, updatedAt: number) {
  const client = createQueryClient();
  client.setQueryData(KEY, title, { updatedAt });
  return <Prefetched state={dehydrate(client)}>{null}</Prefetched>;
}

it("サーバーで受け取ったものを使い、同じ画面が新しいものを受け取ったら、入れ替える", async () => {
  const { client, rerender } = renderInApp(pageWith("題名", 1));
  expect(client.getQueryData(KEY)).toBe("題名");

  rerender(pageWith("新しい題名", 2));
  await waitFor(() => expect(client.getQueryData(KEY)).toBe("新しい題名"));
});

it("「戻る」で帰った画面が、前に受け取ったものをまた渡してきても、使わない", () => {
  const page = pageWith("消した記事", 1);
  const { client, rerender } = renderInApp(page);
  rerender(null);
  client.removeQueries(); // 記事を消すと、受け取ってあったものを忘れる

  rerender(page);
  expect(client.getQueryData(KEY)).toBeUndefined();
});
