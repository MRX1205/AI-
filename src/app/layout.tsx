import type { Metadata } from "next";

import { TopNav } from "@/components/top-nav";

import "./globals.css";

export const metadata: Metadata = {
  title: "热点监控平台",
  description: "多源热点采集 + DeepSeek 识别 + Webhook/邮件告警",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">
        <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-8">
          <TopNav />
          <main className="pb-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
