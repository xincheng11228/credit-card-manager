"use client";

import { useMemo, useState } from "react";
import { Badge, EmptyState } from "@/components/ui";
import { formatCN } from "@/lib/finance";
import type { Offer } from "@/lib/types";

export function AcceptedOffers({ offers }: { offers: Offer[] }) {
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!keyword) return offers;
    return offers.filter((offer) => {
      const haystack = [
        offer.title,
        offer.summary,
        offer.bank,
        offer.cardName,
        offer.category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [offers, keyword]);

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title">已采纳</h2>
        <span className="text-xs text-zinc-500">
          {keyword
            ? `匹配 ${filtered.length} / ${offers.length} 条`
            : `${offers.length} 条`}
        </span>
      </div>

      {offers.length === 0 ? (
        <EmptyState
          title="还没有采纳的优惠"
          description="在「待确认」里点击采纳后，活动会保留在这里。"
        />
      ) : (
        <>
          <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
            <div className="relative max-w-md">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索已采纳的优惠，例如：酒店"
                aria-label="搜索已采纳的优惠"
                className="field-input pl-9"
              />
            </div>
            {keyword && (
              <p className="mt-1.5 text-xs text-zinc-500">
                {filtered.length > 0
                  ? `找到 ${filtered.length} 条与「${query.trim()}」相关的优惠`
                  : `没有找到与「${query.trim()}」相关的优惠`}
              </p>
            )}
          </div>

          {filtered.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500 sm:px-6">
              没有匹配的优惠，换个关键词试试。
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {filtered.map((offer) => (
                <li key={offer.id} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900">
                      {offer.title}
                    </span>
                    <Badge tone="sky">{offer.category}</Badge>
                    <span className="text-xs text-zinc-400">
                      {offer.bank}
                      {offer.cardName ? ` · ${offer.cardName}` : ""}
                    </span>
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
        </>
      )}
    </section>
  );
}
