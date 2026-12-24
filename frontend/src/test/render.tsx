import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { DraftProvider } from "@/components/draft-provider";
import { NoticeProvider } from "@/components/notice-provider";
import { createQueryClient } from "@/lib/query-client";

/** 実際の画面と同じように、API から受け取ったもの、お知らせ、書いている記事の置き場所を用意して、部品を描く。 */
export function renderInApp(ui: ReactNode) {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <NoticeProvider>
        <DraftProvider>{children}</DraftProvider>
      </NoticeProvider>
    </QueryClientProvider>
  );
  return { client, ...render(ui, { wrapper }) };
}
