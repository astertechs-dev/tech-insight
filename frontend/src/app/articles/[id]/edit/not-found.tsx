"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import NotFound from "@/app/not-found";
import { useDraft } from "@/components/draft-provider";
import { EditArticle } from "@/components/editor/edit-article";

/** 編集しようとした記事がなかったとき。書きかけがブラウザーに残っていれば、取り出せるようにする。 */
export default function EditArticleNotFound() {
  const { id } = useParams<{ id: string }>();
  const { written } = useDraft(id).writing;
  // 記事が元に戻れば、編集の続きになる。変更をすべて取り消しても、その画面のままにする
  const [editing, setEditing] = useState(false);
  if (written && !editing) setEditing(true);
  return editing ? <EditArticle id={Number(id)} missing /> : <NotFound />;
}
