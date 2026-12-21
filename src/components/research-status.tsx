"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ResearchState } from "@/lib/types";

const statusMeta = {
  idle: { dot: "bg-zinc-300", label: "尚未运行" },
  running: { dot: "bg-amber-500 animate-pulse", label: "正在更新优惠信息…" },
  success: { dot: "bg-emerald-500", label: "更新完成" },
  error: { dot: "bg-rose-500", label: "更新失败" },
} as const;

export function ResearchStatus({ initial }: { initial: ResearchState }) {
  const [state, setState] = useState<ResearchState>(initial);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const response = await fetch("/api/research-status", {
          cache: "no-store",
        });
        if (response.ok) {
          const data = (await response.json()) as ResearchState;
          if (active) setState(data);
        }
      } catch {
        // Ignore transient errors; the next poll retries.
      }
      if (active) timer = setTimeout(poll, 5000);
    };

    timer = setTimeout(poll, 5000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const meta = statusMeta[state.status] ?? statusMeta.idle;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      <span>{meta.label}</span>

      {state.status === "running" && (
        <span className="text-zinc-400">（完成后自动刷新）</span>
      )}

      {state.status === "success" && (
        <span className="text-zinc-400">
          {state.lastFinishedAt ? `· ${state.lastFinishedAt}` : ""}
          {state.lastSummary ? ` · ${state.lastSummary}` : ""}
        </span>
      )}

      {state.status === "error" && state.lastError && (
        <span
          className="max-w-[280px] truncate text-rose-500"
          title={state.lastError}
        >
          · {state.lastError}
        </span>
      )}

      {state.pendingCount > 0 && (
        <Link
          href="/offers"
          className="font-medium text-amber-600 transition hover:text-amber-700"
        >
          {state.pendingCount} 条待确认
        </Link>
      )}
    </div>
  );
}
