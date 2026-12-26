import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { DraftProvider } from "@/components/draft-provider";
import { Header } from "@/components/header";
import { Keyboard } from "@/components/keyboard";
import { NoticeProvider } from "@/components/notice-provider";
import { QueryProvider } from "@/components/query-provider";
import { Travel } from "@/components/travel";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  description: "技術記事を書いて、読んで、探せるナレッジベース",
};

export const viewport: Viewport = { colorScheme: "light dark" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html
      lang="ja"
      data-theme={theme}
      // Tab キーで移った先が、お知らせの後ろに隠れないようにする。質問の欄を下に留めた画面では、書くたびに
      // 欄を見せようとして画面が送られるので、一覧と記事の側で避ける
      className="scroll-pb-notice max-beside:roomy:has-data-[list=always]:scroll-pb-0"
    >
      <body className="flex min-h-dvh flex-col font-sans text-body antialiased">
        <QueryProvider>
          <NoticeProvider>
            <DraftProvider>
              <Header />
              {children}
              <Keyboard />
              <Travel />
            </DraftProvider>
          </NoticeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
