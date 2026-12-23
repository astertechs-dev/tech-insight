import { QueryCache, QueryClient } from "@tanstack/react-query";
import { type ApiError, isNotFound } from "./api/error";

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: ApiError;
  }
}

/** 受け取ったデータの置き場所。サーバーでは開くたびに、ブラウザーでは 1 度だけ作る。 */
export function createQueryClient() {
  return new QueryClient({
    // サーバーで受け取れなかった理由は、画面には出ない。検索した語を残さないように、原因だけを記録する。
    // 消された記事の URL を開かれるのは、よくあることなので、記録しない
    queryCache: new QueryCache({
      onError: (error) => {
        if (!isNotFound(error)) console.error("データを受け取れない", error);
      },
    }),
    defaultOptions: {
      queries: {
        // サーバーで受け取ったばかりのデータを、ブラウザーですぐに取り直さない
        staleTime: 30_000,
        // 何度も黙って試すより、早く理由を伝えて、使う人に選んでもらう
        retry: false,
        // はじめの設定では、オフラインの間は呼び出さずに待ち続け、理由が出ない
        networkMode: "always",
        // 長い記事を読んでから「戻る」を押しても、前の画面をすぐに見せて、元のところに戻れるようにする。
        // サーバーで期限を決めると、返し終えたあとも、期限まで手放せない
        gcTime: typeof window === "undefined" ? Infinity : 60 * 60_000,
      },
      mutations: {
        networkMode: "always",
      },
    },
  });
}
