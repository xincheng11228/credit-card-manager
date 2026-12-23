#!/usr/bin/env node
/**
 * 还款提醒：每天检查在用卡片的还款日，按设置的提前天数发送邮件 + Bark 推送。
 *
 * 运行：npm run reminders:send
 * 测试：npm run reminders:test
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import nodemailer from "nodemailer";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dataDir = path.join(root, "data");
const dbPath = path.join(dataDir, "credit-cards.db");
const TEST_MODE = process.argv.includes("--test");
const BARK_BASE = process.env.BARK_BASE_URL || "https://api.day.app";

fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  smtp_host TEXT NOT NULL DEFAULT 'smtp.qq.com',
  smtp_port INTEGER NOT NULL DEFAULT 465,
  smtp_secure INTEGER NOT NULL DEFAULT 1,
  smtp_user TEXT,
  smtp_pass TEXT,
  mail_to TEXT,
  bark_key TEXT,
  reminder_days TEXT NOT NULL DEFAULT '3,1',
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT OR IGNORE INTO app_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS reminder_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  days_before INTEGER NOT NULL,
  channel TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE (card_id, due_date, days_before, channel)
);
`);

const settings = db
  .prepare(
    `SELECT smtp_host AS smtpHost,
            smtp_port AS smtpPort,
            smtp_secure AS smtpSecure,
            smtp_user AS smtpUser,
            smtp_pass AS smtpPass,
            mail_to AS mailTo,
            bark_key AS barkKey,
            reminder_days AS reminderDays,
            enabled
     FROM app_settings
     WHERE id = 1`,
  )
  .get();

function pad(value) {
  return String(value).padStart(2, "0");
}

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

function localDateTime(date = new Date()) {
  return `${localDate(date)} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function log(message) {
  console.log(`[${localDateTime()}] ${message}`);
}

function logError(message) {
  console.error(`[${localDateTime()}] ${message}`);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseReminderDays(value) {
  return [
    ...new Set(
      String(value ?? "3,1")
        .split(/[,，\s]+/)
        .map((part) => Number(part))
        .filter(
          (number) => Number.isInteger(number) && number >= 0 && number <= 60,
        ),
    ),
  ].sort((a, b) => b - a);
}

function dateInMonth(year, month, day) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

function nextDue(dueDay, from = new Date()) {
  const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const due =
    dueDay == null || dueDay < 1 || dueDay > 31 ? null : Number(dueDay);
  if (due == null) return null;

  let year = base.getFullYear();
  let month = base.getMonth();
  let candidate = dateInMonth(year, month, due);
  if (candidate.getTime() < base.getTime()) {
    month += 1;
    candidate = dateInMonth(year, month, due);
  }

  return {
    iso: localDate(candidate),
    date: candidate,
    daysLeft: Math.round((candidate.getTime() - base.getTime()) / 86_400_000),
  };
}

function normalizeBarkKey(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  try {
    if (/^https?:\/\//i.test(raw)) {
      const parts = new URL(raw).pathname.split("/").filter(Boolean);
      return parts[parts.length - 1] || null;
    }
  } catch {
    return null;
  }
  const parts = raw.split("/").filter(Boolean);
  return parts[parts.length - 1] || null;
}

function createTransport() {
  if (!settings?.smtpHost || !settings?.smtpUser || !settings?.smtpPass) {
    return null;
  }
  return nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort) || 465,
    secure: Boolean(settings.smtpSecure),
    auth: {
      user: settings.smtpUser,
      pass: settings.smtpPass,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

async function sendEmail(transport, subject, text, html) {
  const to = settings.mailTo || settings.smtpUser;
  await transport.sendMail({
    from: `"信用卡管家" <${settings.smtpUser}>`,
    to,
    subject,
    text,
    html,
  });
  return to;
}

async function sendBark(key, title, body) {
  const response = await fetch(`${BARK_BASE}/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      device_key: key,
      title,
      body,
      group: "信用卡管家",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (typeof data.code === "number" && data.code !== 200)) {
    throw new Error(
      `Bark 推送失败（HTTP ${response.status}${
        data.message ? `：${data.message}` : ""
      }）`,
    );
  }
}

function hasReminderLog(cardId, dueDate, daysBefore, channel) {
  const row = db
    .prepare(
      `SELECT 1 AS found
       FROM reminder_log
       WHERE card_id = ? AND due_date = ? AND days_before = ? AND channel = ?`,
    )
    .get(cardId, dueDate, daysBefore, channel);
  return Boolean(row);
}

function insertReminderLog(cardId, dueDate, daysBefore, channel) {
  db.prepare(
    `INSERT OR IGNORE INTO reminder_log
       (card_id, due_date, days_before, channel)
     VALUES (?, ?, ?, ?)`,
  ).run(cardId, dueDate, daysBefore, channel);
}

function buildMessage(card, due) {
  const last4 = card.last4 ? `（尾号 ${card.last4}）` : "";
  const dueLabel = `${due.date.getMonth() + 1}月${due.date.getDate()}日`;
  const countdown =
    due.daysLeft === 0
      ? "今天到期"
      : due.daysLeft === 1
        ? "明天到期"
        : `还剩 ${due.daysLeft} 天`;

  const title = `还款提醒：${card.bank} ${card.name} ${countdown}`;
  const text = [
    "你有一张信用卡即将到还款日：",
    "",
    `银行：${card.bank}`,
    `卡片：${card.name}${last4}`,
    `还款日：${dueLabel}（${countdown}）`,
    `已用额度：¥${formatMoney(card.used)}`,
    "",
    "请记得在到期日前完成还款。",
    "",
    "—— 信用卡管家",
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#18181b;">
      <h2 style="margin:0 0 16px;font-size:18px;">信用卡还款提醒</h2>
      <p style="margin:0 0 16px;color:#52525b;">你有一张信用卡即将到还款日。</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#71717a;">银行</td><td style="padding:8px 0;text-align:right;">${escapeHtml(card.bank)}</td></tr>
        <tr><td style="padding:8px 0;color:#71717a;">卡片</td><td style="padding:8px 0;text-align:right;">${escapeHtml(card.name)}${escapeHtml(last4)}</td></tr>
        <tr><td style="padding:8px 0;color:#71717a;">还款日</td><td style="padding:8px 0;text-align:right;">${dueLabel}（${countdown}）</td></tr>
        <tr><td style="padding:8px 0;color:#71717a;">已用额度</td><td style="padding:8px 0;text-align:right;font-weight:600;">¥${formatMoney(card.used)}</td></tr>
      </table>
      <p style="margin:20px 0 0;color:#52525b;font-size:13px;">请记得在到期日前完成还款。</p>
      <p style="margin:24px 0 0;color:#a1a1aa;font-size:12px;">—— 信用卡管家 · 数据来自本机</p>
    </div>
  `;

  return { title, text, html };
}

async function runTest() {
  const transport = createTransport();
  const barkKey = normalizeBarkKey(settings?.barkKey);
  if (!transport && !barkKey) {
    throw new Error("尚未配置邮件或 Bark，请先在设置页填写并保存");
  }

  const now = localDateTime();
  let sent = 0;
  let failures = 0;

  if (transport) {
    try {
      const to = await sendEmail(
        transport,
        "信用卡管家测试提醒",
        `这是一封测试邮件。\n\n发送时间：${now}\n如果你收到这封邮件，说明 SMTP 配置正常。\n\n—— 信用卡管家`,
        `<div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;padding:24px;color:#18181b;">
           <h2 style="margin:0 0 12px;font-size:18px;">信用卡管家测试提醒</h2>
           <p style="margin:0 0 12px;color:#52525b;">如果你收到这封邮件，说明 SMTP 配置正常。</p>
           <p style="margin:0;color:#a1a1aa;font-size:12px;">发送时间：${now}</p>
         </div>`,
      );
      sent += 1;
      console.log(`测试邮件已发送到 ${to}`);
    } catch (error) {
      failures += 1;
      console.error(`测试邮件发送失败：${error.message}`);
    }
  }

  if (barkKey) {
    try {
      await sendBark(barkKey, "信用卡管家测试", `推送配置正常 · ${now}`);
      sent += 1;
      console.log("测试 Bark 推送已发送");
    } catch (error) {
      failures += 1;
      console.error(`测试 Bark 推送失败：${error.message}`);
    }
  }

  console.log(`测试完成：成功 ${sent}，失败 ${failures}`);
  if (failures > 0 || sent === 0) process.exitCode = 1;
}

async function runReminders() {
  if (!settings?.enabled) {
    log("还款提醒未启用，跳过");
    return;
  }

  const days = parseReminderDays(settings.reminderDays);
  const transport = createTransport();
  const barkKey = normalizeBarkKey(settings.barkKey);

  if (!transport && !barkKey) {
    throw new Error("已启用还款提醒，但没有配置邮件或 Bark");
  }
  if (days.length === 0) {
    throw new Error("提醒天数配置为空");
  }

  const cards = db
    .prepare(
      `SELECT c.id, c.bank, c.name, c.last4, c.due_day AS dueDay,
              COALESCE(SUM(
                CASE
                  WHEN t.type = 'expense' THEN t.amount
                  WHEN t.type = 'repayment' THEN -t.amount
                  ELSE 0
                END
              ), 0) AS used
       FROM cards c
       LEFT JOIN transactions t ON t.card_id = c.id
       WHERE c.is_active = 1 AND c.due_day IS NOT NULL
       GROUP BY c.id
       ORDER BY c.id`,
    )
    .all();

  let sent = 0;
  let failures = 0;

  for (const card of cards) {
    const due = nextDue(card.dueDay);
    if (!due || !days.includes(due.daysLeft)) continue;

    if (!Number.isFinite(card.used) || card.used <= 0) {
      log(
        `跳过：${card.bank} ${card.name} 距还款日 ${due.daysLeft} 天，但已用额度为 0`,
      );
      continue;
    }

    const message = buildMessage(card, due);

    if (transport && !hasReminderLog(card.id, due.iso, due.daysLeft, "email")) {
      try {
        await sendEmail(transport, message.title, message.text, message.html);
        insertReminderLog(card.id, due.iso, due.daysLeft, "email");
        sent += 1;
        log(
          `已发送邮件：${card.bank} ${card.name}（${due.daysLeft} 天后到期）`,
        );
      } catch (error) {
        failures += 1;
        logError(
          `邮件发送失败：${card.bank} ${card.name}：${error.message}`,
        );
      }
    }

    if (barkKey && !hasReminderLog(card.id, due.iso, due.daysLeft, "bark")) {
      try {
        await sendBark(
          barkKey,
          message.title,
          `${card.bank} ${card.name} · 已用 ¥${formatMoney(
            card.used,
          )} · 还款日 ${due.date.getMonth() + 1}月${due.date.getDate()}日`,
        );
        insertReminderLog(card.id, due.iso, due.daysLeft, "bark");
        sent += 1;
        log(
          `已发送 Bark：${card.bank} ${card.name}（${due.daysLeft} 天后到期）`,
        );
      } catch (error) {
        failures += 1;
        logError(
          `Bark 推送失败：${card.bank} ${card.name}：${error.message}`,
        );
      }
    }
  }

  log(
    `提醒检查完成：检查 ${cards.length} 张在用卡片，发送 ${sent} 条，失败 ${failures} 条`,
  );
  if (failures > 0) process.exitCode = 1;
}

async function main() {
  if (TEST_MODE) {
    await runTest();
    return;
  }
  await runReminders();
}

main()
  .catch((error) => {
    console.error(`提醒任务失败：${String(error?.message ?? error)}`);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      db.close();
    } catch {
      // ignore close errors
    }
  });
