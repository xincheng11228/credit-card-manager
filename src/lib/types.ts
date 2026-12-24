export type WaiverType = "none" | "amount" | "count" | "both";
export type WaiverPeriod = "calendar" | "anniversary";
export type TxType = "expense" | "repayment";

export type Card = {
  id: number;
  bank: string;
  name: string;
  last4: string | null;
  network: string;
  billingDay: number | null;
  dueDay: number | null;
  creditLimit: number;
  annualFee: number;
  waiverType: WaiverType;
  waiverAmount: number | null;
  waiverCount: number | null;
  waiverPeriod: WaiverPeriod;
  openDate: string | null;
  notes: string | null;
  imagePath: string | null;
  isActive: number;
  createdAt: string;
};

export type Transaction = {
  id: number;
  cardId: number;
  type: TxType;
  amount: number;
  occurredOn: string;
  note: string | null;
  createdAt: string;
};

export type TransactionWithCard = Transaction & {
  bank: string;
  cardName: string;
  last4: string | null;
};

export type FeePeriod = {
  start: string;
  endExclusive: string;
  label: string;
};

export type FeeProgress = {
  periodLabel: string;
  requiresAmount: boolean;
  requiresCount: boolean;
  spentAmount: number;
  spentCount: number;
  targetAmount: number | null;
  targetCount: number | null;
  amountMet: boolean;
  countMet: boolean;
  met: boolean;
  remainingAmount: number;
  remainingCount: number;
  amountPct: number;
  countPct: number;
};

export type DueInfo = {
  iso: string;
  label: string;
  daysLeft: number;
};

export type CardSummary = Card & {
  used: number;
  available: number;
  utilization: number;
  due: DueInfo | null;
  billing: DueInfo | null;
  feePeriod: FeePeriod;
  fee: FeeProgress;
};

export type CardUsage = {
  used: number;
  expenseTotal: number;
  repaymentTotal: number;
  monthExpense: number;
  monthRepayment: number;
};

export type Benefit = {
  id: number;
  cardId: number;
  title: string;
  category: string;
  description: string | null;
  validUntil: string | null;
  createdAt: string;
};

export type BenefitWithCard = Benefit & {
  bank: string;
  cardName: string;
  last4: string | null;
};

export type CardInput = {
  bank: string;
  name: string;
  last4: string | null;
  network: string;
  billingDay: number | null;
  dueDay: number | null;
  creditLimit: number;
  annualFee: number;
  waiverType: WaiverType;
  waiverAmount: number | null;
  waiverCount: number | null;
  waiverPeriod: WaiverPeriod;
  openDate: string | null;
  notes: string | null;
};

export type CardFormState = { error?: string } | null;

export type MonthlyStats = {
  expense: number;
  repayment: number;
};

export type OfferStatus = "pending" | "accepted" | "ignored";
export type ResearchStatus = "idle" | "running" | "success" | "error";

export type Offer = {
  id: number;
  bank: string;
  cardName: string | null;
  title: string;
  category: string;
  summary: string | null;
  validFrom: string | null;
  validUntil: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
  confidence: number | null;
  status: OfferStatus;
  discoveredAt: string;
  decidedAt: string | null;
};

export type ResearchState = {
  status: ResearchStatus;
  lastRunAt: string | null;
  lastFinishedAt: string | null;
  lastError: string | null;
  lastSummary: string | null;
  pendingCount: number;
  acceptedCount: number;
};

export type StartResearchResult = {
  ok: boolean;
  error?: string;
  state: ResearchState;
};

export type AppSettings = {
  smtpHost: string;
  smtpPort: number;
  smtpSecure: number;
  smtpUser: string | null;
  smtpPass: string | null;
  mailTo: string | null;
  barkKey: string | null;
  deepseekApiKey: string | null;
  reminderDays: string;
  enabled: number;
};

export type ReminderLogEntry = {
  id: number;
  cardId: number;
  dueDate: string;
  daysBefore: number;
  channel: string;
  sentAt: string;
  bank: string;
  cardName: string;
};

export type CardArtCandidate = {
  path: string;
  sourceUrl: string;
  sourceTitle: string;
  width: number | null;
  height: number | null;
};

export type BillSource = "alipay" | "wechat";

export type ImportCardOption = {
  id: number;
  bank: string;
  name: string;
  last4: string | null;
  isActive: number;
};

export type BillPreviewRow = {
  key: string;
  occurredOn: string;
  paidAt: string;
  amount: number;
  merchant: string;
  item: string;
  paymentMethod: string;
  note: string;
  importKey: string;
  alreadyImported: boolean;
  suggestedCardId: number | null;
  matchLabel: string | null;
};

export type BillParseResult = {
  batchId: string;
  source: BillSource;
  fileName: string;
  totalRecords: number;
  ignoredCount: number;
  duplicateCount: number;
  rows: BillPreviewRow[];
};

export type BillParseState = {
  error?: string;
  result?: BillParseResult;
} | null;

export type BillImportState = { error?: string } | null;
