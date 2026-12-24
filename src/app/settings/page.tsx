import type { Metadata } from "next";
import { SubmitButton } from "@/components/submit-button";
import { saveSettings, sendTestNotification } from "@/lib/actions";
import { getAppSettings, listReminderLog } from "@/lib/data";
import { formatCN } from "@/lib/finance";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "设置",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    test?: string;
    message?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const settings = getAppSettings();
  const reminderLog = listReminderLog(10);
  const envKeyConfigured = Boolean(process.env.DEEPSEEK_API_KEY?.trim());

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">设置</h1>
        <p className="mt-1 text-sm text-zinc-500">
          配置还款提醒的发送方式。所有配置只保存在本机。
        </p>
      </div>

      {params.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {params.error}
        </div>
      )}

      {params.saved === "1" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          设置已保存。
        </div>
      )}

      {params.test === "ok" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <p className="font-medium">测试发送成功</p>
          {params.message && (
            <p className="mt-1 whitespace-pre-wrap text-xs text-emerald-600">
              {params.message}
            </p>
          )}
        </div>
      )}

      {params.test === "error" && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <p className="font-medium">测试发送失败</p>
          {params.message && (
            <p className="mt-1 whitespace-pre-wrap text-xs text-rose-600">
              {params.message}
            </p>
          )}
        </div>
      )}

      <form action={saveSettings} className="space-y-6">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">提醒规则</h2>
          </div>
          <div className="panel-body space-y-5">
            <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3">
              <input
                type="checkbox"
                name="enabled"
                value="1"
                defaultChecked={settings.enabled === 1}
                className="mt-0.5 h-4 w-4 accent-emerald-600"
              />
              <span>
                <span className="block text-sm font-medium text-zinc-900">
                  启用还款提醒
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500">
                  每天 09:00 检查一次；电脑休眠时会在唤醒后补跑。
                </span>
              </span>
            </label>

            <div>
              <label htmlFor="reminderDays" className="field-label">
                提前提醒天数
              </label>
              <input
                id="reminderDays"
                name="reminderDays"
                defaultValue={settings.reminderDays}
                placeholder="3,1"
                className="field-input"
              />
              <p className="field-hint">
                用逗号分隔，例如 3,1 表示提前 3 天和 1 天各提醒一次。已用额度为 0
                的卡片会跳过。
              </p>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">优惠雷达 API</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                用于「优惠雷达」搜索优惠，以及「生成卡面」搜索卡面
              </p>
            </div>
          </div>
          <div className="panel-body space-y-4">
            <div>
              <label htmlFor="deepseekApiKey" className="field-label">
                DeepSeek API Key
              </label>
              <input
                id="deepseekApiKey"
                name="deepseekApiKey"
                type="password"
                defaultValue=""
                placeholder={
                  settings.deepseekApiKey
                    ? "已保存，留空保持不变"
                    : "粘贴你自己的 DeepSeek API Key（sk-...）"
                }
                autoComplete="new-password"
                className="field-input"
              />
              <p className="field-hint">
                在{" "}
                <a
                  href="https://platform.deepseek.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-600 hover:underline"
                >
                  platform.deepseek.com
                </a>{" "}
                申请自己的 API Key。Key 只保存在本机数据库中；朋友试用时填写自己的 Key
                即可。
              </p>
              <p className="field-hint">
                {settings.deepseekApiKey
                  ? "当前已保存自定义 Key，优惠雷达和生成卡面会优先使用它。"
                  : envKeyConfigured
                    ? "当前使用项目 .env.local 中的 Key；填写并保存后会优先使用这里保存的 Key。"
                    : "当前未配置 Key，请填写并保存，否则优惠雷达和生成卡面无法运行。"}
              </p>
            </div>

            {settings.deepseekApiKey && (
              <label className="flex items-center gap-2 text-xs text-zinc-500">
                <input
                  type="checkbox"
                  name="clearDeepseekApiKey"
                  value="1"
                  className="h-4 w-4 accent-rose-500"
                />
                清除已保存的 API Key
              </label>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">邮件发送</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                当前按 QQ 邮箱配置，其他邮箱可改服务器和端口
              </p>
            </div>
          </div>
          <div className="panel-body grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="smtpHost" className="field-label">
                SMTP 服务器
              </label>
              <input
                id="smtpHost"
                name="smtpHost"
                required
                defaultValue={settings.smtpHost}
                placeholder="smtp.qq.com"
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="smtpPort" className="field-label">
                端口
              </label>
              <input
                id="smtpPort"
                name="smtpPort"
                type="number"
                min="1"
                max="65535"
                required
                defaultValue={settings.smtpPort}
                className="field-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input
                  type="checkbox"
                  name="smtpSecure"
                  value="1"
                  defaultChecked={settings.smtpSecure === 1}
                  className="h-4 w-4 accent-emerald-600"
                />
                使用 SSL（QQ 邮箱 465 端口请勾选；587 端口不勾选）
              </label>
            </div>

            <div>
              <label htmlFor="smtpUser" className="field-label">
                发件邮箱
              </label>
              <input
                id="smtpUser"
                name="smtpUser"
                type="email"
                defaultValue={settings.smtpUser ?? ""}
                placeholder="123456@qq.com"
                autoComplete="off"
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="smtpPass" className="field-label">
                SMTP 授权码
              </label>
              <input
                id="smtpPass"
                name="smtpPass"
                type="password"
                defaultValue=""
                placeholder={
                  settings.smtpPass
                    ? "已保存，留空保持不变"
                    : "QQ 邮箱授权码（不是登录密码）"
                }
                autoComplete="new-password"
                className="field-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="mailTo" className="field-label">
                收件邮箱（可选）
              </label>
              <input
                id="mailTo"
                name="mailTo"
                type="email"
                defaultValue={settings.mailTo ?? ""}
                placeholder="留空则发送到发件邮箱；也可以填你的 Outlook 地址"
                autoComplete="off"
                className="field-input"
              />
            </div>

            {settings.smtpPass && (
              <label className="flex items-center gap-2 text-xs text-zinc-500 sm:col-span-2">
                <input
                  type="checkbox"
                  name="clearSmtpPass"
                  value="1"
                  className="h-4 w-4 accent-rose-500"
                />
                清除已保存的授权码
              </label>
            )}

            <p className="text-xs leading-5 text-zinc-500 sm:col-span-2">
              QQ 邮箱授权码获取：QQ 邮箱网页版 → 设置 → 账号 → 开启
              POP3/SMTP 服务 → 按提示生成授权码。
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Bark 推送</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                可选；不填则只发送邮件
              </p>
            </div>
          </div>
          <div className="panel-body space-y-4">
            <div>
              <label htmlFor="barkKey" className="field-label">
                Bark Key
              </label>
              <input
                id="barkKey"
                name="barkKey"
                type="password"
                defaultValue=""
                placeholder={
                  settings.barkKey
                    ? "已保存，留空保持不变"
                    : "粘贴 Bark App 里的设备 Key 或完整 URL"
                }
                autoComplete="new-password"
                className="field-input"
              />
              <p className="field-hint">
                iPhone 安装 Bark App，打开后复制设备 Key。留空表示不启用手机推送。
              </p>
            </div>

            {settings.barkKey && (
              <label className="flex items-center gap-2 text-xs text-zinc-500">
                <input
                  type="checkbox"
                  name="clearBarkKey"
                  value="1"
                  className="h-4 w-4 accent-rose-500"
                />
                清除已保存的 Bark Key
              </label>
            )}
          </div>
        </section>

        <div className="flex justify-end">
          <SubmitButton className="btn-primary" pendingText="保存中…">
            保存设置
          </SubmitButton>
        </div>
      </form>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">测试发送</h2>
          <span className="text-xs text-zinc-500">
            使用已保存的配置
          </span>
        </div>
        <div className="panel-body flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-zinc-600">
            保存后发送一封测试邮件 / 一条 Bark 推送，确认配置可用。
          </p>
          <form action={sendTestNotification}>
            <SubmitButton className="btn-secondary" pendingText="发送中…">
              发送测试提醒
            </SubmitButton>
          </form>
        </div>
      </section>

      {reminderLog.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">最近提醒记录</h2>
          </div>
          <ul className="divide-y divide-zinc-100">
            {reminderLog.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm sm:px-6"
              >
                <span className="text-zinc-700">
                  {entry.bank} · {entry.cardName}
                </span>
                <span className="text-xs text-zinc-500">
                  还款日 {formatCN(entry.dueDate)} · 提前 {entry.daysBefore} 天 ·{" "}
                  {entry.channel === "email" ? "邮件" : "Bark"} · {entry.sentAt}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">运行说明</h2>
        </div>
        <div className="panel-body space-y-3 text-sm leading-6 text-zinc-600">
          <p>
            提醒任务由 macOS LaunchAgent 每天 09:00 执行一次；电脑休眠时会在唤醒后补跑。
          </p>
          <p>
            同一个还款周期、同一个提前天数只提醒一次；修改提醒天数不会重复发送已提醒过的组合。
          </p>
          <p>
            授权码保存在本机数据库中，仅用于登录邮箱 SMTP。建议使用邮箱授权码，不要使用邮箱登录密码。
          </p>
        </div>
      </section>
    </div>
  );
}
