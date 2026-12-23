"use client";

import { useEffect } from "react";
import { Failure } from "@/components/failure";
import { Main } from "@/components/main";
import { PageTitle } from "@/components/page-title";

/** 画面を作っている途中の、予期しない失敗。API の失敗は、それぞれの画面が伝える。 */
export default function UnexpectedError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <Main>
      <PageTitle name="画面を表示できませんでした" />
      <Failure
        reason={{
          title: "画面を表示できませんでした",
          detail: "もう一度試しても直らないときは、少し待ってから開き直してください。",
        }}
        onRetry={retry}
      />
    </Main>
  );
}
