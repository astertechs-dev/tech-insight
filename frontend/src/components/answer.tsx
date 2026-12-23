"use client";

import {
  hashKey,
  keepPreviousData,
  type QueryKey,
  useQuery,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { ApiError } from "@/lib/api/error";
import { Failure } from "./failure";
import { KeepPlace } from "./keep-place";

type AnswerProps<T, K extends QueryKey> = {
  /** API への尋ね方。`lib/api/queries.ts` に置く */
  query: UseQueryOptions<T, ApiError, T, K>;
  /** 受け取ったものを見せる。はじめて受け取るまでは `undefined` を渡す */
  children: (data: T | undefined) => ReactNode;
};

/**
 * API から受け取ったものを見せる。
 *
 * 尋ねる内容が変わったら、次のものが届くまで、前のものを薄くして残す。
 * 受け取れなかったときは、理由を伝えてやり直せるようにする。
 */
export function Answer<T, K extends QueryKey>({ query, children }: AnswerProps<T, K>) {
  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    ...query,
    placeholderData: keepPreviousData,
  });

  // やり直している間、React Query は error を消す。結果が出るか、ほかのことを尋ねるまで、理由を見せ続ける
  const asked = hashKey(query.queryKey);
  const [last, setLast] = useState({ asked, error });
  if (asked !== last.asked || (error && error !== last.error)) setLast({ asked, error });
  const received = data !== undefined && !isPlaceholderData;
  const failure = received ? null : last.error;

  return (
    <KeepPlace
      aria-busy={isPlaceholderData && !failure}
      className="transition-opacity aria-busy:opacity-60 aria-busy:delay-150"
    >
      {failure ? (
        <Failure
          reason={failure.reason}
          onRetry={() => refetch()}
          retrying={isFetching}
          className="mt-4"
        />
      ) : (
        children(data)
      )}
    </KeepPlace>
  );
}
