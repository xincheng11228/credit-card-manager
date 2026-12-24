import { AcceptedOffers } from "@/components/accepted-offers";
import { ResearchStatus } from "@/components/research-status";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui";
import { acceptOffer, ignoreOffer } from "@/lib/actions";
import { getResearchState, listOffers } from "@/lib/data";
import { formatCN } from "@/lib/finance";
import type { Offer } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "优惠雷达",
};

export default function OffersPage() {
  const state = getResearchState();
  const pending = listOffers("pending");
  const accepted = listOffers("accepted", 1000);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">优惠雷达</h1>
          <p className="mt-1 text-sm text-zinc-500">
            每 5 天自动搜索你持有银行的最新优惠与权益，确认后保留。
          </p>
        </div>
        <ResearchStatus initial={state} showRunButton />
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">待确认</h2>
          <span className="text-xs text-zinc-500">
            采纳或忽略后不再显示
          </span>
        </div>

        {pending.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-zinc-500 sm:px-6">
            暂无待确认的优惠。下一次更新会在后台自动进行。
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {pending.map((offer) => (
              <PendingOfferRow key={offer.id} offer={offer} />
            ))}
          </ul>
        )}
      </section>

      <AcceptedOffers
        offers={accepted.map((offer) => ({ ...offer }))}
      />
    </div>
  );
}

function PendingOfferRow({ offer }: { offer: Offer }) {
  const confidence = offer.confidence;

  return (
    <li className="px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-zinc-900">
              {offer.title}
            </span>
            <Badge tone="sky">{offer.category}</Badge>
            <span className="text-xs text-zinc-400">
              {offer.bank}
              {offer.cardName ? ` · ${offer.cardName}` : ""}
            </span>
            {confidence != null && (
              <Badge
                tone={
                  confidence >= 0.75
                    ? "emerald"
                    : confidence >= 0.5
                      ? "amber"
                      : "zinc"
                }
              >
                可信度 {Math.round(confidence * 100)}%
              </Badge>
            )}
          </div>

          {offer.summary && (
            <p className="mt-1.5 max-w-3xl text-sm leading-6 text-zinc-600">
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
            {offer.sourceTitle && (
              <span className="max-w-[260px] truncate">
                来源：{offer.sourceTitle}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <form action={acceptOffer}>
            <input type="hidden" name="id" value={offer.id} />
            <SubmitButton
              className="btn-accent btn-sm"
              pendingText="处理中…"
            >
              采纳
            </SubmitButton>
          </form>
          <form action={ignoreOffer}>
            <input type="hidden" name="id" value={offer.id} />
            <SubmitButton
              className="btn-ghost btn-sm"
              pendingText="处理中…"
            >
              忽略
            </SubmitButton>
          </form>
        </div>
      </div>
    </li>
  );
}
