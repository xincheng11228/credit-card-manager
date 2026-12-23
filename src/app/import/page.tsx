import type { Metadata } from "next";
import Link from "next/link";
import { BillImport } from "@/components/bill-import";
import { listCards } from "@/lib/data";
import { formatMoney } from "@/lib/finance";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "导入账单",
};

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{
    imported?: string;
    skipped?: string;
    amount?: string;
  }>;
}) {
  const params = await searchParams;
  const cards = listCards().map((card) => ({
    id: card.id,
    bank: card.bank,
    name: card.name,
    last4: card.last4,
    isActive: card.isActive,
  }));

  const imported = Number(params.imported);
  const skipped = Number(params.skipped);
  const amount = Number(params.amount);
  const importedCount = Number.isInteger(imported) && imported > 0 ? imported : 0;
  const skippedCount = Number.isInteger(skipped) && skipped > 0 ? skipped : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">导入账单</h1>
        <p className="mt-1 text-sm text-zinc-500">
          导入支付宝或微信账单 CSV，按付款方式里的信用卡尾号自动归类到对应卡片。
        </p>
      </div>

      {(importedCount > 0 || skippedCount > 0) && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {importedCount > 0 ? (
            <>
              已导入 {importedCount} 笔消费
              {Number.isFinite(amount) && amount > 0
                ? `，合计 ¥${formatMoney(amount)}`
                : ""}
              {skippedCount > 0
                ? `；另有 ${skippedCount} 笔之前已经导入过，已自动跳过。`
                : "。"}
            </>
          ) : (
            <>这些记录之前已经导入过，本次没有新增。</>
          )}
        </div>
      )}

      {cards.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          还没有卡片。请先{" "}
          <Link
            href="/cards/new"
            className="font-medium underline underline-offset-2"
          >
            添加卡片
          </Link>{" "}
          并填写尾号后 4 位，导入账单时才能自动归类。
        </div>
      )}

      <BillImport cards={cards} />
    </div>
  );
}
