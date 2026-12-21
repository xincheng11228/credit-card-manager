import Link from "next/link";
import { CardForm } from "@/components/card-form";
import { createCard } from "@/lib/actions";

export const metadata = {
  title: "添加卡片",
};

export default function NewCardPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Link
          href="/cards"
          className="text-sm text-zinc-500 transition hover:text-zinc-900"
        >
          ← 返回卡片列表
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">
          添加信用卡
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          填写卡片基本信息，之后可以随时修改。
        </p>
      </div>

      <CardForm
        action={createCard}
        cancelHref="/cards"
        submitLabel="保存卡片"
      />
    </div>
  );
}
