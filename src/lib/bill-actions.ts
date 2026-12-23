"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  BillParseError,
  buildBillNote,
  decodeBillText,
  matchCardForPayment,
  parseBillText,
} from "./bill-import";
import { listCards } from "./data";
import { getDb } from "./db";
import type {
  BillImportState,
  BillParseResult,
  BillParseState,
  BillPreviewRow,
  BillSource,
} from "./types";

const MAX_BILL_BYTES = 15 * 1024 * 1024;

export async function parseBillAction(
  _prevState: BillParseState,
  formData: FormData,
): Promise<BillParseState> {
  try {
    const file = formData.get("billFile");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "请选择要导入的账单 CSV 文件" };
    }
    const fileName = file.name || "bill.csv";
    if (!/\.(csv|txt)$/i.test(fileName)) {
      return {
        error: "请上传支付宝或微信导出的 CSV 文件（如果是压缩包，请先解压）",
      };
    }
    if (file.size > MAX_BILL_BYTES) {
      return { error: "账单文件不能超过 15MB，请按时间段分批导出" };
    }

    const sourcePrefRaw = String(formData.get("source") ?? "auto");
    const preferredSource =
      sourcePrefRaw === "alipay" || sourcePrefRaw === "wechat"
        ? sourcePrefRaw
        : "auto";

    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = decodeBillText(bytes);
    const parsed = parseBillText(text, preferredSource);

    const cards = listCards().map((card) => ({
      id: card.id,
      bank: card.bank,
      name: card.name,
      last4: card.last4,
      isActive: card.isActive,
    }));

    const existingRows = getDb()
      .prepare(
        `SELECT import_key AS importKey
         FROM transactions
         WHERE import_key IS NOT NULL`,
      )
      .all() as unknown as { importKey: string }[];
    const existingKeys = new Set(existingRows.map((row) => row.importKey));

    const seenKeys = new Set<string>();
    let duplicateCount = 0;
    const rows: BillPreviewRow[] = parsed.rows.map((row, index) => {
      const alreadyImported =
        existingKeys.has(row.importKey) || seenKeys.has(row.importKey);
      if (alreadyImported) {
        duplicateCount += 1;
      } else {
        seenKeys.add(row.importKey);
      }
      const match = matchCardForPayment(row.paymentMethod, cards);
      return {
        key: `${index}-${row.importKey}`,
        occurredOn: row.occurredOn,
        paidAt: row.paidAt,
        amount: row.amount,
        merchant: row.merchant,
        item: row.item,
        paymentMethod: row.paymentMethod,
        note: buildBillNote(parsed.source, row.merchant, row.item),
        importKey: row.importKey,
        alreadyImported,
        suggestedCardId: match.cardId,
        matchLabel: match.reason,
      };
    });

    if (rows.length === 0) {
      return {
        error:
          "没有找到用信用卡支付的支出记录。请确认上传的是正确的账单 CSV，并选择了正确的账单来源。",
      };
    }

    const result: BillParseResult = {
      batchId: randomUUID(),
      source: parsed.source,
      fileName,
      totalRecords: parsed.totalRecords,
      ignoredCount: parsed.ignoredCount,
      duplicateCount,
      rows,
    };
    return { result };
  } catch (error) {
    if (error instanceof BillParseError) {
      return { error: error.message };
    }
    console.error("parse bill failed", error);
    return {
      error: "解析账单失败，请确认文件是支付宝或微信导出的 CSV 账单",
    };
  }
}

type ConfirmedItem = {
  importKey: string;
  cardId: number;
  occurredOn: string;
  amount: number;
  note: string;
};

export async function importBillTransactions(
  _prevState: BillImportState,
  formData: FormData,
): Promise<BillImportState> {
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "导入数据已失效，请重新解析账单" };
  }
  if (!Array.isArray(raw)) {
    return { error: "导入数据已失效，请重新解析账单" };
  }

  const cardIds = new Set(listCards().map((card) => card.id));
  const items: ConfirmedItem[] = [];

  for (const entry of raw as Record<string, unknown>[]) {
    if (!entry || typeof entry !== "object") continue;
    const importKey =
      typeof entry.importKey === "string" ? entry.importKey.trim() : "";
    const cardId = Number(entry.cardId);
    const amount = Number(entry.amount);
    const occurredOn =
      typeof entry.occurredOn === "string" ? entry.occurredOn.trim() : "";
    const note =
      typeof entry.note === "string" ? entry.note.trim().slice(0, 120) : "";

    if (!/^(alipay|wechat):/.test(importKey) || importKey.length > 200) {
      return { error: "账单数据格式不正确，请重新解析" };
    }
    if (!Number.isInteger(cardId) || !cardIds.has(cardId)) {
      return { error: "有记录选择了不存在的卡片，请重新选择" };
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
      return { error: "账单金额格式不正确，请重新解析" };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
      return { error: "账单日期格式不正确，请重新解析" };
    }

    items.push({
      importKey,
      cardId,
      occurredOn,
      amount: Math.round(amount * 100) / 100,
      note,
    });
    if (items.length > 5000) {
      return { error: "单次导入记录过多，请按时间段分批导入" };
    }
  }

  if (items.length === 0) {
    return { error: "请先选择至少一条要导入的记录" };
  }

  const db = getDb();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO transactions
       (card_id, type, amount, occurred_on, note, import_source, import_key)
     VALUES (?, 'expense', ?, ?, ?, ?, ?)`,
  );

  let inserted = 0;
  let skipped = 0;
  let total = 0;
  const touchedCards = new Set<number>();

  db.exec("BEGIN");
  try {
    for (const item of items) {
      const source: BillSource = item.importKey.startsWith("alipay:")
        ? "alipay"
        : "wechat";
      const result = insert.run(
        item.cardId,
        item.amount,
        item.occurredOn,
        item.note || null,
        source,
        item.importKey,
      );
      if (Number(result.changes) > 0) {
        inserted += 1;
        total += item.amount;
        touchedCards.add(item.cardId);
      } else {
        skipped += 1;
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath("/import");
  for (const cardId of touchedCards) {
    revalidatePath(`/cards/${cardId}`);
  }

  const roundedTotal = Math.round(total * 100) / 100;
  redirect(
    `/import?imported=${inserted}&skipped=${skipped}&amount=${encodeURIComponent(
      roundedTotal.toFixed(2),
    )}`,
  );
}
