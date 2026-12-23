import { createHash } from "node:crypto";
import type { BillSource, ImportCardOption } from "./types";

export type ParsedBillRow = {
  occurredOn: string;
  paidAt: string;
  amount: number;
  merchant: string;
  item: string;
  paymentMethod: string;
  orderNo: string;
  status: string;
  importKey: string;
};

export type ParsedBill = {
  source: BillSource;
  totalRecords: number;
  ignoredCount: number;
  rows: ParsedBillRow[];
};

export class BillParseError extends Error {}

export function sourceLabel(source: BillSource): string {
  return source === "alipay" ? "支付宝" : "微信支付";
}

export function decodeBillText(bytes: Uint8Array): string {
  if (bytes.length === 0) {
    throw new BillParseError("账单文件是空的");
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (
      text.includes("交易") ||
      text.includes("支付宝") ||
      text.includes("微信")
    ) {
      return text;
    }
  } catch {
    // Not valid UTF-8 (Alipay CSV is usually GBK/GB18030).
  }
  return new TextDecoder("gb18030").decode(bytes);
}

function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (
      line.includes("交易时间") ||
      (line.includes("交易号") && line.includes("金额"))
    ) {
      const tabs = (line.match(/\t/g) ?? []).length;
      const commas = (line.match(/,/g) ?? []).length;
      return tabs > commas ? "\t" : ",";
    }
  }
  return ",";
}

function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.trim() === "") {
      inQuotes = true;
      field = "";
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    if (ch === "\r") continue;
    field += ch;
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function normalizeCell(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .replace(/\s+/g, "")
    .replace(/（/g, "(")
    .replace(/）/g, ")");
}

function findColumn(header: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const index = header.indexOf(alias);
    if (index !== -1) return index;
  }
  return -1;
}

function parseDateOnly(value: string): string | null {
  const match = value.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseAmount(value: string): number {
  const cleaned = value
    .replace(/[¥￥,\s]/g, "")
    .replace(/元$/, "");
  if (!cleaned) return NaN;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : NaN;
}

function normalizeOrderNo(value: string): string {
  return value.replace(/^[\s'"]+|[\s'"]+$/g, "").replace(/^="?|"$/g, "");
}

function isSuccessStatus(status: string): boolean {
  const value = status.replace(/\s+/g, "");
  if (!value) return false;
  if (/退款|关闭|失败|取消|撤销|撤回|未付款|待付款/.test(value)) {
    return false;
  }
  return /成功|完成|已支付|已收|等待确认收货|等待收货/.test(value);
}

function buildImportKey(
  source: BillSource,
  orderNo: string,
  row: Omit<ParsedBillRow, "importKey">,
): string {
  if (orderNo) return `${source}:${orderNo}`;
  const digest = createHash("sha256")
    .update(
      [
        row.occurredOn,
        row.paidAt,
        row.amount.toFixed(2),
        row.merchant,
        row.item,
        row.paymentMethod,
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 32);
  return `${source}:h:${digest}`;
}

export function buildBillNote(
  source: BillSource,
  merchant: string,
  item: string,
): string {
  const label = sourceLabel(source);
  const parts = [label];
  const merchantText = merchant.trim();
  const itemText = item.trim();
  if (merchantText) parts.push(merchantText);
  if (itemText && itemText !== merchantText) parts.push(itemText);
  if (!merchantText && !itemText) parts.push("账单消费");
  const note = parts.join(" · ");
  return note.length > 100 ? `${note.slice(0, 99)}…` : note;
}

export function parseBillText(
  text: string,
  preferredSource: "auto" | BillSource = "auto",
): ParsedBill {
  const delimiter = detectDelimiter(text);
  const allRows = parseCsv(text, delimiter);

  let headerIndex = -1;
  let header: string[] = [];
  for (let i = 0; i < allRows.length; i += 1) {
    const cells = allRows[i].map(normalizeCell);
    const hasTime =
      cells.includes("交易时间") ||
      cells.includes("交易创建时间") ||
      cells.includes("付款时间");
    const hasFlow = cells.includes("收/支") || cells.includes("收支");
    const hasAmount = cells.some(
      (cell) => cell === "金额" || cell === "金额(元)",
    );
    if (hasTime && hasFlow && hasAmount) {
      headerIndex = i;
      header = cells;
      break;
    }
  }

  if (headerIndex === -1) {
    throw new BillParseError(
      "没有找到支付宝或微信账单的表头。请上传从支付宝/微信导出的 CSV 账单文件（压缩包请先解压）。",
    );
  }

  const timeIdx = findColumn(header, ["交易时间", "付款时间", "交易创建时间"]);
  const flowIdx = findColumn(header, ["收/支", "收支"]);
  const amountIdx = findColumn(header, ["金额(元)", "金额"]);
  const methodIdx = findColumn(header, [
    "收/付款方式",
    "付款方式",
    "支付方式",
  ]);
  const statusIdx = findColumn(header, ["交易状态", "当前状态"]);
  const merchantIdx = findColumn(header, ["交易对方"]);
  const itemIdx = findColumn(header, ["商品说明", "商品名称", "商品"]);
  const orderIdx = findColumn(header, [
    "交易订单号",
    "交易单号",
    "交易号",
    "商家订单号",
    "商户单号",
  ]);

  if (methodIdx === -1) {
    throw new BillParseError(
      "这份账单里没有「收/付款方式」列，无法判断用的是哪张信用卡，也看不到尾号。请在支付宝 App 里用「我的 → 账单 → 右上角… → 开具交易流水证明 → 用于个人对账」导出新版 CSV 后再导入。",
    );
  }
  if (timeIdx === -1 || flowIdx === -1 || amountIdx === -1 || statusIdx === -1) {
    throw new BillParseError(
      "账单缺少必要的列（交易时间、收/支、金额、交易状态），无法解析。请确认上传的是支付宝或微信导出的 CSV 账单。",
    );
  }

  let source: BillSource;
  if (preferredSource !== "auto") {
    source = preferredSource;
  } else if (
    header.includes("收/付款方式") ||
    header.includes("交易订单号") ||
    text.includes("支付宝交易")
  ) {
    source = "alipay";
  } else if (
    header.includes("当前状态") ||
    header.includes("交易单号") ||
    header.includes("支付方式") ||
    text.includes("微信支付")
  ) {
    source = "wechat";
  } else if (text.includes("支付宝")) {
    source = "alipay";
  } else {
    throw new BillParseError(
      "无法识别这份账单是支付宝还是微信，请在上方选择账单来源后重试。",
    );
  }

  let totalRecords = 0;
  let ignoredCount = 0;
  const rows: ParsedBillRow[] = [];

  for (let i = headerIndex + 1; i < allRows.length; i += 1) {
    const cells = allRows[i].map((cell) => cell.trim());
    if (cells.every((cell) => cell === "")) continue;
    const paidAt = cells[timeIdx] ?? "";
    const occurredOn = parseDateOnly(paidAt);
    if (!occurredOn) continue;

    totalRecords += 1;
    const flow = (cells[flowIdx] ?? "").replace(/\s+/g, "");
    const method = cells[methodIdx] ?? "";
    const status = cells[statusIdx] ?? "";
    const amount = parseAmount(cells[amountIdx] ?? "");
    const isCreditCardExpense =
      flow === "支出" &&
      method.includes("信用卡") &&
      isSuccessStatus(status) &&
      Number.isFinite(amount) &&
      amount > 0;

    if (!isCreditCardExpense) {
      ignoredCount += 1;
      continue;
    }

    const merchant = merchantIdx >= 0 ? (cells[merchantIdx] ?? "") : "";
    const item = itemIdx >= 0 ? (cells[itemIdx] ?? "") : "";
    const orderNo = orderIdx >= 0 ? normalizeOrderNo(cells[orderIdx] ?? "") : "";

    const base = {
      occurredOn,
      paidAt,
      amount,
      merchant,
      item,
      paymentMethod: method,
      orderNo,
      status,
    };
    rows.push({
      ...base,
      importKey: buildImportKey(source, orderNo, base),
    });
  }

  return { source, totalRecords, ignoredCount, rows };
}

const BANK_ALIASES: Record<string, string> = {
  建行: "建设银行",
  工行: "工商银行",
  农行: "农业银行",
  中行: "中国银行",
  招行: "招商银行",
  交行: "交通银行",
  邮储: "邮政储蓄银行",
  浦发: "浦发银行",
  中信: "中信银行",
  民生: "民生银行",
  光大: "光大银行",
  兴业: "兴业银行",
  广发: "广发银行",
  平安: "平安银行",
  华夏: "华夏银行",
  浙商: "浙商银行",
};

function normalizeBankName(name: string): string {
  let bank = name
    .replace(/\s+/g, "")
    .replace(/股份有限公司|有限责任公司/g, "");
  if (bank === "邮储银行") bank = "邮政储蓄银行";
  if (bank.startsWith("中国") && bank.length > 4) bank = bank.slice(2);
  return bank;
}

function normalizeBankText(text: string): string {
  let out = text.replace(/\s+/g, "");
  for (const [short, full] of Object.entries(BANK_ALIASES)) {
    out = out.replace(new RegExp(`${short}(?!银行)`, "g"), full);
  }
  return out;
}

function bankMatches(cardBank: string, normalizedMethod: string): boolean {
  const bank = normalizeBankName(cardBank);
  if (bank.length < 2) return false;
  if (normalizedMethod.includes(bank)) return true;
  const core = bank.replace(/银行$/, "");
  return (
    core.length >= 2 &&
    core !== "中国" &&
    normalizedMethod.includes(core)
  );
}

function extractLast4(text: string): string | null {
  const match =
    text.match(/[（(]\s*(\d{4})\s*[)）]/) ??
    text.match(/尾号\s*(\d{4})/) ??
    text.match(/末四位\s*(\d{4})/);
  return match ? match[1] : null;
}

export function matchCardForPayment(
  paymentMethod: string,
  cards: ImportCardOption[],
): { cardId: number | null; reason: string | null } {
  const last4 = extractLast4(paymentMethod);
  const normalized = normalizeBankText(paymentMethod);

  if (last4) {
    const byLast4 = cards.filter((card) => card.last4 === last4);
    if (byLast4.length === 1) {
      return { cardId: byLast4[0].id, reason: `尾号 ${last4}` };
    }
    if (byLast4.length > 1) {
      const withBank = byLast4.filter((card) =>
        bankMatches(card.bank, normalized),
      );
      if (withBank.length === 1) {
        return { cardId: withBank[0].id, reason: `尾号 ${last4} + 银行` };
      }
      return {
        cardId: null,
        reason: `尾号 ${last4} 对应多张卡片，请手动选择`,
      };
    }
    return { cardId: null, reason: `未找到尾号 ${last4} 的卡片` };
  }

  const byBank = cards.filter((card) => bankMatches(card.bank, normalized));
  if (byBank.length === 1) {
    return { cardId: byBank[0].id, reason: `${byBank[0].bank} 匹配` };
  }
  if (byBank.length > 1) {
    return { cardId: null, reason: "付款方式未显示尾号，请手动选择卡片" };
  }
  return { cardId: null, reason: "未匹配到卡片" };
}
