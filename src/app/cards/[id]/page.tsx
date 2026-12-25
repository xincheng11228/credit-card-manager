import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DeleteCardButton,
  DeleteTransactionButton,
} from "@/components/delete-forms";
import { RepayCardButton } from "@/components/repay-card-button";
import { TransactionForm } from "@/components/transaction-form";
import {
  Badge,
  ProgressBar,
  utilizationTone,
} from "@/components/ui";
import { WaiverProgress } from "@/components/waiver-progress";
import { toggleCardActive } from "@/lib/actions";
import { getCard, getCardDetail, listAcceptedOffersByBank } from "@/lib/data";
import {
  dueCountdownText,
  formatCN,
  formatPercent,
  waiverRuleText,
  yuan,
} from "@/lib/finance";
import { cssBackgroundImage } from "@/lib/image";
import { cardFallbackBackground } from "@/lib/card-style";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const card = getCard(Number(id));
  return {
    title: card ? `${card.bank} ${card.name}` : "卡片详情",
  };
}

export default async function CardDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    repaid?: string;
  }>;
}) {
  const { id } = await params;
  const { error, repaid } = await searchParams;
  const detail = getCardDetail(Number(id));
  if (!detail) notFound();

  const { card, transactions, usage } = detail;
  const acceptedOffers = listAcceptedOffersByBank(card.bank);
  const redirectTo = `/cards/${card.id}`;
  const repaidAmount =
    repaid != null && Number.isFinite(Number(repaid)) ? Number(repaid) : null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/cards"
          className="text-sm text-zinc-500 transition hover:text-zinc-900"
        >
          ← 返回卡片列表
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <form action={toggleCardActive}>
            <input type="hidden" name="id" value={card.id} />
            <button type="submit" className="btn-secondary btn-sm">
              {card.isActive ? "停用卡片" : "重新启用"}
            </button>
          </form>
          <Link href={`/cards/${card.id}/edit`} className="btn-secondary btn-sm">
            编辑
          </Link>
          <DeleteCardButton cardId={card.id} />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {repaidAmount != null && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          已记录还款 {yuan(repaidAmount)}，可用额度已恢复。
        </div>
      )}

      <section
        className="relative overflow-hidden rounded-3xl bg-zinc-900 px-6 py-7 text-white shadow-xl shadow-zinc-950/10 sm:px-8"
        style={
          card.imagePath
            ? {
                backgroundImage: cssBackgroundImage(card.imagePath),
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : {
                backgroundImage: cardFallbackBackground(card),
              }
        }
      >
        {card.imagePath ? (
          <>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950/75 via-zinc-950/40 to-zinc-950/5" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/65 via-transparent to-transparent" />
          </>
        ) : null}
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6 [text-shadow:0_1px_3px_rgba(0,0,0,0.5)]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
              <span>{card.bank}</span>
              <span className="text-zinc-600">/</span>
              <span>{card.network}</span>
              {card.isActive === 0 && <Badge tone="rose">已停用</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {card.name}
            </h1>
            <p className="mt-6 font-mono text-lg tracking-[0.35em] text-zinc-300">
              •••• {card.last4 ?? "••••"}
            </p>
          </div>

          <div className="text-right">
            <p className="text-xs text-zinc-400">已用额度</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {yuan(card.used)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">
              总额度 {yuan(card.creditLimit)}
            </p>
            <div className="mt-2 w-40">
              <ProgressBar
                value={card.utilization}
                tone={utilizationTone(card.utilization)}
                trackClassName="bg-white/15"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <RepayCardButton
                cardId={card.id}
                used={card.used}
                className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <InfoTile label="可用额度" value={yuan(card.available)} />
        <InfoTile
          label="额度使用率"
          value={formatPercent(card.utilization)}
        />
        <InfoTile
          label="账单日"
          value={
            card.billing
              ? `每月 ${card.billingDay} 日 · 下次 ${card.billing.label}`
              : "未设置"
          }
        />
        <InfoTile
          label="还款日"
          value={
            card.due
              ? `每月 ${card.dueDay} 日 · ${dueCountdownText(card.due.daysLeft)}`
              : "未设置"
          }
        />
      </div>

      <section className="panel mt-6">
        <div className="panel-header">
          <h2 className="panel-title">使用与还款</h2>
          <span className="text-xs text-zinc-500">
            累计统计 · 本月消费 / 还款
          </span>
        </div>
        <div className="panel-body">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <UsageTile label="当前在用" value={yuan(usage.used)} />
            <UsageTile label="累计消费" value={yuan(usage.expenseTotal)} />
            <UsageTile
              label="累计还款"
              value={yuan(usage.repaymentTotal)}
              tone="emerald"
            />
            <UsageTile
              label="本月消费 / 还款"
              value={`${yuan(usage.monthExpense)} / ${yuan(usage.monthRepayment)}`}
            />
          </div>
          <p className="mt-4 text-xs text-zinc-500">
            点击卡片上的「已还款」会按当前在用金额自动记录一笔还款；需要部分还款时，可使用下方记录表单。
          </p>
        </div>
      </section>

      <section className="panel mt-6">
        <div className="panel-header">
          <h2 className="panel-title">年费与减免</h2>
          <span className="text-sm text-zinc-500">
            {card.annualFee > 0 ? `年费 ${yuan(card.annualFee)}` : "无年费"}
          </span>
        </div>
        <div className="panel-body">
          <p className="text-sm text-zinc-600">{waiverRuleText(card)}</p>
          {card.waiverType !== "none" ? (
            <div className="mt-4 border-t border-zinc-100 pt-4">
              <WaiverProgress card={card} />
            </div>
          ) : card.annualFee > 0 ? (
            <p className="mt-2 text-xs text-zinc-500">
              刚性年费卡片不参与免年费统计。
            </p>
          ) : null}
        </div>
      </section>

      <section className="panel mt-6">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">已采纳优惠</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              来自「优惠雷达」中你采纳的 {card.bank} 优惠与权益
            </p>
          </div>
          <span className="text-xs text-zinc-500">
            {acceptedOffers.length} 条
          </span>
        </div>

        {acceptedOffers.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-500 sm:px-6">
            还没有采纳的优惠。去「优惠雷达」挑选并采纳后，会显示在这里。
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {acceptedOffers.map((offer) => (
              <li key={offer.id} className="px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-zinc-900">
                    {offer.title}
                  </span>
                  <Badge tone="sky">{offer.category}</Badge>
                  {offer.cardName && (
                    <span className="text-xs text-zinc-400">
                      {offer.cardName}
                    </span>
                  )}
                </div>
                {offer.summary && (
                  <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
                    {offer.summary}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                  {offer.validUntil && (
                    <span>有效期至 {formatCN(offer.validUntil)}</span>
                  )}
                  {offer.sourceUrl && (
                    <a
                      href={offer.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-600 hover:underline"
                    >
                      查看来源
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel mt-6">
        <div className="panel-header">
          <h2 className="panel-title">消费与还款记录</h2>
          <span className="text-xs text-zinc-500">
            共 {transactions.length} 条
          </span>
        </div>
        <div className="panel-body border-b border-zinc-100">
          <TransactionForm fixedCardId={card.id} redirectTo={redirectTo} />
        </div>

        {transactions.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-zinc-500 sm:px-6">
            还没有记录，使用上方的表单添加第一笔。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                  <th className="px-5 py-3 font-medium sm:px-6">日期</th>
                  <th className="px-3 py-3 font-medium">类型</th>
                  <th className="px-3 py-3 text-right font-medium">金额</th>
                  <th className="px-3 py-3 font-medium">备注</th>
                  <th className="px-3 py-3 text-right font-medium sm:px-6">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-zinc-600 sm:px-6">
                      {formatCN(tx.occurredOn)}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={tx.type === "expense" ? "zinc" : "emerald"}>
                        {tx.type === "expense" ? "消费" : "还款"}
                      </Badge>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums ${
                        tx.type === "expense"
                          ? "text-zinc-900"
                          : "text-emerald-600"
                      }`}
                    >
                      {tx.type === "expense" ? "-" : "+"}
                      {yuan(tx.amount)}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-3 text-zinc-500">
                      {tx.note || "—"}
                    </td>
                    <td className="px-3 py-3 text-right sm:px-6">
                      <DeleteTransactionButton
                        transactionId={tx.id}
                        redirectTo={redirectTo}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {card.notes && (
        <section className="panel mt-6">
          <div className="panel-header">
            <h2 className="panel-title">备注</h2>
          </div>
          <div className="panel-body whitespace-pre-wrap text-sm text-zinc-600">
            {card.notes}
          </div>
        </section>
      )}
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel px-5 py-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-sm font-medium text-zinc-900">{value}</p>
    </div>
  );
}

function UsageTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "emerald";
}) {
  return (
    <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p
        className={`mt-1 text-base font-semibold tabular-nums ${
          tone === "emerald" ? "text-emerald-600" : "text-zinc-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
