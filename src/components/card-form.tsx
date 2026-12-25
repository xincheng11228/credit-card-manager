"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  BANKS,
  NETWORKS,
  WAIVER_PERIOD_OPTIONS,
  WAIVER_TYPE_OPTIONS,
} from "@/lib/constants";
import type {
  Card,
  CardArtCandidate,
  CardFormState,
  WaiverPeriod,
  WaiverType,
} from "@/lib/types";
import { cssBackgroundImage } from "@/lib/image";
import { cardFallbackBackground } from "@/lib/card-style";

type CardFormProps = {
  action: (
    prevState: CardFormState,
    formData: FormData,
  ) => Promise<CardFormState>;
  card?: Card;
  cancelHref: string;
  submitLabel: string;
};

export function CardForm({
  action,
  card,
  cancelHref,
  submitLabel,
}: CardFormProps) {
  const [state, formAction, pending] = useActionState(action, null);
  const [waiverType, setWaiverType] = useState<WaiverType>(
    card?.waiverType ?? "none",
  );
  const [waiverPeriod, setWaiverPeriod] = useState<WaiverPeriod>(
    card?.waiverPeriod ?? "calendar",
  );
  const [hasBillingDay, setHasBillingDay] = useState(
    card ? card.billingDay != null : true,
  );
  const [hasDueDay, setHasDueDay] = useState(
    card ? card.dueDay != null : true,
  );

  const formRef = useRef<HTMLFormElement>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CardArtCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(
    null,
  );
  const [diyOpen, setDiyOpen] = useState(false);
  const [externalImageUrl, setExternalImageUrl] = useState("");
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(
    null,
  );
  const uploadedPreviewRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [removeImage, setRemoveImage] = useState(false);

  useEffect(() => {
    return () => {
      if (uploadedPreviewRef.current) {
        URL.revokeObjectURL(uploadedPreviewRef.current);
      }
    };
  }, []);

  const clearUploadedPreview = () => {
    if (uploadedPreviewRef.current) {
      URL.revokeObjectURL(uploadedPreviewRef.current);
      uploadedPreviewRef.current = null;
    }
    setUploadedPreview(null);
  };

  const clearUploadedFile = () => {
    clearUploadedPreview();
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    clearUploadedPreview();
    if (!file || !file.type.startsWith("image/")) return;
    const objectUrl = URL.createObjectURL(file);
    uploadedPreviewRef.current = objectUrl;
    setUploadedPreview(objectUrl);
    setSelectedCandidate(null);
    setExternalImageUrl("");
    setRemoveImage(false);
  };

  const needsAmount = waiverType === "amount" || waiverType === "both";
  const needsCount = waiverType === "count" || waiverType === "both";
  const previewPath =
    uploadedPreview ??
    selectedCandidate ??
    (externalImageUrl.trim() || null) ??
    (removeImage ? null : card?.imagePath) ??
    null;
  const previewLabel = uploadedPreview
    ? "新上传图片预览，点击保存后生效"
    : selectedCandidate
      ? "候选卡面预览，点击保存后生效"
      : externalImageUrl.trim()
        ? "网络图片预览，点击保存后生效"
        : card?.imagePath && !removeImage
          ? "当前已保存的卡面"
          : null;

  const handleGenerate = async () => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const bank = String(data.get("bank") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const last4 = String(data.get("last4") ?? "").trim();
    const network = String(data.get("network") ?? "").trim();

    if (!bank || !name) {
      setGenError("请先填写发卡银行和卡片名称，再生成卡面");
      return;
    }

    setGenerating(true);
    setGenError(null);
    setCandidates([]);
    setSelectedCandidate(null);

    try {
      const response = await fetch("/api/card-art", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bank, name, last4, network }),
      });
      const result = (await response.json()) as
        | { ok: true; candidates: CardArtCandidate[] }
        | { ok: false; error?: string };
      if (result.ok && result.candidates.length > 0) {
        setCandidates(result.candidates);
      } else {
        setGenError(
          (!result.ok && result.error) ||
            "没有找到合适的候选卡面，可以换个卡片名称再试，或手动上传图片",
        );
      }
    } catch {
      setGenError("生成卡面失败，请检查网络后重试");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <form ref={formRef} action={formAction} className="space-y-6">
      {card && <input type="hidden" name="id" value={card.id} />}

      {state?.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {state.error}
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">基本信息</h2>
          <p className="text-xs text-zinc-500">
            只记录必要信息，请勿录入完整卡号或 CVV
          </p>
        </div>
        <div className="panel-body grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="bank" className="field-label">
              发卡银行 <span className="text-rose-500">*</span>
            </label>
            <input
              id="bank"
              name="bank"
              list="bank-options"
              required
              defaultValue={card?.bank ?? ""}
              placeholder="如：招商银行"
              className="field-input"
            />
            <datalist id="bank-options">
              {BANKS.map((bank) => (
                <option key={bank} value={bank} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="name" className="field-label">
              卡片名称 / 卡种 <span className="text-rose-500">*</span>
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={40}
              defaultValue={card?.name ?? ""}
              placeholder="如：经典白金卡"
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="network" className="field-label">
              卡组织
            </label>
            <select
              id="network"
              name="network"
              defaultValue={card?.network ?? "银联"}
              className="field-input"
            >
              {NETWORKS.map((network) => (
                <option key={network} value={network}>
                  {network}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="last4" className="field-label">
              尾号后 4 位
            </label>
            <input
              id="last4"
              name="last4"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              defaultValue={card?.last4 ?? ""}
              placeholder="1234"
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="creditLimit" className="field-label">
              信用额度（元） <span className="text-rose-500">*</span>
            </label>
            <input
              id="creditLimit"
              name="creditLimit"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              required
              defaultValue={card?.creditLimit ?? ""}
              placeholder="50000"
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="annualFee" className="field-label">
              年费（元） <span className="text-rose-500">*</span>
            </label>
            <input
              id="annualFee"
              name="annualFee"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              required
              defaultValue={card?.annualFee ?? 0}
              className="field-input"
            />
            <p className="field-hint">没有年费就填 0。</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label
                htmlFor="billingDay"
                className="text-sm font-medium text-zinc-700"
              >
                账单日（每月）
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500">
                <input
                  type="checkbox"
                  checked={hasBillingDay}
                  onChange={(event) =>
                    setHasBillingDay(event.target.checked)
                  }
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
                填写账单日
              </label>
            </div>
            <input
              id="billingDay"
              name="billingDay"
              type="number"
              min="1"
              max="31"
              step="1"
              disabled={!hasBillingDay}
              required={hasBillingDay}
              defaultValue={card?.billingDay ?? ""}
              placeholder={hasBillingDay ? "如：5" : "不需要填写"}
              className="field-input disabled:bg-zinc-100 disabled:text-zinc-400"
            />
            <p className="field-hint">不需要可取消勾选。</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label
                htmlFor="dueDay"
                className="text-sm font-medium text-zinc-700"
              >
                还款日（每月）
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500">
                <input
                  type="checkbox"
                  checked={hasDueDay}
                  onChange={(event) => setHasDueDay(event.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
                填写还款日
              </label>
            </div>
            <input
              id="dueDay"
              name="dueDay"
              type="number"
              min="1"
              max="31"
              step="1"
              disabled={!hasDueDay}
              required={hasDueDay}
              defaultValue={card?.dueDay ?? ""}
              placeholder={hasDueDay ? "如：23" : "不需要提醒"}
              className="field-input disabled:bg-zinc-100 disabled:text-zinc-400"
            />
            <p className="field-hint">
              填写后会在到期前按设置的提前天数发邮件提醒（默认提前 3
              天和 1 天）；不需要还款提醒可取消勾选。
            </p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">年费减免</h2>
          <p className="text-xs text-zinc-500">
            用于统计年度消费是否达到免年费条件
          </p>
        </div>
        <div className="panel-body grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="waiverType" className="field-label">
              免年费方式
            </label>
            <select
              id="waiverType"
              name="waiverType"
              value={waiverType}
              onChange={(event) =>
                setWaiverType(event.target.value as WaiverType)
              }
              className="field-input"
            >
              {WAIVER_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {needsAmount && (
            <div>
              <label htmlFor="waiverAmount" className="field-label">
                年消费满（元） <span className="text-rose-500">*</span>
              </label>
              <input
                id="waiverAmount"
                name="waiverAmount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                defaultValue={card?.waiverAmount ?? ""}
                placeholder="如：50000"
                className="field-input"
              />
            </div>
          )}

          {needsCount && (
            <div>
              <label htmlFor="waiverCount" className="field-label">
                年消费满（笔） <span className="text-rose-500">*</span>
              </label>
              <input
                id="waiverCount"
                name="waiverCount"
                type="number"
                min="1"
                step="1"
                required
                defaultValue={card?.waiverCount ?? ""}
                placeholder="如：6"
                className="field-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="waiverPeriod" className="field-label">
              统计周期
            </label>
            <select
              id="waiverPeriod"
              name="waiverPeriod"
              value={waiverPeriod}
              onChange={(event) =>
                setWaiverPeriod(event.target.value as WaiverPeriod)
              }
              className="field-input"
            >
              {WAIVER_PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="openDate" className="field-label">
              核卡日期
            </label>
            <input
              id="openDate"
              name="openDate"
              type="date"
              defaultValue={card?.openDate ?? ""}
              className="field-input"
            />
            <p className="field-hint">
              选择「核卡年」时必填，用于滚动计算年度消费。
            </p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="notes" className="field-label">
              备注
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={500}
              defaultValue={card?.notes ?? ""}
              placeholder="权益、优惠活动、客服电话等备注信息"
              className="field-input resize-y"
            />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">卡片图片</h2>
          <p className="text-xs text-zinc-500">
            选择图片后即时预览，保存修改后生效
          </p>
        </div>
        <div className="panel-body space-y-4">
          <div>
            <div
              className="relative aspect-[1.586/1] w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 shadow-sm"
              style={
                previewPath
                  ? {
                      backgroundImage: cssBackgroundImage(previewPath),
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : {
                      backgroundImage: cardFallbackBackground({
                        id: card?.id ?? 0,
                        bank: card?.bank ?? "发卡银行",
                        name: card?.name ?? "卡片名称",
                      }),
                    }
              }
            >
              {previewPath ? (
                <>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950/65 via-zinc-950/20 to-transparent" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/70 via-zinc-950/10 to-transparent" />
                </>
              ) : null}
              <div className="relative flex h-full flex-col justify-between p-4 text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.5)]">
                <div className="min-w-0">
                  <p className="truncate text-xs text-white/75">
                    {card?.bank ?? "发卡银行"}
                  </p>
                  <p className="mt-0.5 truncate text-base font-semibold tracking-tight">
                    {card?.name ?? "卡片名称"}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-sm tracking-[0.3em] text-white/85">
                    •••• {card?.last4 ?? "----"}
                  </p>
                  {!previewPath && (
                    <p className="mt-2 text-xs text-white/70">
                      上传或选择图片后在这里预览
                    </p>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {previewLabel ?? "卡面预览"}
            </p>
          </div>
          <input
            ref={fileInputRef}
            id="cardImage"
            name="cardImage"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={handleImageChange}
            className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-zinc-800"
          />
          <p className="text-xs text-zinc-500">
            支持 JPG / PNG / WebP / AVIF，最大 5MB；建议使用横向图片（约 16:9），效果更好。
          </p>
          {card?.imagePath && (
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              <input
                type="checkbox"
                name="removeImage"
                value="1"
                checked={removeImage}
                onChange={(event) => setRemoveImage(event.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
              移除当前图片
            </label>
          )}

          <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-zinc-800">
                  找不到卡面？让 Agent 帮你找
                </p>
                <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                  根据发卡银行和卡片名称搜索公开卡面，尾号仅用于确认；候选图需要你点击选择后才生效。
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="btn-secondary btn-sm shrink-0"
              >
                {generating ? "搜索中…" : "生成卡面"}
              </button>
            </div>

            {genError && (
              <p role="alert" className="mt-2 text-xs text-rose-600">
                {genError}
              </p>
            )}

            {candidates.length > 0 && (
              <div className="mt-4">
                <p className="text-xs text-zinc-500">
                  找到 {candidates.length} 张候选卡面，点击一张确认：
                </p>
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {candidates.map((candidate) => (
                    <button
                      key={candidate.path}
                      type="button"
                      onClick={() => {
                        clearUploadedFile();
                        setSelectedCandidate(candidate.path);
                        setExternalImageUrl("");
                        setRemoveImage(false);
                      }}
                      className={`overflow-hidden rounded-xl border bg-white text-left transition ${
                        selectedCandidate === candidate.path
                          ? "border-emerald-500 ring-2 ring-emerald-500/30"
                          : "border-zinc-200 hover:border-zinc-400"
                      }`}
                    >
                      <div
                        className="aspect-[1.6/1] w-full bg-zinc-100 bg-cover bg-center"
                        style={{ backgroundImage: cssBackgroundImage(candidate.path) }}
                      />
                      <div className="px-2.5 py-2">
                        <p className="truncate text-[11px] text-zinc-600">
                          {candidate.sourceTitle || "候选图片"}
                        </p>
                        <p
                          className={`mt-0.5 text-[11px] font-medium ${
                            selectedCandidate === candidate.path
                              ? "text-emerald-600"
                              : "text-zinc-400"
                          }`}
                        >
                          {selectedCandidate === candidate.path
                            ? "已选择"
                            : "点击选择"}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
                {selectedCandidate && (
                  <p className="mt-2 text-xs text-emerald-600">
                    已选择候选卡面，点击页面底部「{submitLabel}」后生效。
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-zinc-800">DIY 卡面</p>
                <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                  用 AirCard 官方离线工具裁剪构图，或打开 AirCards 社区图库挑图；也可以直接粘贴网络图片链接。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDiyOpen((open) => !open)}
                aria-expanded={diyOpen}
                className="btn-secondary btn-sm shrink-0"
              >
                {diyOpen ? "收起 DIY" : "DIY 卡面"}
              </button>
            </div>

            <div
              className={
                diyOpen
                  ? "mt-4 space-y-4 border-t border-zinc-100 pt-4"
                  : "hidden"
              }
            >
              <div className="flex flex-wrap gap-2">
                <a
                  href="/tools/aircard-card-artwork/index.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary btn-sm"
                >
                  用 AirCard 工具裁剪
                </a>
                <a
                  href="https://aircards.org/zh-CN/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary btn-sm"
                >
                  打开 AirCards 社区图库
                </a>
              </div>
              <p className="text-xs leading-5 text-zinc-500">
                AirCard 工具是纯本地页面，导出 1536×969 PNG；下载后回到这里用上方文件选择上传即可。AirCards 图库由社区独立维护（与 AirCard 项目无官方关联），只以链接方式打开，不在本应用内抓取或缓存；图片版权归原权利人，请仅作个人使用。
              </p>
              <div>
                <label htmlFor="externalImageUrl" className="field-label">
                  或使用网络图片链接
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="externalImageUrl"
                    name="externalImageUrl"
                    type="text"
                    inputMode="url"
                    value={externalImageUrl}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value.trim()) {
                        clearUploadedFile();
                        setSelectedCandidate(null);
                        setRemoveImage(false);
                      }
                      setExternalImageUrl(value);
                    }}
                    placeholder="https://example.com/card.png"
                    className="field-input min-w-0 flex-1"
                  />
                  {externalImageUrl && (
                    <button
                      type="button"
                      onClick={() => setExternalImageUrl("")}
                      className="btn-ghost btn-sm shrink-0"
                    >
                      清空
                    </button>
                  )}
                </div>
                <p className="field-hint">
                  保存后直接使用该链接作为卡面（不下载到本地）；请确保图片可公开访问且你有权使用。
                </p>
              </div>
            </div>
          </div>

          <input
            type="hidden"
            name="generatedImagePath"
            value={selectedCandidate ?? ""}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link href={cancelHref} className="btn-secondary">
          取消
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "保存中…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
