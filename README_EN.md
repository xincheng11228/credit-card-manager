![Credit Card Manager](docs/images/banner.png)

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <img src="docs/images/platform.svg" alt="Launch: macOS · Windows">
  <img src="docs/images/node.svg" alt="Node.js: 24+">
  <img src="docs/images/next.svg" alt="Next.js: 16">
  <img src="docs/images/ts.svg" alt="Language: TypeScript">
  <img src="docs/images/db.svg" alt="SQLite: Local">
</p>

# Credit Card Manager

Manage multiple credit cards on your computer without creating an account. Open the dashboard in your browser to see how much of each card’s limit you’ve used and which offers are available.

Import a personal statement from WeChat Pay or Alipay as a CSV file. The app matches transactions to cards by their last four digits. Review the matches, correct any mistakes, then confirm the import to track spending and progress toward your annual fee waiver.

With your own DeepSeek API key, **AI Offer Radar** can find recent offers from your card issuers. Check the original sources, save offers that interest you, and search your saved offers by keyword.

Choose how many days before each due date you want a **payment reminder**. Once you’ve set up the scheduled task, you can send reminders through your own email account, receive Bark notifications on your iPhone, or use both.

Use an AI agent to find card artwork or create your own designs for a personalized card gallery.

## Quick links

[Getting started](#getting-started) · [Features](#features) · [Dashboard](#dashboard) · [Privacy](#privacy) · [FAQ](#faq) · [License](#license) · [Technical guide (中文)](docs/technical-guide.md) · [Report an issue](https://github.com/xincheng11228/credit-card-manager/issues)

## Getting started

Use a Mac or Windows PC with an internet connection for the first launch. Basic tracking requires neither an account nor a DeepSeek key.

![Install Node.js, extract the ZIP, run the launcher, and open the dashboard](docs/images/start-en.svg)

### 1. Install Node.js

Get the **LTS** installer for **Node.js 24 or later** from [nodejs.org](https://nodejs.org/). Choose the macOS .pkg or Windows .msi and follow the installer prompts. Skip this step if you already have a compatible version.

### 2. Download and extract the project

On the [project page](https://github.com/xincheng11228/credit-card-manager), click the green **Code** button above the file list, then **Download ZIP**.

| Computer | Extract the archive | File to double-click |
| --- | --- | --- |
| Mac | Double-click the ZIP unless your browser already extracted it. | `start-mac.command` |
| Windows | Right-click the ZIP and select **Extract All**. | `start-windows.bat` |

Move the entire extracted folder somewhere permanent, such as Documents. Both launchers should be next to the `scripts` folder. Keep them together and never run the launcher from inside the ZIP.

### 3. Launch the app

Double-click the file for your system. The first launch downloads dependencies. Stay online and wait a few minutes without typing commands or launching again.

When the launcher says “信用卡管家已启动”, your browser should open automatically. Otherwise open [http://localhost:3000](http://localhost:3000) on the same computer. Look for “我的信用卡” (My cards) and “添加卡片” (Add card). An empty dashboard is normal.

### 4. Add your first card

Select “添加卡片” and try fictional details first. Enter only the last four digits. Never enter a full card number, CVV, or password. Add a due date to see a countdown. Save and check that the card appears on the dashboard.

**Next time**, double-click the same launcher in the original folder. Closing the browser tab may leave the app running. To stop it completely, save your other work and restart the computer. Avoid ending unrelated Node processes.

> Records live in the project folder. Back up before updating. A newly extracted copy will not automatically inherit your data.

<details>
<summary>Troubleshoot startup problems</summary>

| Symptom | What to try |
| --- | --- |
| Node.js missing or too old | Install version 24 or later, close the old launcher window and try again. |
| Missing launcher | Extract the entire project and open the folder containing `scripts`. |
| Security warning | Verify the source and filename. If unsure, stop and leave security protections enabled. |
| Dependency installation failed | Check your connection and launch again. |
| Startup timed out | If startup fails after about 90 seconds, check the last lines of `data/server.log`. |
| Another app opens | Do not enter card details. Another app may be using port 3000. Close it only if you can identify it, then retry. |

When [reporting an issue](https://github.com/xincheng11228/credit-card-manager/issues), include your OS, the step and the redacted error. Never post full logs, databases, statements or keys.

</details>

## Features

The six panels show the card gallery, AI Offer Radar, statement matching, payment reminders, spending goals, and the card artwork editor. Screenshots use fictional data and show the Chinese interface.

![Six features of Credit Card Manager](docs/images/features.png)

## Dashboard

![Dashboard with balances, cards, offers, upcoming payments, and recent transactions](docs/images/preview.png)

## Privacy

**You do not need the cardholder’s legal name, full bank account name, full card number, or any card password.** Give each card a nickname such as “Travel”. The last four digits are optional and help match imported transactions.

> Keep full card numbers, CVVs, PINs, online banking credentials and verification codes out of names, notes and artwork. Avoid using photos of either side of a real card.

### Are statements uploaded?

The program on your computer parses WeChat Pay and Alipay statements in memory. The importer does not send the original file to the developer, a bank or an AI provider, or save another copy. Protect the CSV you downloaded separately.

After confirmation, the local database stores the selected amounts, dates, card associations, sources, duplicate identifiers and notes. Notes may include merchant and item names. Manual entries, imports and on-screen countdowns require neither an AI key nor email credentials.

### What leaves my computer?

| Feature | Recipient and data |
| --- | --- |
| AI Offer Radar | Manual and scheduled searches send active cards’ issuers and names to DeepSeek. To organize and deduplicate results, it also receives search summaries, links, and the issuers and titles of up to 50 pending or accepted offers. |
| AI artwork search | DeepSeek receives the issuer and card name. Image hosts can see requests and network addresses when the app loads candidates or remote artwork. |
| Email reminders | Mail providers process sender and recipient addresses and message content. Reminders include issuer, card name, due date, countdown, credit used and the last four digits if supplied. |
| Bark notifications | The Bark server receives the device key, issuer, card name, credit used, due date and countdown. The current notification template does not append the last-four field. |

**Can AI see individual purchases?** The current searches do not pass statements, individual transactions, credit amounts, the last-four field or email app passwords as AI inputs. Anything typed into a card name travels with it. Use “Travel” without your name or card digits. Third-party retention policies apply.

### Using an email app password

1. Skip email setup if you only use Bark or on-screen countdowns. For email, enable SMTP with your provider and generate an app password or authorization code. Never enter your mailbox login password.
2. In Settings, verify the SMTP host, port and secure connection options against your provider’s instructions. Enter the sending address and app password. Check the recipient, save and send a test. Scheduled delivery also requires enabling reminders and configuring a scheduled task.
3. The app uses the credential to authenticate with the configured outgoing mail server. It is not in the message body or sent to DeepSeek or Bark. Use only a server verified by your provider.
4. To stop, clear the saved app password, save settings and revoke the credential with your provider. Disabling reminders alone does not revoke it. If exposed, revoke it immediately.

### Protecting local records

- Email app passwords and DeepSeek and Bark keys entered in Settings are stored in the local database without separate field encryption. Anyone who can read it or its backups may see them.
- Protect `data/`, `public/uploads/cards/`, `.env.local` and backups. Backups may include the database, artwork and secrets. Cloud-synced folders may copy them elsewhere. Deleting the project does not delete independent backups.
- Enable device locking and disk encryption. Hide lock-screen previews. Share only redacted error messages, never statements, full logs, settings screenshots or backups.

<details>
<summary>Review the implementation</summary>

[Imports](https://github.com/xincheng11228/credit-card-manager/blob/main/src/lib/bill-actions.ts) · [Offers](https://github.com/xincheng11228/credit-card-manager/blob/main/scripts/research-offers.mjs) · [Artwork](https://github.com/xincheng11228/credit-card-manager/blob/main/src/lib/card-art.ts) · [Reminders](https://github.com/xincheng11228/credit-card-manager/blob/main/scripts/send-reminders.mjs) · [Settings](https://github.com/xincheng11228/credit-card-manager/blob/main/src/lib/actions.ts) · [Backups](https://github.com/xincheng11228/credit-card-manager/blob/main/scripts/backup-data.mjs)

</details>

## FAQ

[Personal use](#personal-use) · [AI costs](#ai-costs) · [Power and reminders](#power-and-reminders) · [Backup](#backup) · [Move computers](#move-computers) · [Update](#update) · [Email](#email)

### Personal use

**Personal use is currently free.** No account, subscription or AI key is required to manage cards, import statements, log spending, track annual fee waivers or view due dates. Internal business use is also free.

### AI costs

AI is optional. DeepSeek may charge your API account for offer and artwork searches. Scheduled searches can also generate usage. Check [pricing](https://api-docs.deepseek.com/quick_start/pricing/) and your [account](https://platform.deepseek.com/).

To avoid calls, leave the key unset. If previously configured, disable scheduled searches, clear the saved key and check for a fallback key in `.env.local`. Manual artwork uploads and payment reminders do not require AI.

### Power and reminders

**A powered-off computer cannot send new emails or Bark notifications.** Closing the browser is fine if the computer is on, online and scheduled tasks are configured. Sleep may delay checks. Missed reminders are not guaranteed to be sent later. Keep bank alerts enabled. A test email verifies delivery, not scheduling.

### Backup

Pause edits and note the card count and latest transaction before moving or updating.

1. Use the folder containing your **usual launcher**. On Mac, type `cd` followed by a space in Terminal, drag in the folder and press Return. On Windows, type `cmd` in the folder address bar and press Enter.
2. Run `npm run backup`. Open the printed destination, normally a timestamped folder under `Documents/信用卡管理APP备份/` in your home directory.
3. Verify `credit-cards.db`, `manifest.json` and the reported card, transaction and image counts. **Stop if the database was missing, backup was skipped or the counts look wrong.** Check the original folder.
4. Store a separate protected copy. Only the latest 30 backups are retained by default. Backups may contain credentials and API keys.

| Backup item | Destination relative to the new launcher folder |
| --- | --- |
| `credit-cards.db` | `data/credit-cards.db` |
| Images inside `uploads/cards/`, if present | `public/uploads/cards/` |
| `.env.local`, if present and needed | Beside the launcher, including the leading dot |
| `manifest.json` | Keep with the backup for verification |

Create missing folders. Use a fresh destination. **Never overwrite an existing database.** Two sets of records will not merge automatically.

### Move computers

1. Make a [backup](#backup) on the old computer and transfer the whole snapshot securely, for example on an encrypted drive. Pause old scheduled tasks to prevent duplicate alerts.
2. Follow [Getting started](#getting-started) through installation of Node.js and extraction on the new computer. Before launching, restore the files using the table above. Leave the old `node_modules` behind.
3. Run the new launcher. Verify cards, latest transactions, artwork and spending progress. Recreate the scheduled tasks and send a test reminder.
4. Keep the original and backup until verified. Continue entering transactions on the new machine only. Records do not sync automatically.

### Update

1. Read any version-specific migration instructions and [back up](#backup). Extract the new ZIP into a separate empty folder. Keep the old folder untouched.
2. Pause old scheduled tasks and stop the old service. If unsure, save your work and restart the computer without reopening the old app. Otherwise the new launcher may open the running old instance.
3. Restore a copy using the table above before launching the new version. Verify records and update shortcuts and scheduled task paths.
4. If records are missing, pause edits and imports. Check the database location. If necessary, stop the new service and reopen the untouched old version. Never copy a newer database over the old one. Keep the backup until verified.

### Email

#### Which email accounts can send reminders?

**You can send from QQ Mail and receive in Outlook.** Generate a credential only for the sender. No recipient password is needed. Leave the recipient blank to send to yourself.

| Sender | Settings |
| --- | --- |
| Personal QQ Mail | The project defaults to `smtp.qq.com`, port `465`, SSL on. |
| Gmail | Use `smtp.gmail.com`, port `465`, SSL on. Enable two-step verification and create an [app password](https://support.google.com/mail/answer/185833). Some accounts do not offer this option. |
| Other providers | Check that your provider accepts SMTP username and app-password authentication. Use its documented server and port. |
| Outlook.com / Hotmail | [Microsoft requires modern authentication](https://support.microsoft.com/en-us/outlook/pop-imap-and-smtp-settings-for-outlook-com). This sender does not implement OAuth. Use these addresses as recipients. |

#### How do I set up an email app password?

Never enter a mailbox login password, SMS code or card PIN.

1. In QQ webmail, open Settings → Account. Find POP3/SMTP or IMAP/SMTP, enable SMTP, verify your identity and generate an authorization code. If menus differ, search settings for SMTP.
2. In the app, open 设置 → 邮件发送. Verify the server, port and SSL settings above. Enter the full sender address and paste the generated code into SMTP 授权码. Keep it private.
3. Enter your preferred recipient, save and select 发送测试提醒. A message titled 信用卡管家测试提醒 confirms the email channel works.
4. Enable 启用还款提醒, set the lead time and save. Add a due date and separately configure a scheduled task on your computer. A test email does not verify scheduling.

The credential is saved in the local database. To stop, select 清除已保存的授权码, save and revoke the code with the provider. See [Privacy](#privacy).

#### What does a real reminder look like?

The test message only confirms setup. A real reminder includes the bank, card name, countdown, due date, credit used and last four digits if supplied. **Credit used comes from local records. Check your bank statement for the amount due.**

![Redacted illustration based on a received reminder](docs/images/reminder.png)

*Recipient, card details, date and amount are hidden. Layout varies by mail client.*

<details>
<summary>No test email?</summary>

Check spam and the recipient. Verify that the sender matches the app password and check SSL and port settings. Save any replacement code in the app.

</details>

<details>
<summary>Why did the test work but no reminder arrived?</summary>

The computer must be on. Sleep can delay checks. Confirm the schedule, reminder switch, lead time and due date. Zero balances are skipped. The same cycle, lead time and channel are not notified twice.

</details>

## License

**Original author: Jiayi Zhang**

Personal and internal business use is free. You may modify and redistribute the software free of charge. Keep the original attribution, project source and license notices. Describe your changes and add your own credit alongside the original author’s if desired.

You may charge for independent installation, configuration, consulting and maintenance if users can obtain and use the software without buying those services. Selling the software or charging for access requires separate written permission from the original author.

[English](LICENSE_EN.md) · [中文](LICENSE.md)
