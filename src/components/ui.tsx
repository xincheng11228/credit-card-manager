import type { ReactNode } from "react";

const badgeTones = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/15",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/15",
  zinc: "bg-zinc-100 text-zinc-600 ring-zinc-500/15",
  sky: "bg-sky-50 text-sky-700 ring-sky-600/15",
} as const;

export type Tone = keyof typeof badgeTones;

export function Badge({
  tone = "zinc",
  children,
  className = "",
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeTones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const barTones = {
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  zinc: "bg-zinc-400",
  sky: "bg-sky-500",
} as const;

export type BarTone = keyof typeof barTones;

export function ProgressBar({
  value,
  tone = "emerald",
  className = "",
  trackClassName = "bg-zinc-100",
}: {
  value: number;
  tone?: BarTone;
  className?: string;
  trackClassName?: string;
}) {
  const width =
    Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div
      className={`h-2 w-full overflow-hidden rounded-full ${trackClassName} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-all ${barTones[tone]}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function utilizationTone(ratio: number): BarTone {
  if (ratio >= 0.9) return "rose";
  if (ratio >= 0.7) return "amber";
  return "emerald";
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-14 text-center">
      <p className="text-sm font-medium text-zinc-700">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-zinc-500">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
