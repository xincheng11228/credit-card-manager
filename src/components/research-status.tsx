"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startResearchNow } from "@/lib/research-actions";
import type { ResearchState } from "@/lib/types";

const statusMeta = {
  idle: { dot: "bg-zinc-300", label: "尚未运行" },
  running: { dot: "bg-amber-500 animate-pulse", label: "正在更新优惠信息…" },
  success: { dot: "bg-emerald-500", label: "更新完成" },
  error: { dot: "bg-rose-500", label: "更新失败" },
} as const;

export function ResearchStatus({
  initial,
  showRunButton = false,
}: {
  initial: ResearchState;
  showRunButton?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<ResearchState>(initial);
  const [starting, setStarting] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const wasRunningRef = useRef(initial.status === "running");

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
          if (active) {
            if (wasRunningRef.current && data.status !== "running") {
              router.refresh();
            }
            wasRunningRef.current = data.status === "running";
            setState(data);
          }
        }
      } catch {
        // Ignore transient errors; the next poll retries.
      }
      if (active) timer = setTimeout(poll, 3000);
    };

    timer = setTimeout(poll, 3000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [router]);

  const handleRun = async () => {
    if (starting || state.status === "running") return;
    setStarting(true);
    setRunError(null);
    try {
      const result = await startResearchNow();
      if (result.state) {
        setState(result.state);
        wasRunningRef.current = result.state.status === "running";
      }
      if (!result.ok && result.state?.status !== "running") {
        setRunError(result.error ?? "启动搜索失败");
      }
    } catch {
      setRunError("启动搜索失败，请稍后重试");
    } finally {
      setStarting(false);
    }
  };

  const meta = statusMeta[state.status] ?? statusMeta.idle;
  const running = state.status === "running" || starting;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-zinc-500">
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      <span>{starting ? "正在启动搜索…" : meta.label}</span>

      {state.status === "running" && !starting && (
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

      {runError && <span className="text-rose-500">{runError}</span>}

      {showRunButton && (
        <button
          type="button"
          onClick={handleRun}
          disabled={running}
          className="btn-primary btn-sm ml-1"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`}
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
          {running ? "搜索中…" : "立即搜索"}
        </button>
      )}
    </div>
  );
}
