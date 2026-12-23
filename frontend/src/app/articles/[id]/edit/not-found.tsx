"use client";

import { useParams } from "next/navigation";
import NotFound from "@/app/not-found";
import { useDraft } from "@/components/draft-provider";
import { NewArticle } from "@/components/editor/new-article";

/** 編集しようとした記事がなかったとき。書きかけがブラウザーに残っていれば、取り出せるようにする。 */
export default function EditArticleNotFound() {
  const { id } = useParams<{ id: string }>();
  const { written } = useDraft(id).writing;
  return written ? <NewArticle deleted={id} /> : <NotFound />;
}
