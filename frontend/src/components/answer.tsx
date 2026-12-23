"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Failure } from "./failure";

type AnswerProps<T> = {
  query: UseQueryResult<T>;
  /** 受け取ったものを見せる。まだ受け取っていない間は `undefined` を渡す */
  children: (data: T | undefined) => ReactNode;
};

/** API から受け取ったものを見せる。受け取れなかったときは、理由を伝えてやり直せるようにする。 */
export function Answer<T>({ query, children }: AnswerProps<T>) {
  const { data, error, errorUpdateCount, isFetching, isPlaceholderData, refetch } = query;
  // やり直している間、React Query は error を消す。結果が出るまで、直前の理由を見せ続ける
  const [lastError, setLastError] = useState(error);
  if (error && error !== lastError) setLastError(error);
  const received = data !== undefined && !isPlaceholderData;
  const failed = !received && errorUpdateCount > 0;

  return (
    <div tabIndex={-1} className="outline-none">
      {failed && lastError ? (
        <Failure
          reason={lastError.reason}
          onRetry={() => refetch()}
          retrying={isFetching}
          className="mt-4"
        />
      ) : (
        children(data)
      )}
    </div>
  );
}
