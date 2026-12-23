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

/** API への尋ね方。`lib/api/queries.ts` に置く */
type Query<T, K extends QueryKey> = UseQueryOptions<T, ApiError, T, K>;

/**
 * API に尋ねて、今見せるものを答える。
 *
 * 尋ねる内容が変わったら、次のものが届くまで、前のものを `data` に残す。
 * 受け取れなかったら、受け取れるか、ほかのことを尋ねるまで、理由を `failure` に残す。
 */
export function useAnswer<T, K extends QueryKey>(query: Query<T, K>) {
  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    ...query,
    placeholderData: keepPreviousData,
  });

  // やり直している間、React Query は error を消して、前のものを data に戻す
  const asked = hashKey(query.queryKey);
  const [last, setLast] = useState({ asked, error });
  if (asked !== last.asked || (error && error !== last.error)) setLast({ asked, error });
  const received = data !== undefined && !isPlaceholderData;
  const failure = received ? null : last.error;

  return {
    data: failure ? undefined : data,
    /** 次のものが届くまで、前のものを見せているか */
    outdated: isPlaceholderData && !failure,
    failure,
    asking: isFetching,
    askAgain: () => void refetch(),
  };
}

type AnswerProps<T, K extends QueryKey> = {
  query: Query<T, K>;
  /** 受け取ったものを見せる。はじめて受け取るまでは `undefined` を渡す */
  children: (data: T | undefined) => ReactNode;
};

/** API から受け取ったものを見せる。受け取れなかったときは、理由を伝えてやり直せるようにする。 */
export function Answer<T, K extends QueryKey>({ query, children }: AnswerProps<T, K>) {
  const { data, outdated, failure, asking, askAgain } = useAnswer(query);

  return (
    <KeepPlace
      aria-busy={outdated}
      className="transition-opacity aria-busy:opacity-60 aria-busy:delay-150"
    >
      {failure ? (
        <Failure reason={failure.reason} onRetry={askAgain} retrying={asking} className="mt-4" />
      ) : (
        children(data)
      )}
    </KeepPlace>
  );
}
