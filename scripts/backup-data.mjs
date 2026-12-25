#!/usr/bin/env node
/**
 * 备份用户数据到项目目录之外（默认 ~/Documents/信用卡管理APP备份）。
 * 包含：数据库一致性快照、卡片图片、.env.local、manifest.json。
 * 不包含：node_modules、源码、日志、候选图片。
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const quiet = process.argv.includes("--quiet");

const dbPath = path.join(root, "data", "credit-cards.db");
const uploadsDir = path.join(root, "public", "uploads", "cards");
const envPath = path.join(root, ".env.local");
const backupRoot =
  process.env.BACKUP_DIR ||
  path.join(os.homedir(), "Documents", "信用卡管理APP备份");
const KEEP_BACKUPS = 30;

function log(...args) {
  if (!quiet) console.log(...args);
}

function timestamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

async function chmodSafe(target, mode) {
  try {
    await fsp.chmod(target, mode);
  } catch {
    // Windows 等平台可能不支持部分权限位，忽略即可
  }
}

async function main() {
  if (!fs.existsSync(dbPath)) {
    log("没有找到数据库，跳过备份");
    return;
  }

  const targetDir = path.join(backupRoot, `backup-${timestamp()}`);
  await fsp.mkdir(targetDir, { recursive: true, mode: 0o700 });
  await chmodSafe(targetDir, 0o700);

  // 一致性快照（包含 WAL 中已提交的数据）
  const snapshotPath = path.join(targetDir, "credit-cards.db");
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA busy_timeout = 5000;");
    db.exec(`VACUUM INTO ${sqlString(snapshotPath)}`);
  } finally {
    db.close();
  }
  await chmodSafe(snapshotPath, 0o600);

  const snapshot = new DatabaseSync(snapshotPath);
  const counts = {};
  for (const table of ["cards", "transactions", "benefits", "offers", "reminder_log"]) {
    try {
      counts[table] = snapshot.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    } catch {
      counts[table] = null;
    }
  }
  snapshot.close();

  const uploadFiles = [];
  if (fs.existsSync(uploadsDir)) {
    const destUploads = path.join(targetDir, "uploads", "cards");
    await fsp.mkdir(destUploads, { recursive: true, mode: 0o700 });
    for (const file of await fsp.readdir(uploadsDir)) {
      const source = path.join(uploadsDir, file);
      const stat = await fsp.stat(source);
      if (!stat.isFile()) continue;
      await fsp.copyFile(source, path.join(destUploads, file));
      await chmodSafe(path.join(destUploads, file), 0o600);
      uploadFiles.push(file);
    }
  }

  let envCopied = false;
  if (fs.existsSync(envPath)) {
    await fsp.copyFile(envPath, path.join(targetDir, ".env.local"));
    await chmodSafe(path.join(targetDir, ".env.local"), 0o600);
    envCopied = true;
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    database: "credit-cards.db",
    counts,
    uploadFiles,
    envFile: envCopied,
    note:
      "本备份包含个人信用卡数据与配置，请勿上传到任何代码仓库或公开网盘。恢复时把 credit-cards.db 放回项目的 data/ 目录，uploads/cards 放回 public/uploads/cards，.env.local 放回项目根目录。",
  };
  await fsp.writeFile(
    path.join(targetDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    { mode: 0o600 },
  );

  try {
    const entries = (await fsp.readdir(backupRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && entry.name.startsWith("backup-"))
      .map((entry) => entry.name)
      .sort()
      .reverse();
    for (const old of entries.slice(KEEP_BACKUPS)) {
      await fsp.rm(path.join(backupRoot, old), { recursive: true, force: true });
    }
  } catch {
    // 清理旧备份失败不影响本次备份
  }

  log(`已备份到 ${targetDir}`);
  log(
    `  卡片 ${counts.cards ?? "?"} 张，交易 ${counts.transactions ?? "?"} 条，图片 ${uploadFiles.length} 张，配置${envCopied ? "已" : "未"}包含`,
  );
}

main().catch((error) => {
  console.error(`备份失败：${String(error?.message ?? error)}`);
  process.exitCode = 1;
});
