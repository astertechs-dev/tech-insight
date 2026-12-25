"use client";

import { hashKey, type QueryKey, useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { type ApiError, isNotFound } from "@/lib/api/error";
import { Failure } from "./failure";
import { KeepPlace } from "./keep-place";
import { Waiting } from "./waiting";

/** API への尋ね方。`lib/api/queries.ts` に置く */
type Query<T, K extends QueryKey> = UseQueryOptions<T, ApiError, T, K>;

/**
 * API に尋ねて、今見せるものを答える。
 *
 * 尋ねる内容が変わったら、次のものが届くまで、前のものを `data` に残す。
 * 受け取れなかったら、受け取れるか、ほかのことを尋ねるまで、理由を `failure` に残す。
 */
export function useAnswer<T, K extends QueryKey>(query: Query<T, K>) {
  const { data, error, isFetching, refetch } = useQuery(query);

  const failure = data === undefined ? error : null;
  const latest = { asked: hashKey(query.queryKey), data, failure };
  const [shown, setShown] = useState(latest);
  const moved = latest.asked !== shown.asked;

  // 待つ間は、前に見せたものを残す。ただし、失敗を見せたあとで、ほかのことを尋ねたら残さない。
  // React Query の keepPreviousData に任せると、失敗より前のものに戻ってしまう
  const waiting = data === undefined && !failure;
  const keep = waiting && !(moved && shown.failure);
  const same = !moved && data === shown.data && failure === shown.failure;
  if (!keep && !same) setShown(latest);

  return {
    data: shown.data,
    /** 次のものが届くまで、前のものを見せているか */
    outdated: moved && shown.data !== undefined,
    failure: shown.failure,
    asking: isFetching,
    askAgain: () => void refetch(),
  };
}

type AnswerProps<T, K extends QueryKey> = {
  query: Query<T, K>;
  /** 次のものが届くまでに時間がかかるときに伝えること。省くと、前のものを薄くするだけにする */
  waiting?: string;
  /** 左右の余白のないところに置くとき、理由の枠に付けるクラス */
  failureClassName?: string;
  /** 受け取ったものを見せる。はじめて受け取るまでは `undefined` を渡す */
  children: (data: T | undefined) => ReactNode;
};

/** API から受け取ったものを見せる。受け取れなかったときは、理由を伝えてやり直せるようにする。 */
export function Answer<T, K extends QueryKey>({
  query,
  waiting,
  failureClassName = "",
  children,
}: AnswerProps<T, K>) {
  const { data, outdated, failure, asking, askAgain } = useAnswer(query);

  return (
    <>
      {waiting && <Waiting active={outdated}>{waiting}</Waiting>}
      <KeepPlace
        aria-busy={outdated}
        className="transition-opacity aria-busy:opacity-60 aria-busy:delay-150"
      >
        {failure ? (
          <Failure
            reason={failure.reason}
            // ない記事は、何度尋ねてもない
            onRetry={isNotFound(failure) ? undefined : askAgain}
            retrying={asking}
            className={`mt-4 ${failureClassName}`}
          />
        ) : (
          children(data)
        )}
      </KeepPlace>
    </>
  );
}
