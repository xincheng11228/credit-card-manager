#!/usr/bin/env node
/**
 * 定时搜索银行信用卡优惠与权益，提取结构化结果并写入本地数据库。
 *
 * 运行方式：npm run research:offers
 * 依赖：Node.js 24+（内置 fetch / node:sqlite）
 * Key：优先使用应用「设置」页保存的 API Key，其次使用项目根目录 .env.local 中的 DEEPSEEK_API_KEY
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dataDir = path.join(root, "data");
const dbPath = path.join(dataDir, "credit-cards.db");
const envPath = path.join(root, ".env.local");

const BASE_URL = "https://api.deepseek.com";
const SCHEDULED = process.argv.includes("--scheduled");
const RUN_INTERVAL_DAYS = 5;
const CATEGORIES = [
  "出行",
  "酒店",
  "餐饮",
  "购物",
  "娱乐",
  "保险",
  "积分",
  "生活",
  "其他",
];
const MAX_BANKS = 8;
const MAX_RESULTS_FOR_MODEL = 36;
const TRACKING_PARAMS = [
  "scm",
  "spm",
  "spm_id_from",
  "from",
  "from_source",
  "share_token",
  "extra",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];

function loadEnv() {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !process.env[key]) process.env[key] = value;
  }
}

loadEnv();

const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-flash";

fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bank TEXT NOT NULL,
  card_name TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  summary TEXT,
  valid_from TEXT,
  valid_until TEXT,
  source_url TEXT,
  source_title TEXT,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'pending',
  fingerprint TEXT NOT NULL UNIQUE,
  discovered_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_offers_status
  ON offers (status, discovered_at DESC);

CREATE TABLE IF NOT EXISTS research_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'idle',
  last_run_at TEXT,
  last_finished_at TEXT,
  last_error TEXT,
  last_summary TEXT
);

INSERT OR IGNORE INTO research_state (id, status) VALUES (1, 'idle');
`);

function readSavedApiKey() {
  try {
    const columns = db.prepare("PRAGMA table_info(app_settings)").all();
    if (!columns.some((column) => column.name === "deepseek_api_key")) {
      return null;
    }
    const row = db
      .prepare(
        "SELECT deepseek_api_key AS apiKey FROM app_settings WHERE id = 1",
      )
      .get();
    return typeof row?.apiKey === "string" && row.apiKey.trim()
      ? row.apiKey.trim()
      : null;
  } catch {
    return null;
  }
}

const apiKey = readSavedApiKey() || process.env.DEEPSEEK_API_KEY;
if (!apiKey) {
  const message = "未配置 DeepSeek API Key，请在应用「设置」页填写";
  try {
    setResearchState({
      status: "error",
      last_finished_at: localDateTime(),
      last_error: message,
    });
  } catch {
    // ignore state update errors
  }
  console.error(
    "缺少 DeepSeek API Key，请在应用「设置」页填写，或在项目根目录 .env.local 配置 DEEPSEEK_API_KEY",
  );
  db.close();
  process.exit(1);
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function localDateTime(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds(),
  )}`;
}

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDate(date);
}

function setResearchState(fields) {
  const entries = Object.entries(fields);
  if (entries.length === 0) return;
  const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
  db.prepare(`UPDATE research_state SET ${assignments} WHERE id = 1`).run(
    ...entries.map(([, value]) => value),
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson(url, options, { retries = 2 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, options);
      if (response.ok) {
        return await response.json();
      }
      const body = await response.text().catch(() => "");
      const retryable = [408, 429, 500, 502, 503, 504].includes(
        response.status,
      );
      if (retryable && attempt < retries) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      const httpError = new Error(
        `HTTP ${response.status} ${response.statusText}: ${body.slice(0, 300)}`,
      );
      httpError.noRetry = true;
      throw httpError;
    } catch (error) {
      lastError = error;
      if (!error.noRetry && attempt < retries) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error("请求失败");
}

async function searchWeb(query, bankTag) {
  const data = await requestJson(
    `${BASE_URL}/v1/tools/search`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        count: 8,
        need_content: false,
      }),
      signal: AbortSignal.timeout(45_000),
    },
  );

  const results = Array.isArray(data.results) ? data.results : [];
  return results.map((result) => ({
    bank_tag: bankTag,
    title: String(result.title ?? ""),
    url: String(result.url ?? ""),
    summary: String(result.summary ?? result.snippet ?? ""),
    date: result.date ?? null,
    site_name: result.site_name ?? null,
    score: typeof result.rerank_score === "number" ? result.rerank_score : 0,
  }));
}

function canonicalizeUrl(value) {
  try {
    const url = new URL(value);
    for (const key of TRACKING_PARAMS) {
      url.searchParams.delete(key);
    }
    url.hash = "";
    return `${url.host.toLowerCase()}${url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

function normalizeTitle(value) {
  return String(value ?? "")
    .replace(/[\s\p{P}\p{S}]/gu, "")
    .toLowerCase();
}

function titleBigrams(value) {
  const set = new Set();
  for (let index = 0; index < value.length - 1; index += 1) {
    set.add(value.slice(index, index + 2));
  }
  return set;
}

function titleSimilarity(normalizedA, normalizedB) {
  if (!normalizedA || !normalizedB) return 0;
  if (normalizedA.includes(normalizedB) || normalizedB.includes(normalizedA)) {
    return 1;
  }
  const first = titleBigrams(normalizedA);
  const second = titleBigrams(normalizedB);
  if (first.size === 0 || second.size === 0) return 0;
  let intersection = 0;
  for (const gram of first) {
    if (second.has(gram)) intersection += 1;
  }
  return intersection / (first.size + second.size - intersection);
}

function matchBank(value, bankSet) {
  const bank = String(value ?? "").trim();
  if (!bank) return null;
  if (bankSet.has(bank)) return bank;
  for (const userBank of bankSet) {
    if (bank.includes(userBank) || userBank.includes(bank)) return userBank;
  }
  return null;
}

function normalizeOffer(raw, bankSet) {
  if (!raw || typeof raw !== "object") return null;

  const bank = matchBank(raw.bank, bankSet);
  const title = String(raw.title ?? "").trim();
  const sourceUrl = String(raw.source_url ?? "").trim();
  if (!bank || !title) return null;
  if (!/^https?:\/\/[^\s]+$/i.test(sourceUrl)) return null;

  const todayIso = localDate();
  const validFrom =
    typeof raw.valid_from === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw.valid_from)
      ? raw.valid_from
      : null;
  const validUntil =
    typeof raw.valid_until === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw.valid_until)
      ? raw.valid_until
      : null;
  if (validUntil && validUntil < todayIso) return null;

  const category = CATEGORIES.includes(raw.category)
    ? raw.category
    : "其他";
  const confidence =
    typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0.5;

  return {
    bank,
    cardName:
      typeof raw.card_name === "string" && raw.card_name.trim()
        ? raw.card_name.trim().slice(0, 40)
        : null,
    title: title.slice(0, 120),
    category,
    summary:
      typeof raw.summary === "string"
        ? raw.summary.trim().slice(0, 500) || null
        : null,
    validFrom,
    validUntil,
    sourceUrl: sourceUrl.slice(0, 1000),
    sourceTitle:
      typeof raw.source_title === "string" && raw.source_title.trim()
        ? raw.source_title.trim().slice(0, 200)
        : null,
    confidence,
    fingerprint: offerFingerprint(bank, sourceUrl),
  };
}

function offerFingerprint(bank, sourceUrl) {
  return crypto
    .createHash("sha256")
    .update(`${bank}|${canonicalizeUrl(sourceUrl)}`)
    .digest("hex")
    .slice(0, 32);
}

function migrateOfferFingerprints() {
  const rows = db
    .prepare(
      `SELECT id, bank, source_url AS sourceUrl
       FROM offers
       ORDER BY CASE status
                  WHEN 'accepted' THEN 0
                  WHEN 'ignored' THEN 1
                  ELSE 2
                END, id`,
    )
    .all();

  const keep = new Map();
  let removed = 0;

  db.exec("BEGIN");
  try {
    const deleteStmt = db.prepare("DELETE FROM offers WHERE id = ?");
    for (const row of rows) {
      const fingerprint = offerFingerprint(row.bank, row.sourceUrl ?? "");
      if (keep.has(fingerprint)) {
        deleteStmt.run(row.id);
        removed += 1;
      } else {
        keep.set(fingerprint, row.id);
      }
    }

    const tempStmt = db.prepare(
      "UPDATE offers SET fingerprint = ? WHERE id = ?",
    );
    for (const [, id] of keep) {
      tempStmt.run(`tmp:${id}`, id);
    }

    const updateStmt = db.prepare(
      "UPDATE offers SET fingerprint = ? WHERE id = ?",
    );
    for (const [fingerprint, id] of keep) {
      updateStmt.run(fingerprint, id);
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  if (removed > 0) {
    console.log(`去重清理 ${removed} 条历史重复优惠`);
  }
}

function buildPrompt(cards, results, existingOffers) {
  const today = localDate();
  const cardLines = cards
    .map((card) => `- ${card.bank} / ${card.name}`)
    .join("\n");
  const existingLines = existingOffers
    .map((offer) => `- [${offer.bank}] ${offer.title}`)
    .join("\n");

  const searchJson = JSON.stringify(
    results.slice(0, MAX_RESULTS_FOR_MODEL).map((result) => ({
      bank_tag: result.bank_tag,
      title: result.title,
      url: result.url,
      summary: result.summary.slice(0, 700),
      date: result.date,
      site_name: result.site_name,
    })),
    null,
    1,
  );

  const system = `你是一名严谨的信用卡优惠与权益整理助手。今天是 ${today}。

你只能依据用户提供的搜索结果整理信息，禁止编造、联想或补充搜索结果之外的内容。如果无法确认，就降低 confidence 或直接丢弃。

请只输出合法的 JSON（不要 markdown 代码块，不要额外解释），格式如下：
{"offers":[{"bank":"银行名","card_name":"卡种或 null","title":"活动标题","category":"出行|酒店|餐饮|购物|娱乐|保险|积分|生活|其他","summary":"80字以内的活动说明","valid_from":"YYYY-MM-DD 或 null","valid_until":"YYYY-MM-DD 或 null","source_url":"https://...","source_title":"来源标题","confidence":0.0}]}

规则：
- 只保留与信用卡权益或优惠活动相关，并且在 ${today} 仍有效的内容；明确已过期的丢弃。
- bank 必须来自用户持有的银行列表；无法判断银行的内容丢弃。
- source_url 必须来自搜索结果，且与内容对应。
- 无法确认有效期时 valid_until 填 null，confidence 不超过 0.6。
- 去除重复活动；最多输出 15 条。
- category 只能取给定值之一。
- 如果某个活动与「已收录的优惠」是同一个活动，即使标题措辞或来源不同，也不要重复输出。`;

  const user = `用户持有的信用卡（银行 / 卡种）：
${cardLines}

已收录的优惠（避免重复输出同一活动）：
${existingLines || "（暂无）"}

搜索结果（JSON 数组）：
${searchJson}

请输出 JSON。`;

  return { system, user };
}

async function main() {
  if (SCHEDULED) {
    const state = db
      .prepare(
        `SELECT status, last_run_at AS lastRunAt
         FROM research_state
         WHERE id = 1`,
      )
      .get();

    if (state?.status === "success" && state.lastRunAt) {
      const lastRun = new Date(String(state.lastRunAt).replace(" ", "T"));
      const elapsed = Date.now() - lastRun.getTime();
      const minInterval = RUN_INTERVAL_DAYS * 86_400_000 - 60_000;
      if (Number.isFinite(lastRun.getTime()) && elapsed < minInterval) {
        console.log(
          `距离上次成功更新不足 ${RUN_INTERVAL_DAYS} 天（上次：${state.lastRunAt}），跳过`,
        );
        db.close();
        return;
      }
    }
  }

  const startedAt = localDateTime();
  setResearchState({
    status: "running",
    last_run_at: startedAt,
    last_error: null,
    last_summary: null,
  });

  try {
    migrateOfferFingerprints();

    const expired = db
      .prepare(
        `DELETE FROM offers
         WHERE status = 'pending'
           AND valid_until IS NOT NULL
           AND valid_until < ?`,
      )
      .run(localDate());
    if (Number(expired.changes) > 0) {
      console.log(`清理 ${expired.changes} 条已过期的待确认优惠`);
    }

    const cards = db
      .prepare(
        `SELECT bank, name FROM cards WHERE is_active = 1 ORDER BY bank, id`,
      )
      .all();

    if (cards.length === 0) {
      setResearchState({
        status: "success",
        last_finished_at: localDateTime(),
        last_summary: "没有在用卡片，跳过搜索",
      });
      console.log("没有在用卡片，跳过搜索");
      return;
    }

    const bankSet = new Set(cards.map((card) => card.bank));
    const banks = [...bankSet].slice(0, MAX_BANKS);

    const cardsByBank = new Map();
    for (const card of cards) {
      const names = cardsByBank.get(card.bank) ?? [];
      if (card.name && !names.includes(card.name)) names.push(card.name);
      cardsByBank.set(card.bank, names);
    }

    const queries = [];
    for (const bank of banks) {
      queries.push({
        bank,
        query: `${bank} 信用卡 优惠活动 权益 after:${daysAgo(45)} lang:zh`,
      });
      const names = (cardsByBank.get(bank) ?? []).slice(0, 2);
      for (const name of names) {
        if (name.length > 20) continue;
        queries.push({
          bank,
          query: `${bank} ${name} 权益 优惠 after:${daysAgo(90)} lang:zh`,
        });
      }
    }

    const collected = [];
    const seenUrls = new Set();
    let searchFailures = 0;

    for (const { bank, query } of queries) {
      try {
        const results = await searchWeb(query, bank);
        for (const result of results) {
          if (!result.url || seenUrls.has(result.url)) continue;
          if (result.score > 0 && result.score < 1.0) continue;
          seenUrls.add(result.url);
          collected.push(result);
        }
      } catch (error) {
        searchFailures += 1;
        console.error(`搜索失败 [${query}]: ${error.message}`);
      }
    }

    if (collected.length === 0) {
      throw new Error(
        searchFailures === queries.length
          ? "所有搜索请求均失败，请检查 API Key、余额或网络"
          : "搜索没有返回可用结果",
      );
    }

    collected.sort((a, b) => b.score - a.score);

    const existingOffers = db
      .prepare(
        `SELECT bank, title FROM offers
         WHERE status IN ('pending', 'accepted')
         ORDER BY id DESC
         LIMIT 50`,
      )
      .all();

    const { system, user } = buildPrompt(cards, collected, existingOffers);
    const response = await requestJson(
      `${BASE_URL}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: MODEL,
          thinking: { type: "disabled" },
          response_format: { type: "json_object" },
          max_tokens: 4096,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(180_000),
      },
      { retries: 1 },
    );

    const content = response?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("模型返回了空内容，可能是 JSON 输出被截断或触发审核");
    }

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      const cleaned = content
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/i, "")
        .trim();
      parsed = JSON.parse(cleaned);
    }

    const rawOffers = Array.isArray(parsed.offers) ? parsed.offers : [];
    const insert = db.prepare(
      `INSERT OR IGNORE INTO offers
         (bank, card_name, title, category, summary, valid_from, valid_until,
          source_url, source_title, confidence, fingerprint)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const existingTitles = new Map();
    const loadTitles = db.prepare(
      `SELECT title FROM offers WHERE bank = ?`,
    );

    let inserted = 0;
    for (const raw of rawOffers) {
      const offer = normalizeOffer(raw, bankSet);
      if (!offer) continue;

      const bankTitles =
        existingTitles.get(offer.bank) ??
        loadTitles.all(offer.bank).map((row) => normalizeTitle(row.title));
      existingTitles.set(offer.bank, bankTitles);

      const normalized = normalizeTitle(offer.title);
      if (bankTitles.some((title) => titleSimilarity(title, normalized) >= 0.82)) {
        continue;
      }

      const result = insert.run(
        offer.bank,
        offer.cardName,
        offer.title,
        offer.category,
        offer.summary,
        offer.validFrom,
        offer.validUntil,
        offer.sourceUrl,
        offer.sourceTitle,
        offer.confidence,
        offer.fingerprint,
      );
      if (result.changes > 0) {
        inserted += 1;
        bankTitles.push(normalized);
      }
    }

    const summary = `扫描 ${collected.length} 条搜索结果，新增 ${inserted} 条待确认优惠`;
    setResearchState({
      status: "success",
      last_finished_at: localDateTime(),
      last_summary: summary,
      last_error: null,
    });
    console.log(summary);
    if (searchFailures > 0) {
      console.log(`（${searchFailures} 个搜索请求失败，已跳过）`);
    }
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 500);
    setResearchState({
      status: "error",
      last_finished_at: localDateTime(),
      last_error: message,
    });
    console.error(`研究失败：${message}`);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

main();
