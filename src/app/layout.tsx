import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/nav";

export const metadata: Metadata = {
  title: {
    default: "信用卡管家",
    template: "%s · 信用卡管家",
  },
  description: "个人信用卡额度、还款与年费管理工具",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-zinc-50 font-sans text-zinc-900 antialiased">
        <div className="flex min-h-screen flex-col">
          <Nav />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
            {children}
          </main>
          <footer className="border-t border-zinc-200 py-6 text-center text-xs text-zinc-400">
            数据仅保存在本机 · 请勿录入完整卡号、CVV 或密码
          </footer>
        </div>
      </body>
    </html>
  );
}
