# 信用卡管家

本地运行的个人信用卡管理工具：记录卡片、录入消费/还款、跟踪额度使用率和免年费进度。

## 快速开始

```bash
npm install
npm run dev
```

打开 http://localhost:3000 即可使用。

> 需要 Node.js 24 或更高版本（使用 Node 内置的 `node:sqlite`，无需编译原生模块）。

## 简便启动

- 双击桌面上的「信用卡管家」App：如果服务未运行，会在后台自动启动，然后打开浏览器；不会弹出终端窗口
- 服务启动后，可以把 http://localhost:3000 加入浏览器书签，下次直接点书签即可
- 桌面上的「信用卡管家.webloc」是快捷网址文件（需要服务已在运行）
- 重启电脑后，再双击一次 App 即可；想固定到 Dock，把 App 拖到 Dock 上
- 后台服务会一直运行到关机或手动结束 Node 进程

## 当前功能（Phase 1）

- 信用卡增删改查、停用/启用
- 记录消费与还款，自动计算已用额度
- 导入账单：支持支付宝、微信导出的个人对账 CSV 账单，按付款方式里的信用卡尾号自动归类到对应卡片，预览确认后导入，重复交易自动跳过
- 一键「已还款」：按当前在用金额记录还款并恢复可用额度；详情页展示累计消费、累计还款与本月汇总
- 额度使用率、还款日倒计时
- 免年费进度统计（支持消费金额、消费笔数、自然年/核卡年周期）
- 优惠雷达中采纳的优惠会显示在对应银行的卡片详情页「已采纳优惠」
- 首页优惠雷达旁提供「立即搜索」按钮，点击后立即在后台搜索最新优惠，无需等待 5 天周期
- 首页优惠雷达下方提供「投递账单」入口，点击进入账单导入页
- 首页在「我的信用卡」下方、优惠雷达上方以卡片形式展示已录入的信用卡（有卡面图则用图片 + 渐变遮罩，无图时按卡组织渐变）
- 卡片支持上传图片，或在编辑页点击「生成卡面」让 Agent 搜索候选卡面并由你确认；详情页和首页以渐变叠加作为背景展示
  - 编辑页「DIY 卡面」：内置 AirCard 官方离线卡面工具（`/tools/aircard-card-artwork/index.html`，裁剪并导出 1536×969 PNG，本地处理不联网）、素材库链接（外部站点 `https://cards.no2.ac/`）、以及直接粘贴网络图片链接作为卡面（不下载到本地）
  - 素材库只以外部链接方式打开，不在应用内抓取、镜像或缓存其内容；卡面图片版权归原权利人，请仅作个人使用
  - 内嵌的 AirCard 离线工具来自 `Mak5er/AirCard`（MIT），许可文件在同目录 `LICENSE.txt`
- 「优惠雷达」：自动搜索持卡银行的最新优惠与权益（每天检查，满 5 天更新一次），确认后保留
- 还款提醒：每天 09:00 检查，按设置的提前天数发送邮件 + Bark 推送，防止重复发送
- 仪表盘总览、最近记录

## 数据与安全

- 所有数据保存在本机 `data/credit-cards.db`（SQLite 单文件，备份复制该文件即可）
- 上传的卡片图片保存在 `public/uploads/cards/`（已加入 gitignore，备份时一并复制）
- 导入的账单文件只在本机内存中解析，不会保存原始账单文件；只保留你确认导入的消费记录
- 只记录银行、卡种、尾号后 4 位等必要信息，**请勿录入完整卡号、CVV 或密码**

## 数据备份

用户数据与源码完全分离：`data/`、`public/uploads/`、`.env.local` 都在 `.gitignore` 中，不会进入 git。

- 手动备份：`npm run backup`
  - 输出到 `~/Documents/信用卡管理APP备份/backup-YYYYMMDD-HHmmss/`
  - 包含 `credit-cards.db`（SQLite 一致性快照）、`uploads/cards/`（卡面图片）、`.env.local`、`manifest.json`
  - 自动保留最近 30 份
- 自动备份：
  - 双击桌面 App 启动服务前会先备份一次
  - 每天 12:30 由 LaunchAgent（示例 `scripts/launchd-backup.plist.example`）备份一次
- 备份包含个人数据与密钥，目录权限 700 / 文件权限 600；请勿上传到公开仓库或公开网盘
- 恢复：把 `credit-cards.db` 放回项目 `data/`，`uploads/cards/` 放回 `public/uploads/cards/`，`.env.local` 放回项目根目录，然后重启 App

## 技术栈

- Next.js 16 + React 19 + TypeScript
- Tailwind CSS 4
- Node.js 内置 `node:sqlite`

## 优惠雷达

- 使用 DeepSeek 搜索 API 检索持卡银行近期的信用卡优惠与权益，再由 `deepseek-flash` 提取为结构化数据
- 搜索结果先进入「优惠雷达」的待确认列表，你点击采纳后才保留；每条都带来源链接
- API Key 放在项目根目录的 `.env.local`，参考 `.env.example`；该文件已被 gitignore
- 手动运行一次：`npm run research:offers`
- 自动运行：macOS LaunchAgent（示例 label：`com.creditcardmanager.research`），每天 09:05 检查一次，距上次成功更新满 5 天才真正运行（休眠唤醒后会补跑）
  - plist 示例：`scripts/launchd.plist.example`（放到 `~/Library/LaunchAgents/` 并替换其中的项目路径）
  - 日志：`data/research.log`
  - 手动 `npm run research:offers` 不受 5 天限制
  - 更换项目路径或 Node 路径时，修改 plist 后重新 `launchctl bootout` + `launchctl bootstrap`

## 账单导入

- 入口：导航「导入账单」或「我的卡片」页右上角「导入账单」
- 支持支付宝和微信导出的「个人对账」CSV 账单（压缩包需先解压；支付宝账单通常是 GBK 编码，会自动识别）
- 只读取「支出」且付款方式包含「信用卡」的成功交易，按付款方式括号里的卡尾号匹配卡片；未匹配的行可在预览中手动选择卡片
- 导入前会显示预览和合计金额，确认后才写入消费记录；同一交易单号重复导入会自动跳过
- 原始账单文件不会保存到磁盘，也不会发送到任何外部服务
- 导出路径：
  - 支付宝：App「我的 → 账单 → 右上角… → 开具交易流水证明 → 用于个人对账」
  - 微信：App「我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → 用于个人对账」

## 还款提醒

- 在应用内「设置」页配置，无需编辑文件
- 默认按 QQ 邮箱配置：SMTP `smtp.qq.com:465`，使用 QQ 邮箱授权码（不是登录密码）
  - 注意：Outlook 个人邮箱已停用 SMTP 基础认证，无法用授权码发信，因此不推荐
- 可选 Bark 推送：iPhone 安装 Bark App，把设备 Key 填到设置页
- 每天 09:00 由 LaunchAgent（示例 label：`com.creditcardmanager.reminders`）执行；电脑休眠时会在唤醒后补跑
  - plist 示例：`scripts/launchd-reminders.plist.example`
  - 日志：`data/reminders.log`
- 已用额度为 0 的卡片会跳过；同一还款周期、同一提前天数只提醒一次
- 手动运行一次：`npm run reminders:send`
- 测试配置：`npm run reminders:test`，或在设置页点击「发送测试提醒」

## 后续计划

- 权益与优惠活动库继续完善
- PWA / 部署到常开设备，实现手机随时访问与 24 小时提醒
