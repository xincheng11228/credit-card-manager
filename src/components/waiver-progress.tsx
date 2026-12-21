import { formatMoney, waiverRuleText } from "@/lib/finance";
import type { CardSummary } from "@/lib/types";
import { Badge, ProgressBar } from "./ui";

export function WaiverProgress({ card }: { card: CardSummary }) {
  const fee = card.fee;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-zinc-900">
            {card.bank} · {card.name}
            {card.last4 ? `（${card.last4}）` : ""}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            {fee.periodLabel} · {waiverRuleText(card)}
          </p>
        </div>
        <Badge tone={fee.met ? "emerald" : "amber"}>
          {fee.met ? "已达标" : "进行中"}
        </Badge>
      </div>

      <div className="mt-3 space-y-3">
        {fee.requiresAmount && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-3 text-xs">
              <span className="text-zinc-500">消费金额</span>
              <span className="tabular-nums text-zinc-600">
                {formatMoney(fee.spentAmount)} / {formatMoney(fee.targetAmount ?? 0)}
              </span>
            </div>
            <ProgressBar
              value={fee.amountPct}
              tone={fee.amountMet ? "emerald" : "amber"}
            />
          </div>
        )}

        {fee.requiresCount && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-3 text-xs">
              <span className="text-zinc-500">消费笔数</span>
              <span className="tabular-nums text-zinc-600">
                {fee.spentCount} / {fee.targetCount ?? 0} 笔
              </span>
            </div>
            <ProgressBar
              value={fee.countPct}
              tone={fee.countMet ? "emerald" : "amber"}
            />
          </div>
        )}
      </div>

      {!fee.met && (
        <p className="mt-2 text-xs text-amber-600">
          {fee.requiresAmount &&
            fee.remainingAmount > 0 &&
            `还差 ¥${formatMoney(fee.remainingAmount)}`}
          {fee.requiresAmount &&
            fee.requiresCount &&
            fee.remainingAmount > 0 &&
            fee.remainingCount > 0 &&
            "，"}
          {fee.requiresCount &&
            fee.remainingCount > 0 &&
            `还差 ${fee.remainingCount} 笔`}
        </p>
      )}
    </div>
  );
}
