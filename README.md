# 信用卡管家

本地运行的个人信用卡管理工具：管理信用卡、导入支付宝/微信账单、跟踪额度与还款日、统计免年费进度、搜索银行优惠、管理卡面，并通过邮件和 Bark 推送还款提醒。

单用户使用，所有数据只保存在本机（SQLite 文件 + 本地图片目录），不需要注册账号。

## 新手使用教程（第一次使用先看这里）

这个工具**不是在线网站**，需要先在自己的电脑上运行，然后在浏览器打开本机地址：

**http://localhost:3000**

支持 **macOS 和 Windows**（需要 Node.js 24 或更高版本）。

步骤：

1. **安装 Node.js 24 或更高版本**：打开 https://nodejs.org ，下载 LTS 安装包并安装（一路下一步即可）。装完后如果终端/黑窗口已经开着，重新打开一次。
2. **下载代码**：在本仓库页面点击绿色 **Code** 按钮 → **Download ZIP**，下载后解压到任意文件夹；也可以用 Git 克隆：
   ```bash
   git clone https://github.com/xincheng11228/credit-card-manager.git
   ```
3. **双击一键启动**（在解压出来的项目文件夹里）：
   - macOS：双击 `start-mac.command`
     - 如果提示「无法验证开发者」或打不开，右键 `start-mac.command` → 选择「打开」→ 再点「打开」
   - Windows：双击 `start-windows.bat`
     - 如果弹出 SmartScreen 提示，点「更多信息」→「仍要运行」
   - 首次启动会自动安装依赖（需要联网，可能等待 1-3 分钟），完成后会自动在浏览器打开 http://localhost:3000
4. **以后每次使用**：再次双击同一个启动文件即可；如果服务已经在运行，会直接打开浏览器页面。
5. **首次配置**：想让「优惠雷达」和「生成卡面」工作，进入页面顶部「设置 → 优惠雷达 API」，填自己的 DeepSeek API Key（在 https://platform.deepseek.com 申请）。不填写也可以使用卡片管理、记账、账单导入等基础功能。
6. **关闭**：重启电脑即可；或者打开「活动监视器」（macOS）/「任务管理器」（Windows）结束名为 `node` 的进程。

如果双击无法启动（或者使用 Linux / 想手动运行），可以在终端/命令行进入项目文件夹后执行：

```bash
npm install
npm run dev
```

然后打开 http://localhost:3000，按 `Ctrl + C` 停止。

> 提示：http://localhost:3000 只在本机可访问，别人打不开这个地址，朋友也需要在自己电脑上按上面步骤运行。你的数据只保存在自己电脑的 `data/` 目录里。

## 功能一览

- 信用卡增删改查、停用/启用
- 账单日 / 还款日可选：添加或编辑卡片时可勾选是否填写；不填写则不参与还款日倒计时和邮件提醒
- 记录消费与还款，自动计算已用额度
- 一键「已还款」：按当前在用金额记录还款并恢复可用额度；详情页展示累计消费、累计还款与本月汇总
- 额度使用率、还款日倒计时
- 免年费进度统计（支持消费金额、消费笔数、自然年/核卡年周期）
- 导入账单：支持支付宝、微信导出的个人对账 CSV 账单，按付款方式里的信用卡尾号自动归类到对应卡片，预览确认后导入，重复交易自动跳过
- 「优惠雷达」：自动搜索持卡银行的最新优惠与权益（每天检查，满 5 天更新一次）；支持「立即搜索」手动触发；采纳的优惠会显示在对应银行的卡片详情页
- 优惠雷达「已采纳」支持按关键词搜索（标题、说明、银行、卡种、分类）
- 首页：总览、卡片墙（有卡面图则用图片 + 浅渐变遮罩，无图时按卡片生成不同颜色的渐变）、优惠雷达、投递账单入口、还款日倒计时、最近记录
- 卡面：
  - 支持上传图片，编辑页选择新图片后会立即显示卡面预览（保存后生效）
  - 编辑页点击「生成卡面」让 Agent 搜索候选卡面，由你确认后使用
  - 「DIY 卡面」：内置 AirCard 官方离线卡面工具（`/tools/aircard-card-artwork/index.html`，裁剪并导出 1536×969 PNG，本地处理不联网）、AirCards 社区图库外链 `https://aircards.org/zh-CN/`、以及直接粘贴网络图片链接作为卡面（不下载到本地）
  - AirCards 社区图库由社区独立维护，与 AirCard 项目无官方关联；图库只以外部链接方式打开，不在应用内抓取、镜像或缓存其内容；卡面图片版权归原权利人，请仅作个人使用
  - 内嵌的 AirCard 离线工具来自 `Mak5er/AirCard`（MIT），许可文件在同目录 `LICENSE.txt`
- 还款提醒：每天 09:00 检查，按设置的提前天数发送邮件 + Bark 推送，防止重复发送
- 设置页可填写自己的 DeepSeek API Key（用于优惠雷达和生成卡面），优先于 `.env.local` 中的 Key

## 快速开始

```bash
npm install
npm run dev
```

打开 http://localhost:3000 即可使用（必须在运行程序的电脑浏览器里打开，这不是公网网站）。

> 需要 Node.js 24 或更高版本（使用 Node 内置的 `node:sqlite`，无需编译原生模块）。

首次使用建议：

1. 想要使用「优惠雷达」或「生成卡面」时，进入「设置 → 优惠雷达 API」填写自己的 DeepSeek API Key（可在 [platform.deepseek.com](https://platform.deepseek.com) 申请）。不填写也可以正常使用卡片管理、记账、账单导入、手动上传卡面等基础功能。
2. 想要收到还款提醒时，在「设置」里填写发件邮箱的 SMTP 授权码（默认按 QQ 邮箱 `smtp.qq.com:465` 配置）或 Bark Key，勾选启用提醒并发送测试提醒确认。
3. 添加卡片后即可手动记账，或到「导入账单」上传支付宝/微信导出的 CSV 账单。

## 启动与使用

- 推荐直接双击启动文件：macOS 用 `start-mac.command`，Windows 用 `start-windows.bat`
  - 启动脚本会自动检查 Node 版本、首次自动执行 `npm install`、启动前备份本地数据、后台启动服务并打开浏览器
  - 端口 3000 已在运行时会直接打开页面，不会重复启动服务
- 手动方式：在项目目录运行 `npm run dev`，打开 http://localhost:3000
- macOS 也可使用 `scripts/start-app.sh`，或用 Automator / 快捷指令把它包装成桌面双击图标
- 运行后可以把 http://localhost:3000 加入浏览器书签
- 跨平台说明：核心网页功能基于 Next.js + Node.js 内置 SQLite，macOS / Windows 都可用；自动定时任务（优惠雷达、还款提醒）的示例配置使用 macOS launchd，Windows 可手动运行 `npm run research:offers` / `npm run reminders:send`，或用 Windows 任务计划程序定时执行
- 停止服务：结束对应的 Node 进程即可

## 数据与安全

- 所有数据保存在本机 `data/credit-cards.db`（SQLite 单文件，备份复制该文件即可）
- 上传的卡片图片保存在 `public/uploads/cards/`（已加入 gitignore，备份时一并复制）
- 导入的账单文件只在本机内存中解析，不会保存原始账单文件；只保留你确认导入的消费记录
- 只记录银行、卡种、尾号后 4 位等必要信息，**请勿录入完整卡号、CVV 或密码**
- `data/`、`public/uploads/`、`.env.local` 都在 `.gitignore` 中，不会被提交到 Git 仓库

## 数据备份

用户数据与源码完全分离。

- 手动备份：`npm run backup`
  - 输出到 `~/Documents/信用卡管理APP备份/backup-YYYYMMDD-HHmmss/`
  - 包含 `credit-cards.db`（SQLite 一致性快照）、`uploads/cards/`（卡面图片）、`.env.local`、`manifest.json`
  - 自动保留最近 30 份
- 自动备份：
  - 使用双击启动文件或 `scripts/start-app.sh` 启动前会先备份一次
  - 每天 12:30 可由 LaunchAgent 备份一次（示例 `scripts/launchd-backup.plist.example`，macOS）
- 备份包含个人数据与密钥，目录权限 700 / 文件权限 600；请勿上传到公开仓库或公开网盘
- 恢复：把 `credit-cards.db` 放回项目 `data/`，`uploads/cards/` 放回 `public/uploads/cards/`，`.env.local` 放回项目根目录，然后重启服务

## 优惠雷达

- 使用 DeepSeek 搜索 API 检索持卡银行近期的信用卡优惠与权益，再由 `deepseek-flash` 提取为结构化数据
- 搜索结果先进入「优惠雷达」的待确认列表，你点击采纳后才保留；每条都带来源链接
- API Key 可在应用「设置 → 优惠雷达 API」中填写（保存在本机数据库）；也可放在项目根目录的 `.env.local`，参考 `.env.example`；设置页保存的 Key 优先于 `.env.local`
- 手动运行一次：`npm run research:offers`
- 页面上的「立即搜索」按钮可随时触发一次搜索，不受 5 天周期限制
- 自动运行：macOS LaunchAgent（示例 label：`com.creditcardmanager.research`），每天 09:05 检查一次，距上次成功更新满 5 天才真正运行（休眠唤醒后会补跑）
  - plist 示例：`scripts/launchd.plist.example`（放到 `~/Library/LaunchAgents/` 并替换其中的项目路径与 Node 路径）
  - 日志：`data/research.log`
  - 手动 `npm run research:offers` 不受 5 天限制
  - 更换项目路径或 Node 路径时，修改 plist 后重新 `launchctl bootout` + `launchctl bootstrap`

## 账单导入

- 入口：导航「导入账单」、「我的卡片」页右上角「导入账单」、首页优惠雷达下方的「投递账单」按钮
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
- 每天 09:00 可由 LaunchAgent（示例 label：`com.creditcardmanager.reminders`）执行；电脑休眠时会在唤醒后补跑
  - plist 示例：`scripts/launchd-reminders.plist.example`
  - 日志：`data/reminders.log`
- 已用额度为 0 的卡片会跳过；没有填写还款日的卡片也会跳过；同一还款周期、同一提前天数只提醒一次
- 手动运行一次：`npm run reminders:send`
- 测试配置：`npm run reminders:test`，或在设置页点击「发送测试提醒」

## 技术栈

- Next.js 16 + React 19 + TypeScript
- Tailwind CSS 4
- Node.js 内置 `node:sqlite`

## 后续计划

- 权益与优惠活动库继续完善
- PWA / 部署到常开设备，实现手机随时访问与 24 小时提醒
