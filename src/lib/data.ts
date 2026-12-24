import { getDb } from "./db";
import {
  computeFeeProgress,
  getFeePeriod,
  nextBillingDate,
  nextDueDate,
  toISO,
  utilization,
} from "./finance";
import type {
  AppSettings,
  Card,
  CardSummary,
  CardUsage,
  MonthlyStats,
  Offer,
  OfferStatus,
  ReminderLogEntry,
  ResearchState,
  ResearchStatus,
  Transaction,
  TransactionWithCard,
} from "./types";

const CARD_COLUMNS = `
  id, bank, name, last4, network,
  billing_day AS billingDay,
  due_day AS dueDay,
  credit_limit AS creditLimit,
  annual_fee AS annualFee,
  waiver_type AS waiverType,
  waiver_amount AS waiverAmount,
  waiver_count AS waiverCount,
  waiver_period AS waiverPeriod,
  open_date AS openDate,
  notes,
  image_path AS imagePath,
  is_active AS isActive,
  created_at AS createdAt
`;

const TX_COLUMNS = `
  id,
  card_id AS cardId,
  type,
  amount,
  occurred_on AS occurredOn,
  note,
  created_at AS createdAt
`;

export function listCards(includeInactive = true): Card[] {
  const where = includeInactive ? "" : "WHERE is_active = 1";
  return getDb()
    .prepare(
      `SELECT ${CARD_COLUMNS} FROM cards ${where} ORDER BY is_active DESC, id ASC`,
    )
    .all() as unknown as Card[];
}

export function getCard(id: number): Card | null {
  const row = getDb()
    .prepare(`SELECT ${CARD_COLUMNS} FROM cards WHERE id = ?`)
    .get(id);
  if (!row) return null;
  // Spread into a plain object so it can be passed to Client Components.
  return { ...(row as unknown as Card) };
}

function getUsedByCard(): Map<number, number> {
  const rows = getDb()
    .prepare(
      `SELECT card_id AS cardId,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE -amount END), 0) AS used
       FROM transactions
       GROUP BY card_id`,
    )
    .all() as unknown as { cardId: number; used: number }[];
  return new Map(rows.map((row) => [row.cardId, row.used]));
}

function getUsed(cardId: number): number {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE -amount END), 0) AS used
       FROM transactions
       WHERE card_id = ?`,
    )
    .get(cardId) as unknown as { used: number } | undefined;
  return row?.used ?? 0;
}

function getPeriodSpend(
  cardId: number,
  start: string,
  endExclusive: string,
): { amount: number; count: number } {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS count
       FROM transactions
       WHERE card_id = ?
         AND type = 'expense'
         AND occurred_on >= ?
         AND occurred_on < ?`,
    )
    .get(cardId, start, endExclusive) as unknown as
    | { amount: number; count: number }
    | undefined;
  return row ?? { amount: 0, count: 0 };
}

function buildSummary(card: Card, rawUsed: number): CardSummary {
  const used = Math.max(rawUsed, 0);
  const period = getFeePeriod(card);
  const spend = getPeriodSpend(card.id, period.start, period.endExclusive);

  return {
    ...card,
    used,
    available: Math.max(card.creditLimit - used, 0),
    utilization: utilization(used, card.creditLimit),
    due: nextDueDate(card.dueDay),
    billing: nextBillingDate(card.billingDay),
    feePeriod: period,
    fee: computeFeeProgress(card, period, spend.amount, spend.count),
  };
}

export function getCardSummaries(includeInactive = true): CardSummary[] {
  const usedMap = getUsedByCard();
  return listCards(includeInactive).map((card) =>
    buildSummary(card, usedMap.get(card.id) ?? 0),
  );
}

export function listTransactions(cardId: number): Transaction[] {
  return getDb()
    .prepare(
      `SELECT ${TX_COLUMNS}
       FROM transactions
       WHERE card_id = ?
       ORDER BY occurred_on DESC, id DESC`,
    )
    .all(cardId) as unknown as Transaction[];
}

export function listRecentTransactions(limit = 6): TransactionWithCard[] {
  return getDb()
    .prepare(
      `SELECT t.id, t.card_id AS cardId, t.type, t.amount,
              t.occurred_on AS occurredOn, t.note, t.created_at AS createdAt,
              c.bank, c.name AS cardName, c.last4
       FROM transactions t
       JOIN cards c ON c.id = t.card_id
       ORDER BY t.occurred_on DESC, t.id DESC
       LIMIT ?`,
    )
    .all(limit) as unknown as TransactionWithCard[];
}

export function getCardUsedAmount(cardId: number): number {
  return Math.max(getUsed(cardId), 0);
}

function getCardUsage(cardId: number, now = new Date()): CardUsage {
  const totals = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenseTotal,
              COALESCE(SUM(CASE WHEN type = 'repayment' THEN amount ELSE 0 END), 0) AS repaymentTotal
       FROM transactions
       WHERE card_id = ?`,
    )
    .get(cardId) as unknown as {
    expenseTotal: number;
    repaymentTotal: number;
  };

  const year = now.getFullYear();
  const month = now.getMonth();
  const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthEnd = toISO(new Date(year, month + 1, 1));
  const monthTotals = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS monthExpense,
              COALESCE(SUM(CASE WHEN type = 'repayment' THEN amount ELSE 0 END), 0) AS monthRepayment
       FROM transactions
       WHERE card_id = ? AND occurred_on >= ? AND occurred_on < ?`,
    )
    .get(cardId, monthStart, monthEnd) as unknown as {
    monthExpense: number;
    monthRepayment: number;
  };

  return {
    used: Math.max(getUsed(cardId), 0),
    expenseTotal: totals?.expenseTotal ?? 0,
    repaymentTotal: totals?.repaymentTotal ?? 0,
    monthExpense: monthTotals?.monthExpense ?? 0,
    monthRepayment: monthTotals?.monthRepayment ?? 0,
  };
}

export type CardDetail = {
  card: CardSummary;
  transactions: Transaction[];
  usage: CardUsage;
};

export function getCardDetail(id: number): CardDetail | null {
  const card = getCard(id);
  if (!card) return null;
  return {
    card: buildSummary(card, getUsed(id)),
    transactions: listTransactions(id),
    usage: getCardUsage(id),
  };
}

const OFFER_COLUMNS = `
  id, bank, card_name AS cardName, title, category, summary,
  valid_from AS validFrom, valid_until AS validUntil,
  source_url AS sourceUrl, source_title AS sourceTitle,
  confidence, status, discovered_at AS discoveredAt,
  decided_at AS decidedAt
`;

export function listOffers(status: OfferStatus, limit = 100): Offer[] {
  return getDb()
    .prepare(
      `SELECT ${OFFER_COLUMNS}
       FROM offers
       WHERE status = ?
       ORDER BY discovered_at DESC, id DESC
       LIMIT ?`,
    )
    .all(status, limit) as unknown as Offer[];
}

export function listAcceptedOffersByBank(bank: string): Offer[] {
  return getDb()
    .prepare(
      `SELECT ${OFFER_COLUMNS}
       FROM offers
       WHERE status = 'accepted' AND bank = ?
       ORDER BY decided_at DESC, id DESC`,
    )
    .all(bank) as unknown as Offer[];
}

export function getResearchState(): ResearchState {
  const row = getDb()
    .prepare(
      `SELECT status,
              last_run_at AS lastRunAt,
              last_finished_at AS lastFinishedAt,
              last_error AS lastError,
              last_summary AS lastSummary
       FROM research_state
       WHERE id = 1`,
    )
    .get() as unknown as
    | {
        status: string;
        lastRunAt: string | null;
        lastFinishedAt: string | null;
        lastError: string | null;
        lastSummary: string | null;
      }
    | undefined;

  const counts = getDb()
    .prepare(`SELECT status, COUNT(*) AS count FROM offers GROUP BY status`)
    .all() as unknown as { status: string; count: number }[];
  const byStatus = new Map(counts.map((row) => [row.status, row.count]));

  let status = (row?.status as ResearchStatus | undefined) ?? "idle";
  let lastError = row?.lastError ?? null;

  if (status === "running" && row?.lastRunAt) {
    const startedAt = new Date(row.lastRunAt.replace(" ", "T"));
    const stale =
      Number.isFinite(startedAt.getTime()) &&
      Date.now() - startedAt.getTime() > 15 * 60 * 1000;
    if (stale) {
      status = "error";
      lastError = "上次更新未正常结束，可能被中断；下次定时任务会重试。";
    }
  }

  return {
    status,
    lastRunAt: row?.lastRunAt ?? null,
    lastFinishedAt: row?.lastFinishedAt ?? null,
    lastError,
    lastSummary: row?.lastSummary ?? null,
    pendingCount: byStatus.get("pending") ?? 0,
    acceptedCount: byStatus.get("accepted") ?? 0,
  };
}

export function getAppSettings(): AppSettings {
  const row = getDb()
    .prepare(
      `SELECT smtp_host AS smtpHost,
              smtp_port AS smtpPort,
              smtp_secure AS smtpSecure,
              smtp_user AS smtpUser,
              smtp_pass AS smtpPass,
              mail_to AS mailTo,
              bark_key AS barkKey,
              deepseek_api_key AS deepseekApiKey,
              reminder_days AS reminderDays,
              enabled
       FROM app_settings
       WHERE id = 1`,
    )
    .get() as unknown as AppSettings | undefined;

  return (
    row ?? {
      smtpHost: "smtp.qq.com",
      smtpPort: 465,
      smtpSecure: 1,
      smtpUser: null,
      smtpPass: null,
      mailTo: null,
      barkKey: null,
      deepseekApiKey: null,
      reminderDays: "3,1",
      enabled: 0,
    }
  );
}

export function getDeepseekApiKey(): string | null {
  const row = getDb()
    .prepare(
      `SELECT deepseek_api_key AS deepseekApiKey
       FROM app_settings
       WHERE id = 1`,
    )
    .get() as unknown as { deepseekApiKey: string | null } | undefined;
  const saved = row?.deepseekApiKey?.trim();
  if (saved) return saved;
  const fromEnv = process.env.DEEPSEEK_API_KEY?.trim();
  return fromEnv || null;
}

export function listReminderLog(limit = 10): ReminderLogEntry[] {
  return getDb()
    .prepare(
      `SELECT r.id, r.card_id AS cardId, r.due_date AS dueDate,
              r.days_before AS daysBefore, r.channel, r.sent_at AS sentAt,
              c.bank, c.name AS cardName
       FROM reminder_log r
       JOIN cards c ON c.id = r.card_id
       ORDER BY r.sent_at DESC, r.id DESC
       LIMIT ?`,
    )
    .all(limit) as unknown as ReminderLogEntry[];
}

export function getMonthlyStats(now = new Date()): MonthlyStats {
  const year = now.getFullYear();
  const month = now.getMonth();
  const start = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const end = toISO(new Date(year, month + 1, 1));

  const rows = getDb()
    .prepare(
      `SELECT type, COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE occurred_on >= ? AND occurred_on < ?
       GROUP BY type`,
    )
    .all(start, end) as unknown as { type: string; total: number }[];

  let expense = 0;
  let repayment = 0;
  for (const row of rows) {
    if (row.type === "expense") expense = row.total;
    if (row.type === "repayment") repayment = row.total;
  }
  return { expense, repayment };
}
