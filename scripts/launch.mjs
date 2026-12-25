#!/usr/bin/env node
/**
 * 跨平台一键启动：检查 Node 版本与依赖，后台启动本地服务并打开浏览器。
 * macOS 可通过 start-mac.command 双击运行，Windows 可通过 start-windows.bat 双击运行。
 */

import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const APP_URL = "http://localhost:3000";
const APP_CHECK_URL = "http://127.0.0.1:3000/";
const NO_OPEN = process.argv.includes("--no-open");

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 24) {
  console.error(
    `当前 Node.js 版本是 ${process.versions.node}，需要 Node.js 24 或更高版本。`,
  );
  console.error("请到 https://nodejs.org 下载安装最新的 LTS 版本后重试。");
  process.exit(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isAppUp() {
  try {
    const response = await fetch(APP_CHECK_URL, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function openBrowser(url) {
  if (NO_OPEN) return;
  let command;
  let args;
  if (process.platform === "darwin") {
    command = "open";
    args = [url];
  } else if (process.platform === "win32") {
    command = "cmd";
    args = ["/c", "start", "", url];
  } else {
    command = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(command, args, {
      stdio: "ignore",
      detached: true,
      windowsHide: true,
    });
    child.on("error", () => {});
    child.unref();
  } catch {
    console.log(`请手动在浏览器打开：${APP_URL}`);
  }
}

function installDependencies() {
  const nodeDir = path.dirname(process.execPath);
  const npmCliCandidates = [
    path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"),
    path.resolve(
      nodeDir,
      "..",
      "lib",
      "node_modules",
      "npm",
      "bin",
      "npm-cli.js",
    ),
  ];
  const npmCli = npmCliCandidates.find((candidate) =>
    fs.existsSync(candidate),
  );

  if (npmCli) {
    return spawnSync(process.execPath, [npmCli, "install"], {
      cwd: root,
      stdio: "inherit",
    });
  }
  if (process.platform === "win32") {
    const npmCmd = path.join(nodeDir, "npm.cmd");
    const command = fs.existsSync(npmCmd) ? npmCmd : "npm";
    return spawnSync(
      process.env.ComSpec || "cmd.exe",
      ["/d", "/s", "/c", `"${command} install"`],
      { cwd: root, stdio: "inherit" },
    );
  }
  return spawnSync("npm", ["install"], { cwd: root, stdio: "inherit" });
}

function ensureDependencies() {
  const nextBin = path.join(
    root,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );
  if (fs.existsSync(nextBin)) return nextBin;

  console.log("首次运行，正在安装依赖（需要联网，可能需要几分钟）…");
  const result = installDependencies();
  if (result.status !== 0 || !fs.existsSync(nextBin)) {
    console.error("");
    console.error("依赖安装失败，请检查网络连接后重试。");
    console.error("也可以在终端进入项目目录后手动执行：npm install");
    process.exit(1);
  }
  console.log("依赖安装完成。");
  return nextBin;
}

function backupBeforeStart() {
  const dbPath = path.join(root, "data", "credit-cards.db");
  const backupScript = path.join(root, "scripts", "backup-data.mjs");
  if (!fs.existsSync(dbPath) || !fs.existsSync(backupScript)) return;
  spawnSync(process.execPath, [backupScript, "--quiet"], {
    cwd: root,
    stdio: "ignore",
  });
}

function startServer(nextBin) {
  const dataDir = path.join(root, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const logFd = fs.openSync(path.join(dataDir, "server.log"), "a");
  try {
    const child = spawn(
      process.execPath,
      [nextBin, "dev", "--hostname", "127.0.0.1"],
      {
        cwd: root,
        detached: true,
        stdio: ["ignore", logFd, logFd],
        env: process.env,
        windowsHide: true,
      },
    );
    child.on("error", () => {});
    child.unref();
  } finally {
    fs.closeSync(logFd);
  }
}

async function main() {
  if (await isAppUp()) {
    console.log("检测到信用卡管家已在运行，正在打开页面…");
    openBrowser(APP_URL);
    console.log(`如果浏览器没有自动打开，请访问 ${APP_URL}`);
    return;
  }

  const nextBin = ensureDependencies();
  console.log("正在启动本地服务…");
  backupBeforeStart();
  startServer(nextBin);

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await isAppUp()) {
      openBrowser(APP_URL);
      console.log(`信用卡管家已启动：${APP_URL}`);
      console.log("以后再次双击启动文件即可。");
      return;
    }
    await sleep(500);
  }

  console.error("服务启动超时。请查看 data/server.log 中的错误信息。");
  process.exit(1);
}

main().catch((error) => {
  console.error(`启动失败：${String(error?.message ?? error)}`);
  process.exit(1);
});
