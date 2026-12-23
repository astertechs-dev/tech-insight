import { connection } from "next/server";
import { checkReadiness } from "@/lib/readiness";

export default async function HomePage() {
  // ビルドのときではなく、開くたびに確かめる
  await connection();
  const readiness = await checkReadiness();

  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="text-4xl font-bold">TechInsight</h1>
      {readiness.ready ? (
        <p className="mt-6">画面、API、データベースがつながっています。</p>
      ) : (
        <div role="alert" className="mt-6">
          <p className="font-bold">{readiness.title}</p>
          <p className="mt-1">{readiness.detail}</p>
        </div>
      )}
    </main>
  );
}
