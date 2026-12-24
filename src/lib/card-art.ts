import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getDeepseekApiKey } from "./data";
import type { CardArtCandidate } from "./types";

const DEEPSEEK_BASE = "https://api.deepseek.com";
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const BANK_DOMAINS: Record<string, string> = {
  工商银行: "icbc.com.cn",
  建设银行: "ccb.com",
  农业银行: "abchina.com",
  中国银行: "boc.cn",
  交通银行: "bankcomm.com",
  邮储银行: "psbc.com",
  招商银行: "cmbchina.com",
  中信银行: "citicbank.com",
  浦发银行: "spdb.com.cn",
  民生银行: "cmbc.com.cn",
  兴业银行: "cib.com.cn",
  光大银行: "cebbank.com",
  平安银行: "pingan.com",
  广发银行: "cgbchina.com.cn",
  华夏银行: "hxb.com.cn",
};

type SearchResult = {
  title: string;
  url: string;
  score: number;
};

type SourceImage = {
  url: string;
  pageUrl: string;
  pageTitle: string;
  official: boolean;
  score: number;
};

const CANDIDATE_DIR = path.join(
  process.cwd(),
  "public",
  "uploads",
  "candidates",
);

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return false;
    if (host === "localhost" || host.endsWith(".local")) return false;
    if (host === "::1" || host === "0.0.0.0") return false;
    if (host.startsWith("127.") || host.startsWith("10.")) return false;
    if (host.startsWith("192.168.") || host.startsWith("169.254.")) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function deepseekPost<T>(
  pathname: string,
  body: unknown,
  timeoutMs: number,
): Promise<T> {
  const apiKey = getDeepseekApiKey();
  if (!apiKey) {
    throw new Error("未配置 DeepSeek API Key，请在「设置」页填写");
  }
  const response = await fetch(`${DEEPSEEK_BASE}${pathname}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`DeepSeek 请求失败（HTTP ${response.status}）`);
  }
  return (await response.json()) as T;
}

async function searchPages(
  bank: string,
  name: string,
  last4: string,
  officialDomain: string | undefined,
): Promise<SearchResult[]> {
  const queries: string[] = [];
  if (officialDomain) {
    queries.push(`${bank} ${name} 卡面 site:${officialDomain} lang:zh`);
  }
  queries.push(`${bank} ${name} 信用卡 卡面 lang:zh`);
  if (!officialDomain) {
    queries.push(`${bank} ${name} 卡面 图片`);
  }

  const oriQuestion = `用户持有${bank}${name}信用卡${
    last4 ? `，尾号${last4}` : ""
  }，想找这张卡的真实卡面图片`;

  const results = new Map<string, SearchResult>();
  for (const query of queries) {
    try {
      const data = await deepseekPost<{
        results?: Array<{
          title?: string;
          url?: string;
          rerank_score?: number;
        }>;
      }>(
        "/v1/tools/search",
        {
          query,
          count: 8,
          need_content: false,
          ori_question: oriQuestion.slice(0, 120),
        },
        25_000,
      );
      for (const item of data.results ?? []) {
        const url = String(item.url ?? "").trim();
        if (!url || results.has(url) || !isSafeHttpUrl(url)) continue;
        results.set(url, {
          title: String(item.title ?? "").trim(),
          url,
          score: Number(item.rerank_score ?? 0),
        });
      }
    } catch {
      // Try the remaining queries.
    }
  }

  const official = (url: string) => {
    if (!officialDomain) return false;
    try {
      return new URL(url).hostname.toLowerCase().endsWith(officialDomain);
    } catch {
      return false;
    }
  };

  const all = [...results.values()];
  const officialResults = all
    .filter((item) => official(item.url))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  const otherResults = all
    .filter((item) => !official(item.url))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  return [...officialResults, ...otherResults];
}

function looksLikeNoise(url: string): boolean {
  return /(logo|icon|avatar|sprite|favicon|qrcode|qr[_-]|emoji|placeholder|loading)/i.test(
    url,
  );
}

function extractImageUrls(html: string, pageUrl: string) {
  const found = new Map<string, number>();

  const add = (raw: string, priority: number) => {
    if (!raw) return;
    let value = raw.trim().replaceAll("&amp;", "&");
    if (value.startsWith("//")) value = `https:${value}`;
    try {
      const absolute = new URL(value, pageUrl).toString();
      if (!isSafeHttpUrl(absolute)) return;
      if (/\.(svg|gif)(\?|$)/i.test(absolute)) return;
      if (looksLikeNoise(absolute)) return;
      found.set(absolute, Math.max(found.get(absolute) ?? 0, priority));
    } catch {
      // ignore invalid URLs
    }
  };

  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if (/og:image/i.test(tag)) {
      const content = tag.match(/content=["']([^"']+)["']/i);
      if (content) add(content[1], 10);
    }
  }

  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    for (const attr of ["data-original", "data-src", "data-lazy-src", "src"]) {
      const value = tag.match(new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, "i"));
      if (value) {
        add(value[1], attr === "src" ? 1 : 2);
        break;
      }
    }
  }

  return [...found.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([url, priority]) => ({ url, priority }));
}

async function fetchHtml(
  url: string,
): Promise<{ html: string; finalUrl: string } | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.5",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("text/html") && !type.includes("application/xhtml")) {
      return null;
    }
    const html = await response.text();
    return { html, finalUrl: response.url || url };
  } catch {
    return null;
  }
}

function extFromContentType(type: string): string | null {
  if (type.includes("image/jpeg") || type.includes("image/jpg")) return "jpg";
  if (type.includes("image/png")) return "png";
  if (type.includes("image/webp")) return "webp";
  return null;
}

function getImageSize(buffer: Buffer): { width: number; height: number } | null {
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }

  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (
        marker === 0xd8 ||
        marker === 0xd9 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        offset += 2;
        continue;
      }
      if (offset + 4 > buffer.length) break;
      const length = buffer.readUInt16BE(offset + 2);
      if (
        marker === 0xc0 ||
        marker === 0xc1 ||
        marker === 0xc2 ||
        marker === 0xc3 ||
        marker === 0xc5 ||
        marker === 0xc6 ||
        marker === 0xc7 ||
        marker === 0xc9 ||
        marker === 0xca ||
        marker === 0xcb ||
        marker === 0xcd ||
        marker === 0xce ||
        marker === 0xcf
      ) {
        if (offset + 8 < buffer.length) {
          return {
            height: buffer.readUInt16BE(offset + 5),
            width: buffer.readUInt16BE(offset + 7),
          };
        }
        break;
      }
      if (length < 2) break;
      offset += 2 + length;
    }
    return null;
  }

  if (
    buffer.length >= 30 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunk = buffer.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      return { width, height };
    }
    if (chunk === "VP8 ") {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return { width, height };
    }
  }

  return null;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let index = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (index < items.length) {
        const currentIndex = index;
        const current = items[currentIndex];
        index += 1;
        results[currentIndex] = await worker(current, currentIndex);
      }
    },
  );
  await Promise.all(runners);
  return results;
}

async function clearCandidates() {
  try {
    const files = await fs.readdir(CANDIDATE_DIR);
    await Promise.all(
      files.map((file) =>
        fs.unlink(path.join(CANDIDATE_DIR, file)).catch(() => {}),
      ),
    );
  } catch {
    // directory may not exist yet
  }
}

async function downloadCandidate(
  source: SourceImage,
  index: number,
): Promise<CardArtCandidate | null> {
  try {
    const response = await fetch(source.url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
        Referer: source.pageUrl,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "";
    const extension = extFromContentType(type);
    if (!extension) return null;

    const lengthHeader = Number(response.headers.get("content-length") ?? 0);
    if (lengthHeader > 8 * 1024 * 1024) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 8 * 1024 || buffer.length > 8 * 1024 * 1024) {
      return null;
    }

    const size = getImageSize(buffer);
    if (size) {
      if (size.width < 320 || size.height < 180) return null;
      const ratio = size.width / size.height;
      if (ratio < 1.05 || ratio > 2.8) return null;
    } else if (buffer.length < 25 * 1024) {
      return null;
    }

    await fs.mkdir(CANDIDATE_DIR, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    await fs.writeFile(path.join(CANDIDATE_DIR, filename), buffer);

    return {
      path: `/uploads/candidates/${filename}`,
      sourceUrl: source.pageUrl,
      sourceTitle: source.pageTitle || `候选图片 ${index + 1}`,
      width: size?.width ?? null,
      height: size?.height ?? null,
    };
  } catch {
    return null;
  }
}

export async function findCardArtCandidates(input: {
  bank: string;
  name: string;
  last4?: string;
  network?: string;
}): Promise<CardArtCandidate[]> {
  const bank = input.bank.trim();
  const name = input.name.trim();
  const last4 = (input.last4 ?? "").trim();
  if (!bank || !name) return [];

  await clearCandidates();

  const officialDomain = BANK_DOMAINS[bank];
  const pages = await searchPages(bank, name, last4, officialDomain);
  if (pages.length === 0) return [];

  const isOfficial = (url: string) => {
    if (!officialDomain) return false;
    try {
      return new URL(url).hostname.toLowerCase().endsWith(officialDomain);
    } catch {
      return false;
    }
  };
  const normalizedName = name.replace(/\s+/g, "").toLowerCase();

  const pageSnapshots = await mapLimit(pages, 4, async (page) => {
    const fetched = await fetchHtml(page.url);
    if (!fetched) return null;
    const images = extractImageUrls(fetched.html, fetched.finalUrl);
    return { ...page, url: fetched.finalUrl, images };
  });

  const sourceImages = new Map<string, SourceImage>();
  for (const page of pageSnapshots) {
    if (!page) continue;
    const official = isOfficial(page.url);
    const titleMatch = page.title
      .replace(/\s+/g, "")
      .toLowerCase()
      .includes(normalizedName);
    const baseScore =
      page.score + (official ? 5 : 0) + (titleMatch ? 3 : 0);

    for (const image of page.images.slice(0, 18)) {
      if (sourceImages.has(image.url)) continue;
      sourceImages.set(image.url, {
        url: image.url,
        pageUrl: page.url,
        pageTitle: page.title,
        official,
        score: baseScore + Math.min(image.priority, 5),
      });
    }
  }

  const ordered = [...sourceImages.values()]
    .sort((a, b) => {
      const officialDiff = Number(b.official) - Number(a.official);
      return officialDiff || b.score - a.score;
    })
    .slice(0, 45);

  const downloaded = await mapLimit(ordered, 4, (source, index) =>
    downloadCandidate(source, index),
  );

  return downloaded.filter((item): item is CardArtCandidate => item !== null).slice(0, 8);
}
