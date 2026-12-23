import Link from "next/link";
import { RepayCardButton } from "@/components/repay-card-button";
import {
  Badge,
  EmptyState,
  ProgressBar,
  utilizationTone,
} from "@/components/ui";
import { getCardSummaries } from "@/lib/data";
import {
  dueCountdownText,
  formatPercent,
  yuan,
} from "@/lib/finance";
import type { CardSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "我的卡片",
};

export default function CardsPage() {
  const cards = getCardSummaries();
  const activeCount = cards.filter((card) => card.isActive === 1).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">我的卡片</h1>
          <p className="mt-1 text-sm text-zinc-500">
            共 {cards.length} 张卡片，其中 {activeCount} 张在用。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/import" className="btn-secondary">
            导入账单
          </Link>
          <Link href="/cards/new" className="btn-primary">
            + 添加卡片
          </Link>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="还没有添加信用卡"
            description="添加第一张卡片后，就可以记录消费、查看还款日倒计时和免年费进度。"
            action={
              <Link href="/cards/new" className="btn-primary">
                添加卡片
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <CardTile key={card.id} card={card} />
          ))}
        </div>
      )}
    </div>
  );
}

function CardTile({ card }: { card: CardSummary }) {
  const inactive = card.isActive === 0;
  const dueTone = card.due
    ? card.due.daysLeft <= 3
      ? "rose"
      : card.due.daysLeft <= 7
        ? "amber"
        : "zinc"
    : "zinc";

  return (
    <div
      className={`panel group flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md ${
        inactive ? "opacity-60" : ""
      }`}
    >
      <Link href={`/cards/${card.id}`} className="flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-zinc-900">
                {card.bank}
              </span>
              <Badge tone="zinc">{card.network}</Badge>
              {inactive && <Badge tone="rose">已停用</Badge>}
            </div>
            <p className="mt-0.5 truncate text-sm text-zinc-500">{card.name}</p>
          </div>
          <p className="shrink-0 font-mono text-xs tracking-widest text-zinc-400">
            •••• {card.last4 ?? "----"}
          </p>
        </div>

        <div className="mt-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-zinc-500">已用额度</p>
              <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">
                {yuan(card.used)}
              </p>
            </div>
            <p className="text-xs text-zinc-400">
              额度 {yuan(card.creditLimit)}
            </p>
          </div>
          <ProgressBar
            value={card.utilization}
            tone={utilizationTone(card.utilization)}
            className="mt-2"
          />
          <p className="mt-1 text-xs text-zinc-400">
            使用率 {formatPercent(card.utilization)}
          </p>
        </div>
      </Link>

      <div className="mt-auto pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          <p className="text-xs text-zinc-500">
            {card.due ? `还款日 ${card.due.label}` : "未设置还款日"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {card.waiverType !== "none" ? (
              <Badge tone={card.fee.met ? "emerald" : "amber"}>
                {card.fee.met ? "年费已达标" : "年费进行中"}
              </Badge>
            ) : (
              <Badge tone={card.annualFee > 0 ? "amber" : "zinc"}>
                {card.annualFee > 0 ? "刚性年费" : "免年费"}
              </Badge>
            )}
            {card.due && (
              <Badge tone={dueTone}>
                {dueCountdownText(card.due.daysLeft)}
              </Badge>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Link
            href={`/cards/${card.id}`}
            className="text-xs font-medium text-zinc-600 transition hover:text-zinc-900"
          >
            查看详情
          </Link>
          {!inactive && (
            <RepayCardButton
              cardId={card.id}
              used={card.used}
              className="btn-secondary btn-sm"
            />
          )}
        </div>
      </div>
    </div>
  );
}
