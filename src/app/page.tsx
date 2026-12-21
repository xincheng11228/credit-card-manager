import Link from "next/link";
import type { ReactNode } from "react";
import { ResearchStatus } from "@/components/research-status";
import { TransactionForm } from "@/components/transaction-form";
import { Badge, ProgressBar, utilizationTone } from "@/components/ui";
import { WaiverProgress } from "@/components/waiver-progress";
import {
  getCardSummaries,
  getMonthlyStats,
  getResearchState,
  listOffers,
  listRecentTransactions,
} from "@/lib/data";
import {
  dueCountdownText,
  formatCN,
  formatPercent,
  yuan,
} from "@/lib/finance";
import { cssBackgroundImage } from "@/lib/image";
import type { CardSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const cards = getCardSummaries();
  const activeCards = cards.filter((card) => card.isActive === 1);
  const monthly = getMonthlyStats();
  const recent = listRecentTransactions(6);
  const research = getResearchState();
  const pendingOffers = listOffers("pending", 3);

  const totalLimit = activeCards.reduce(
    (sum, card) => sum + card.creditLimit,
    0,
  );
  const totalUsed = activeCards.reduce((sum, card) => sum + card.used, 0);
  const overallUtilization = totalLimit > 0 ? totalUsed / totalLimit : 0;

  const dueCards = activeCards
    .filter((card) => card.due !== null)
    .sort((a, b) => (a.due?.daysLeft ?? 0) - (b.due?.daysLeft ?? 0));

  const waiverCards = activeCards.filter(
    (card) => card.waiverType !== "none",
  );

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      <section className="relative overflow-hidden rounded-3xl bg-zinc-950 px-6 py-7 text-white shadow-xl shadow-zinc-950/10 sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-28 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-zinc-400">
              信用卡总览
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              我的信用卡
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              本月消费 {yuan(monthly.expense)} · 本月还款{" "}
              {yuan(monthly.repayment)}
            </p>
          </div>
          <Link
            href="/cards/new"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 shadow-sm transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            添加卡片
          </Link>
        </div>

        <div className="relative mt-8 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Stat label="在用卡片" value={String(activeCards.length)} unit="张" />
          <Stat label="总信用额度" value={yuan(totalLimit)} />
          <Stat label="已用额度" value={yuan(totalUsed)} />
          <Stat label="整体使用率" value={formatPercent(overallUtilization)}>
            <ProgressBar
              value={overallUtilization}
              tone={utilizationTone(overallUtilization)}
              trackClassName="bg-white/15"
              className="mt-2"
            />
          </Stat>
        </div>
      </section>

      {cards.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">我的卡片</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                已录入 {cards.length} 张卡片 · 点击卡片查看详情
              </p>
            </div>
            <Link
              href="/cards"
              className="text-sm text-zinc-500 transition hover:text-zinc-900"
            >
              管理卡片
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => (
              <HomeCardTile key={card.id} card={card} />
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="panel-title">优惠雷达</h2>
            <ResearchStatus initial={research} />
          </div>
          <Link
            href="/offers"
            className="text-sm text-zinc-500 transition hover:text-zinc-900"
          >
            {research.pendingCount > 0
              ? `查看 ${research.pendingCount} 条待确认`
              : "查看优惠雷达"}
          </Link>
        </div>

        {pendingOffers.length === 0 ? (
          <p className="px-5 py-5 text-sm text-zinc-500 sm:px-6">
            每 5 天自动搜索一次你持有银行的优惠与权益，发现后会在「优惠雷达」里等你确认。
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {pendingOffers.map((offer) => (
              <li key={offer.id} className="px-5 py-3 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-zinc-900">
                    {offer.title}
                  </span>
                  <Badge tone="sky">{offer.category}</Badge>
                  <span className="text-xs text-zinc-400">
                    {offer.bank}
                    {offer.validUntil
                      ? ` · 有效期至 ${formatCN(offer.validUntil)}`
                      : ""}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="panel lg:col-span-2">
          <div className="panel-header">
            <h2 className="panel-title">还款日倒计时</h2>
            <Link
              href="/cards"
              className="text-sm text-zinc-500 transition hover:text-zinc-900"
            >
              管理卡片
            </Link>
          </div>
          {dueCards.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500 sm:px-6">
              {activeCards.length === 0
                ? "添加卡片后，这里会显示每张卡的还款日倒计时。"
                : "还没有卡片设置还款日。编辑卡片时填写「还款日」即可。"}
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {dueCards.map((card) => (
                <DueRow key={card.id} card={card} />
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">快速记一笔</h2>
          </div>
          <div className="panel-body">
            {activeCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
                先添加一张卡片，
                <Link
                  href="/cards/new"
                  className="font-medium text-zinc-900 underline underline-offset-2"
                >
                  去添加
                </Link>
              </div>
            ) : (
              <TransactionForm cards={activeCards} redirectTo="/" />
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="panel lg:col-span-2">
          <div className="panel-header">
            <h2 className="panel-title">免年费进度</h2>
            <span className="text-xs text-zinc-500">
              按每张卡的年费周期统计消费
            </span>
          </div>
          {waiverCards.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500 sm:px-6">
              暂无需要统计免年费进度的卡片。
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {waiverCards.map((card) => (
                <div key={card.id} className="px-5 py-5 sm:px-6">
                  <WaiverProgress card={card} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">最近记录</h2>
          </div>
          {recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">
              还没有消费或还款记录。
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {recent.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-zinc-700">
                      {tx.type === "expense" ? "消费" : "还款"} ·{" "}
                      {tx.cardName}
                      {tx.last4 ? `（${tx.last4}）` : ""}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {formatCN(tx.occurredOn)}
                      {tx.note ? ` · ${tx.note}` : ""}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-medium tabular-nums ${
                      tx.type === "expense"
                        ? "text-zinc-900"
                        : "text-emerald-600"
                    }`}
                  >
                    {tx.type === "expense" ? "-" : "+"}
                    {yuan(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string;
  unit?: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
        {value}
        {unit && (
          <span className="ml-1 text-sm font-normal text-zinc-400">{unit}</span>
        )}
      </p>
      {children}
    </div>
  );
}

const CARD_THEMES: Record<string, string> = {
  银联: "from-zinc-900 via-zinc-800 to-emerald-950",
  Visa: "from-slate-900 via-blue-950 to-blue-800",
  Mastercard: "from-zinc-900 via-red-950 to-orange-900",
  美国运通: "from-indigo-950 via-slate-900 to-sky-900",
  JCB: "from-zinc-900 via-emerald-950 to-teal-900",
  大来: "from-zinc-900 via-amber-950 to-amber-900",
  其他: "from-zinc-900 via-zinc-800 to-zinc-950",
};

function HomeCardTile({ card }: { card: CardSummary }) {
  const inactive = card.isActive === 0;
  const theme = CARD_THEMES[card.network] ?? CARD_THEMES["其他"];

  return (
    <Link
      href={`/cards/${card.id}`}
      className={`group relative block aspect-[1.586/1] overflow-hidden rounded-2xl border border-white/10 shadow-lg shadow-zinc-950/15 transition hover:-translate-y-0.5 hover:shadow-xl ${
        inactive ? "opacity-60" : ""
      }`}
      style={
        card.imagePath
          ? {
              backgroundImage: cssBackgroundImage(card.imagePath),
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    >
      {card.imagePath ? (
        <>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/55 to-zinc-950/10" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/75 via-transparent to-zinc-950/15" />
        </>
      ) : (
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${theme}`}
        />
      )}
      <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

      <div className="relative flex h-full flex-col justify-between p-4 text-white sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-white/70">{card.bank}</p>
            <p className="mt-0.5 truncate text-base font-semibold tracking-tight">
              {card.name}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {inactive && (
              <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-medium text-rose-100">
                已停用
              </span>
            )}
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur">
              {card.network}
            </span>
          </div>
        </div>

        <div>
          <p className="font-mono text-sm tracking-[0.3em] text-white/85">
            •••• {card.last4 ?? "----"}
          </p>
          <div className="mt-3 flex items-end justify-between gap-3 text-xs text-white/80">
            <div>
              <span className="text-white/60">已用 </span>
              <span className="text-sm font-semibold tabular-nums text-white">
                {yuan(card.used)}
              </span>
            </div>
            <span className="text-white/70">
              额度 {yuan(card.creditLimit)}
            </span>
          </div>
          <ProgressBar
            value={card.utilization}
            tone={utilizationTone(card.utilization)}
            trackClassName="bg-white/20"
            className="mt-1.5"
          />
        </div>
      </div>
    </Link>
  );
}

function DueRow({ card }: { card: CardSummary }) {
  const due = card.due;
  if (!due) return null;
  const tone =
    due.daysLeft <= 3 ? "rose" : due.daysLeft <= 7 ? "amber" : "zinc";

  return (
    <Link
      href={`/cards/${card.id}`}
      className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-zinc-50 sm:px-6"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-zinc-900">
            {card.bank} · {card.name}
          </span>
          {card.last4 && (
            <span className="text-xs text-zinc-400">尾号 {card.last4}</span>
          )}
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          还款日 {due.label} · 已用 {yuan(card.used)} / 额度{" "}
          {yuan(card.creditLimit)}
        </p>
      </div>
      <Badge tone={tone}>{dueCountdownText(due.daysLeft)}</Badge>
    </Link>
  );
}
