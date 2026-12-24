"use server";

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { getAppSettings, getCard, getCardUsedAmount } from "./data";
import { todayISO } from "./finance";
import type {
  CardFormState,
  CardInput,
  TxType,
  WaiverPeriod,
  WaiverType,
} from "./types";

const execFileAsync = promisify(execFile) as (
  file: string,
  args: string[],
  options: { cwd: string; timeout: number; maxBuffer: number },
) => Promise<{ stdout: string; stderr: string }>;

class FormError extends Error {}

function fail(message: string): never {
  throw new FormError(message);
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(formData: FormData, key: string): string | null {
  const value = text(formData, key);
  return value ? value : null;
}

type NumberOptions = {
  required?: boolean;
  min?: number;
  max?: number;
  label: string;
};

function numberField(
  formData: FormData,
  key: string,
  { required = false, min = 0, max = 1_000_000_000, label }: NumberOptions,
): number | null {
  const raw = text(formData, key);
  if (!raw) {
    if (required) fail(`请填写${label}`);
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) fail(`${label}格式不正确`);
  if (value < min) fail(`${label}不能小于 ${min}`);
  if (value > max) fail(`${label}超出合理范围`);
  return value;
}

function integerField(
  formData: FormData,
  key: string,
  options: NumberOptions,
): number | null {
  const value = numberField(formData, key, options);
  if (value != null && !Number.isInteger(value)) {
    fail(`${options.label}需为整数`);
  }
  return value;
}

function parseCardInput(formData: FormData): CardInput {
  const bank = text(formData, "bank") || fail("请填写发卡银行");
  const name = text(formData, "name") || fail("请填写卡片名称");

  const last4 = optionalText(formData, "last4");
  if (last4 && !/^\d{4}$/.test(last4)) fail("尾号需为 4 位数字");

  const network = text(formData, "network") || "银联";
  const billingDay = integerField(formData, "billingDay", {
    min: 1,
    max: 31,
    label: "账单日",
  });
  const dueDay = integerField(formData, "dueDay", {
    min: 1,
    max: 31,
    label: "还款日",
  });

  const creditLimit = numberField(formData, "creditLimit", {
    required: true,
    min: 0,
    max: 100_000_000,
    label: "信用额度",
  }) as number;
  const annualFee = numberField(formData, "annualFee", {
    required: true,
    min: 0,
    max: 10_000_000,
    label: "年费",
  }) as number;

  const waiverTypeRaw = text(formData, "waiverType");
  const waiverType: WaiverType = (
    ["none", "amount", "count", "both"] as const
  ).includes(waiverTypeRaw as WaiverType)
    ? (waiverTypeRaw as WaiverType)
    : "none";

  const waiverAmount =
    waiverType === "amount" || waiverType === "both"
      ? numberField(formData, "waiverAmount", {
          required: true,
          min: 0.01,
          max: 100_000_000,
          label: "免年费消费金额",
        })
      : null;

  const waiverCount =
    waiverType === "count" || waiverType === "both"
      ? integerField(formData, "waiverCount", {
          required: true,
          min: 1,
          max: 10_000,
          label: "免年费消费笔数",
        })
      : null;

  const waiverPeriod: WaiverPeriod =
    text(formData, "waiverPeriod") === "anniversary"
      ? "anniversary"
      : "calendar";

  const openDate = optionalText(formData, "openDate");
  if (openDate && !/^\d{4}-\d{2}-\d{2}$/.test(openDate)) {
    fail("核卡日期格式不正确");
  }
  if (waiverPeriod === "anniversary" && !openDate) {
    fail("按核卡年统计时需要填写核卡日期");
  }

  return {
    bank,
    name,
    last4,
    network,
    billingDay,
    dueDay,
    creditLimit,
    annualFee,
    waiverType,
    waiverAmount,
    waiverCount,
    waiverPeriod,
    openDate,
    notes: optionalText(formData, "notes"),
  };
}

function toFormError(error: unknown): CardFormState {
  if (error instanceof FormError) return { error: error.message };
  throw error;
}

const CARD_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
const MAX_CARD_IMAGE_BYTES = 5 * 1024 * 1024;

async function saveCardImage(
  formData: FormData,
): Promise<string | undefined> {
  const file = formData.get("cardImage");
  if (!(file instanceof File) || file.size === 0) return undefined;
  const extension = CARD_IMAGE_TYPES[file.type];
  if (!extension) {
    fail("图片仅支持 JPG、PNG、WebP 或 AVIF");
  }
  if (file.size > MAX_CARD_IMAGE_BYTES) {
    fail("图片不能超过 5MB");
  }

  const dir = path.join(process.cwd(), "public", "uploads", "cards");
  await fs.mkdir(dir, { recursive: true });
  const filename = `${randomUUID()}.${extension}`;
  await fs.writeFile(
    path.join(dir, filename),
    Buffer.from(await file.arrayBuffer()),
  );
  return `/uploads/cards/${filename}`;
}

function parseExternalImageUrl(value: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.toString().length > 2000) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function deleteCardImageFile(imagePath: string | null | undefined) {
  if (!imagePath || !imagePath.startsWith("/uploads/cards/")) return;
  const filePath = path.join(process.cwd(), "public", imagePath);
  await fs.unlink(filePath).catch(() => {});
}

async function clearCandidateFiles() {
  const dir = path.join(process.cwd(), "public", "uploads", "candidates");
  try {
    const files = await fs.readdir(dir);
    await Promise.all(
      files.map((file) =>
        fs.unlink(path.join(dir, file)).catch(() => {}),
      ),
    );
  } catch {
    // directory may not exist
  }
}

async function moveCandidateImage(
  candidatePath: string,
): Promise<string | null> {
  if (!candidatePath.startsWith("/uploads/candidates/")) return null;
  const source = path.join(process.cwd(), "public", candidatePath);
  try {
    await fs.access(source);
  } catch {
    return null;
  }

  const extension = path.extname(source).toLowerCase();
  if (![".jpg", ".jpeg", ".png", ".webp"].includes(extension)) return null;

  const dir = path.join(process.cwd(), "public", "uploads", "cards");
  await fs.mkdir(dir, { recursive: true });
  const filename = `${randomUUID()}${extension}`;
  await fs.rename(source, path.join(dir, filename));
  await clearCandidateFiles();
  return `/uploads/cards/${filename}`;
}

const CARD_WRITE_COLUMNS = `
  bank, name, last4, network, billing_day, due_day,
  credit_limit, annual_fee, waiver_type, waiver_amount, waiver_count,
  waiver_period, open_date, notes, image_path
`;

export async function createCard(
  _prevState: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  let input: CardInput;
  let imagePath: string | null;
  try {
    input = parseCardInput(formData);
    const uploadedImage = await saveCardImage(formData);
    const generatedPath = text(formData, "generatedImagePath");
    const externalInput = text(formData, "externalImageUrl");
    let externalImage: string | null = null;
    if (externalInput) {
      externalImage = parseExternalImageUrl(externalInput);
      if (!externalImage) fail("网络图片链接格式不正确");
    }
    imagePath =
      uploadedImage ??
      (generatedPath ? await moveCandidateImage(generatedPath) : null) ??
      externalImage ??
      null;
  } catch (error) {
    return toFormError(error);
  }

  const result = getDb()
    .prepare(
      `INSERT INTO cards (${CARD_WRITE_COLUMNS})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.bank,
      input.name,
      input.last4,
      input.network,
      input.billingDay,
      input.dueDay,
      input.creditLimit,
      input.annualFee,
      input.waiverType,
      input.waiverAmount,
      input.waiverCount,
      input.waiverPeriod,
      input.openDate,
      input.notes,
      imagePath,
    );

  const id = Number(result.lastInsertRowid);
  revalidatePath("/");
  revalidatePath("/cards");
  redirect(`/cards/${id}`);
}

export async function updateCard(
  _prevState: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const id = Number(text(formData, "id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "卡片不存在" };
  const existing = getCard(id);
  if (!existing) return { error: "卡片不存在" };

  let input: CardInput;
  try {
    input = parseCardInput(formData);
  } catch (error) {
    return toFormError(error);
  }

  let imagePath = existing.imagePath;
  try {
    const uploadedImage = await saveCardImage(formData);
    const generatedPath = text(formData, "generatedImagePath");
    const externalInput = text(formData, "externalImageUrl");
    let externalImage: string | null = null;
    if (externalInput) {
      externalImage = parseExternalImageUrl(externalInput);
      if (!externalImage) fail("网络图片链接格式不正确");
    }
    let newImage: string | null = uploadedImage ?? null;
    if (!newImage && generatedPath) {
      newImage = await moveCandidateImage(generatedPath);
    }
    if (!newImage && externalImage) {
      newImage = externalImage;
    }
    if (newImage) {
      await deleteCardImageFile(existing.imagePath);
      imagePath = newImage;
    } else if (text(formData, "removeImage") === "1") {
      await deleteCardImageFile(existing.imagePath);
      imagePath = null;
    }
  } catch (error) {
    return toFormError(error);
  }

  getDb()
    .prepare(
      `UPDATE cards SET
         bank = ?, name = ?, last4 = ?, network = ?,
         billing_day = ?, due_day = ?, credit_limit = ?, annual_fee = ?,
         waiver_type = ?, waiver_amount = ?, waiver_count = ?, waiver_period = ?,
         open_date = ?, notes = ?, image_path = ?,
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`,
    )
    .run(
      input.bank,
      input.name,
      input.last4,
      input.network,
      input.billingDay,
      input.dueDay,
      input.creditLimit,
      input.annualFee,
      input.waiverType,
      input.waiverAmount,
      input.waiverCount,
      input.waiverPeriod,
      input.openDate,
      input.notes,
      imagePath,
      id,
    );

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${id}`);
  redirect(`/cards/${id}`);
}

export async function deleteCard(formData: FormData) {
  const id = Number(text(formData, "id"));
  if (Number.isInteger(id) && id > 0) {
    const card = getCard(id);
    getDb().prepare("DELETE FROM cards WHERE id = ?").run(id);
    await deleteCardImageFile(card?.imagePath);
  }
  revalidatePath("/");
  revalidatePath("/cards");
  redirect("/cards");
}

export async function toggleCardActive(formData: FormData) {
  const id = Number(text(formData, "id"));
  if (!Number.isInteger(id) || id <= 0) redirect("/cards");
  const card = getCard(id);
  if (!card) redirect("/cards");

  getDb()
    .prepare(
      `UPDATE cards
       SET is_active = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`,
    )
    .run(card.isActive ? 0 : 1, id);

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${id}`);
  redirect(`/cards/${id}`);
}

function safePath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function withError(path: string, message: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`;
}

export async function addTransaction(formData: FormData) {
  const redirectTo = safePath(text(formData, "redirectTo") || "/");
  const cardId = Number(text(formData, "cardId"));
  const type: TxType =
    text(formData, "type") === "repayment" ? "repayment" : "expense";
  const amount = Number(text(formData, "amount"));
  const occurredOn = text(formData, "occurredOn");
  const note = optionalText(formData, "note");

  if (!Number.isInteger(cardId) || cardId <= 0) {
    redirect(withError(redirectTo, "请选择一张卡片"));
  }
  if (!getCard(cardId)) {
    redirect(withError(redirectTo, "卡片不存在"));
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    redirect(withError(redirectTo, "请输入大于 0 的金额"));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    redirect(withError(redirectTo, "请选择正确的日期"));
  }

  getDb()
    .prepare(
      `INSERT INTO transactions (card_id, type, amount, occurred_on, note)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(cardId, type, amount, occurredOn, note);

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${cardId}`);
  redirect(redirectTo);
}

export async function deleteTransaction(formData: FormData) {
  const id = Number(text(formData, "id"));
  const redirectTo = safePath(text(formData, "redirectTo") || "/");

  if (Number.isInteger(id) && id > 0) {
    const row = getDb()
      .prepare(`SELECT card_id AS cardId FROM transactions WHERE id = ?`)
      .get(id) as unknown as { cardId: number } | undefined;
    getDb().prepare("DELETE FROM transactions WHERE id = ?").run(id);
    if (row) revalidatePath(`/cards/${row.cardId}`);
  }

  revalidatePath("/");
  revalidatePath("/cards");
  redirect(redirectTo);
}

export async function markCardRepaid(formData: FormData) {
  const id = Number(text(formData, "id"));
  if (!Number.isInteger(id) || id <= 0 || !getCard(id)) {
    redirect("/cards");
  }

  const used = Math.round(getCardUsedAmount(id) * 100) / 100;
  if (used <= 0) {
    redirect(`/cards/${id}?error=${encodeURIComponent("当前没有待还金额")}`);
  }

  getDb()
    .prepare(
      `INSERT INTO transactions (card_id, type, amount, occurred_on, note)
       VALUES (?, 'repayment', ?, ?, ?)`,
    )
    .run(id, used, todayISO(), "一键标记已还款");

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${id}`);
  redirect(`/cards/${id}?repaid=${encodeURIComponent(String(used))}`);
}

export async function addBenefit(formData: FormData) {
  const cardId = Number(text(formData, "cardId"));
  const redirectTo = safePath(text(formData, "redirectTo") || "/");
  const title = text(formData, "title");
  const category = optionalText(formData, "category") ?? "其他";
  const description = optionalText(formData, "description");
  const validUntil = optionalText(formData, "validUntil");

  if (!Number.isInteger(cardId) || cardId <= 0 || !getCard(cardId)) {
    redirect(withError(redirectTo, "卡片不存在"));
  }
  if (!title) {
    redirect(withError(redirectTo, "请填写权益名称"));
  }
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
    redirect(withError(redirectTo, "有效期格式不正确"));
  }

  getDb()
    .prepare(
      `INSERT INTO benefits (card_id, title, category, description, valid_until)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(cardId, title, category, description, validUntil);

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${cardId}`);
  redirect(redirectTo);
}

export async function deleteBenefit(formData: FormData) {
  const id = Number(text(formData, "id"));
  const redirectTo = safePath(text(formData, "redirectTo") || "/");

  if (Number.isInteger(id) && id > 0) {
    const row = getDb()
      .prepare(`SELECT card_id AS cardId FROM benefits WHERE id = ?`)
      .get(id) as unknown as { cardId: number } | undefined;
    getDb().prepare("DELETE FROM benefits WHERE id = ?").run(id);
    if (row) revalidatePath(`/cards/${row.cardId}`);
  }

  revalidatePath("/");
  revalidatePath("/cards");
  redirect(redirectTo);
}

export async function updateBenefit(formData: FormData) {
  const id = Number(text(formData, "id"));
  const redirectTo = safePath(text(formData, "redirectTo") || "/");
  const title = text(formData, "title");
  const category = optionalText(formData, "category") ?? "其他";
  const description = optionalText(formData, "description");
  const validUntil = optionalText(formData, "validUntil");
  const editPath = `${redirectTo}${
    redirectTo.includes("?") ? "&" : "?"
  }editBenefit=${id}`;

  if (!Number.isInteger(id) || id <= 0) {
    redirect(withError(redirectTo, "权益不存在"));
  }
  if (!title) {
    redirect(withError(editPath, "请填写权益名称"));
  }
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
    redirect(withError(editPath, "有效期格式不正确"));
  }

  const row = getDb()
    .prepare(`SELECT card_id AS cardId FROM benefits WHERE id = ?`)
    .get(id) as unknown as { cardId: number } | undefined;
  if (!row) {
    redirect(withError(redirectTo, "权益不存在"));
  }

  getDb()
    .prepare(
      `UPDATE benefits
       SET title = ?, category = ?, description = ?, valid_until = ?
       WHERE id = ?`,
    )
    .run(title, category, description, validUntil, id);

  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath(`/cards/${row.cardId}`);
  redirect(`${redirectTo}${redirectTo.includes("?") ? "&" : "?"}benefitSaved=1`);
}

function setOfferStatus(formData: FormData, status: "accepted" | "ignored") {
  const id = Number(text(formData, "id"));
  if (Number.isInteger(id) && id > 0) {
    getDb()
      .prepare(
        `UPDATE offers
         SET status = ?, decided_at = datetime('now', 'localtime')
         WHERE id = ?`,
      )
      .run(status, id);
  }
  revalidatePath("/");
  revalidatePath("/offers");
  revalidatePath("/cards");
  redirect("/offers");
}

export async function acceptOffer(formData: FormData) {
  setOfferStatus(formData, "accepted");
}

export async function ignoreOffer(formData: FormData) {
  setOfferStatus(formData, "ignored");
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function saveSettings(formData: FormData) {
  const current = getAppSettings();

  const smtpHost = text(formData, "smtpHost") || "smtp.qq.com";
  const smtpPort = Number(text(formData, "smtpPort") || "465");
  const smtpSecure = text(formData, "smtpSecure") === "1" ? 1 : 0;
  const smtpUser = optionalText(formData, "smtpUser");
  const smtpPassInput = optionalText(formData, "smtpPass");
  const smtpPass =
    text(formData, "clearSmtpPass") === "1"
      ? null
      : (smtpPassInput ?? current.smtpPass);
  const mailTo = optionalText(formData, "mailTo");
  const barkKey =
    text(formData, "clearBarkKey") === "1"
      ? null
      : (optionalText(formData, "barkKey") ?? current.barkKey);
  const deepseekKeyInput =
    optionalText(formData, "deepseekApiKey")?.replace(/\s+/g, "") ?? null;
  const deepseekApiKey =
    text(formData, "clearDeepseekApiKey") === "1"
      ? null
      : (deepseekKeyInput ?? current.deepseekApiKey);
  const reminderDaysRaw = text(formData, "reminderDays") || "3,1";
  const enabled = text(formData, "enabled") === "1" ? 1 : 0;

  const failSettings = (message: string): never =>
    redirect(`/settings?error=${encodeURIComponent(message)}`);

  if (!smtpHost || /\s/.test(smtpHost)) {
    failSettings("请填写正确的 SMTP 服务器地址");
  }
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    failSettings("SMTP 端口不正确");
  }
  if (smtpUser && !isEmail(smtpUser)) {
    failSettings("发件邮箱格式不正确");
  }
  if (mailTo && !isEmail(mailTo)) {
    failSettings("收件邮箱格式不正确");
  }
  if (deepseekKeyInput && deepseekKeyInput.length > 300) {
    failSettings("DeepSeek API Key 格式不正确");
  }

  const days = [
    ...new Set(
      reminderDaysRaw
        .split(/[,，\s]+/)
        .map((part) => Number(part))
        .filter(
          (value) => Number.isInteger(value) && value >= 0 && value <= 60,
        ),
    ),
  ].sort((a, b) => b - a);
  if (days.length === 0) {
    failSettings("提醒天数格式不正确，例如：3,1");
  }

  const hasEmail = Boolean(smtpUser && smtpPass);
  const hasBark = Boolean(barkKey);
  if ((smtpUser && !smtpPass) || (!smtpUser && smtpPass)) {
    failSettings("邮件配置不完整：请同时填写发件邮箱和 SMTP 授权码");
  }
  if (enabled && !hasEmail && !hasBark) {
    failSettings("启用提醒前，请至少配置邮件或 Bark 推送");
  }

  getDb()
    .prepare(
      `UPDATE app_settings SET
         smtp_host = ?, smtp_port = ?, smtp_secure = ?,
         smtp_user = ?, smtp_pass = ?, mail_to = ?, bark_key = ?,
         deepseek_api_key = ?, reminder_days = ?, enabled = ?,
         updated_at = datetime('now', 'localtime')
       WHERE id = 1`,
    )
    .run(
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      mailTo,
      barkKey,
      deepseekApiKey,
      days.join(","),
      enabled,
    );

  revalidatePath("/settings");
  redirect("/settings?saved=1");
}

export async function sendTestNotification() {
  const settings = getAppSettings();
  const hasEmail = Boolean(settings.smtpUser && settings.smtpPass);
  const hasBark = Boolean(settings.barkKey);

  if (!hasEmail && !hasBark) {
    redirect(
      `/settings?test=error&message=${encodeURIComponent("请先保存邮件或 Bark 配置")}`,
    );
  }

  const scriptPath = path.join(
    process.cwd(),
    "scripts",
    "send-reminders.mjs",
  );

  let ok = true;
  let output = "";

  try {
    const result = await execFileAsync(process.execPath, [scriptPath, "--test"], {
      cwd: process.cwd(),
      timeout: 90_000,
      maxBuffer: 1024 * 1024,
    });
    output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
  } catch (error) {
    ok = false;
    const failure = error as {
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    output =
      `${failure.stdout ?? ""}\n${failure.stderr ?? ""}`.trim() ||
      failure.message ||
      "发送失败";
  }

  revalidatePath("/settings");
  const message = encodeURIComponent(output.slice(-400));

  if (ok) {
    redirect(`/settings?test=ok&message=${message}`);
  }
  redirect(`/settings?test=error&message=${message}`);
}
