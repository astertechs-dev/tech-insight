import type { SemanticResults } from "./api/schema";

/** 質問に近いとした記事の呼び方。質問に合うと言い切れなければ、「やや」を付ける。 */
export function nearName({ strong }: SemanticResults["near"]): string {
  return strong ? "近い記事" : "やや近い記事";
}
