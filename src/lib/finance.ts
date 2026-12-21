import type {
  Card,
  DueInfo,
  FeePeriod,
  FeeProgress,
} from "./types";

const DAY_MS = 86_400_000;

export function toISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISO(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function yuan(value: number): string {
  return `¥${formatMoney(value)}`;
}

export function formatPercent(ratio: number): string {
  const percent = ratio * 100;
  if (percent === 0) return "0%";
  if (percent >= 10) return `${Math.round(percent)}%`;
  return `${Math.round(percent * 10) / 10}%`;
}

export function formatCN(iso: string): string {
  const date = parseISO(iso);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatCNShort(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function dateInMonth(year: number, month: number, day: number): Date {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

function nextMonthlyDate(day: number | null, from: Date): DueInfo | null {
  if (day == null || day < 1 || day > 31) return null;
  const base = startOfDay(from);
  const year = base.getFullYear();
  let month = base.getMonth();
  let candidate = dateInMonth(year, month, day);
  if (candidate.getTime() < base.getTime()) {
    month += 1;
    candidate = dateInMonth(year, month, day);
  }
  const daysLeft = Math.round((candidate.getTime() - base.getTime()) / DAY_MS);
  return {
    iso: toISO(candidate),
    label: formatCNShort(candidate),
    daysLeft,
  };
}

export function nextDueDate(
  dueDay: number | null,
  from = new Date(),
): DueInfo | null {
  return nextMonthlyDate(dueDay, from);
}

export function nextBillingDate(
  billingDay: number | null,
  from = new Date(),
): DueInfo | null {
  return nextMonthlyDate(billingDay, from);
}

export function dueCountdownText(daysLeft: number): string {
  if (daysLeft === 0) return "今天到期";
  if (daysLeft === 1) return "明天到期";
  return `还剩 ${daysLeft} 天`;
}

export function getFeePeriod(
  card: Pick<Card, "waiverPeriod" | "openDate">,
  today = new Date(),
): FeePeriod {
  const todayMid = startOfDay(today);

  if (card.waiverPeriod === "anniversary" && card.openDate) {
    const open = parseISO(card.openDate);
    let startYear = todayMid.getFullYear();
    let start = new Date(startYear, open.getMonth(), open.getDate());
    if (start.getTime() > todayMid.getTime()) {
      startYear -= 1;
      start = new Date(startYear, open.getMonth(), open.getDate());
    }
    const end = new Date(startYear + 1, open.getMonth(), open.getDate());
    return {
      start: toISO(start),
      endExclusive: toISO(end),
      label: `${startYear}–${startYear + 1} 年度`,
    };
  }

  const year = todayMid.getFullYear();
  return {
    start: `${year}-01-01`,
    endExclusive: `${year + 1}-01-01`,
    label: `${year} 年度`,
  };
}

export function computeFeeProgress(
  card: Pick<Card, "waiverType" | "waiverAmount" | "waiverCount">,
  period: FeePeriod,
  spentAmount: number,
  spentCount: number,
): FeeProgress {
  const requiresAmount =
    card.waiverType === "amount" || card.waiverType === "both";
  const requiresCount =
    card.waiverType === "count" || card.waiverType === "both";
  const targetAmount = requiresAmount ? (card.waiverAmount ?? 0) : null;
  const targetCount = requiresCount ? (card.waiverCount ?? 0) : null;
  const amountMet = !requiresAmount || spentAmount >= (targetAmount ?? 0);
  const countMet = !requiresCount || spentCount >= (targetCount ?? 0);

  return {
    periodLabel: period.label,
    requiresAmount,
    requiresCount,
    spentAmount,
    spentCount,
    targetAmount,
    targetCount,
    amountMet,
    countMet,
    met: amountMet && countMet,
    remainingAmount:
      targetAmount != null ? Math.max(targetAmount - spentAmount, 0) : 0,
    remainingCount:
      targetCount != null ? Math.max(targetCount - spentCount, 0) : 0,
    amountPct:
      targetAmount && targetAmount > 0
        ? Math.min(spentAmount / targetAmount, 1)
        : 0,
    countPct:
      targetCount && targetCount > 0
        ? Math.min(spentCount / targetCount, 1)
        : 0,
  };
}

export function utilization(used: number, limit: number): number {
  return limit > 0 ? used / limit : 0;
}

export function waiverRuleText(
  card: Pick<Card, "waiverType" | "waiverAmount" | "waiverCount" | "annualFee">,
): string {
  const amount = card.waiverAmount ?? 0;
  const count = card.waiverCount ?? 0;
  switch (card.waiverType) {
    case "amount":
      return `年消费满 ${yuan(amount)} 免年费`;
    case "count":
      return `年消费满 ${count} 笔免年费`;
    case "both":
      return `年消费满 ${yuan(amount)} 且满 ${count} 笔免年费`;
    default:
      return card.annualFee > 0
        ? `刚性年费 ${yuan(card.annualFee)}/年`
        : "免年费";
  }
}
