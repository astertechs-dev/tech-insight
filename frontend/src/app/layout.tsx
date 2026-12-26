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
    // お知らせを見せている間は、Tab キーで移った先が、その後ろに隠れないようにする
    <html lang="ja" data-theme={theme} className="has-data-notice:scroll-pb-24">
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
