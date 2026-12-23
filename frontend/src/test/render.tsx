import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { DraftProvider } from "@/components/draft-provider";
import { createQueryClient } from "@/lib/query-client";

/** 実際の画面と同じように、API から受け取ったものと、書いている記事の置き場所を用意して、部品を描く。 */
export function renderInApp(ui: ReactNode) {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <DraftProvider>{children}</DraftProvider>
    </QueryClientProvider>
  );
  return { client, ...render(ui, { wrapper }) };
}
