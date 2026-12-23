"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { Failure } from "./failure";

type AnswerProps<T> = {
  query: UseQueryResult<T>;
  /** 受け取ったものを見せる。まだ受け取っていない間は `undefined` を渡す */
  children: (data: T | undefined) => ReactNode;
};

/** API から受け取ったものを見せる。受け取れなかったときは、理由を伝えてやり直せるようにする。 */
export function Answer<T>({ query, children }: AnswerProps<T>) {
  const { data, error, errorUpdateCount, isFetching, refetch } = query;
  const region = useRef<HTMLDivElement>(null);

  // やり直している間、React Query は error を消す。結果が出るまで、直前の理由を見せ続ける
  const [lastError, setLastError] = useState(error);
  if (error && error !== lastError) setLastError(error);
  const failed = data === undefined && errorUpdateCount > 0;

  async function retry() {
    const { isSuccess } = await refetch();
    // 押したボタンは消えるので、キーボードで操作している人の現在地を、受け取ったものへ移す
    if (isSuccess && region.current?.contains(document.activeElement)) region.current.focus();
  }

  return (
    <div ref={region} tabIndex={-1} className="outline-none">
      {failed && lastError ? (
        <Failure reason={lastError.reason} onRetry={retry} retrying={isFetching} />
      ) : (
        children(data)
      )}
    </div>
  );
}
