"use server";

import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { getDeepseekApiKey, getResearchState } from "./data";
import { getDb } from "./db";
import type { StartResearchResult } from "./types";

function localDateTime(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds(),
  )}`;
}

function setResearchError(message: string) {
  getDb()
    .prepare(
      `UPDATE research_state
       SET status = 'error', last_finished_at = ?, last_error = ?
       WHERE id = 1`,
    )
    .run(localDateTime(), message.slice(0, 500));
}

export async function startResearchNow(): Promise<StartResearchResult> {
  const current = getResearchState();
  if (current.status === "running") {
    return { ok: false, error: "正在搜索中，请稍候完成", state: current };
  }
  if (!getDeepseekApiKey()) {
    return {
      ok: false,
      error: "请先在「设置」页填写 DeepSeek API Key",
      state: current,
    };
  }

  const startedAt = localDateTime();
  getDb()
    .prepare(
      `UPDATE research_state
       SET status = 'running', last_run_at = ?, last_error = NULL, last_summary = NULL
       WHERE id = 1`,
    )
    .run(startedAt);

  const dataDir = path.join(process.cwd(), "data");
  const logPath = path.join(dataDir, "research.log");
  const scriptPath = path.join(process.cwd(), "scripts", "research-offers.mjs");
  let logFd: number | undefined;

  try {
    mkdirSync(dataDir, { recursive: true });
    logFd = openSync(logPath, "a");
    const child = spawn(process.execPath, [scriptPath], {
      cwd: process.cwd(),
      detached: true,
      stdio: ["ignore", logFd, logFd],
      env: process.env,
    });
    child.on("error", (error) => {
      try {
        setResearchError(`启动搜索失败：${error.message}`);
      } catch {
        // ignore state update errors
      }
    });
    child.unref();
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    try {
      setResearchError(`启动搜索失败：${message}`);
    } catch {
      // ignore state update errors
    }
    return {
      ok: false,
      error: "启动搜索失败，请查看 data/research.log",
      state: getResearchState(),
    };
  } finally {
    if (logFd !== undefined) {
      closeSync(logFd);
    }
  }

  revalidatePath("/");
  revalidatePath("/offers");
  return { ok: true, state: getResearchState() };
}
