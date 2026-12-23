"use client";

import { useActionState, useState } from "react";
import { Badge } from "@/components/ui";
import {
  importBillTransactions,
  parseBillAction,
} from "@/lib/bill-actions";
import { sourceLabel } from "@/lib/bill-import";
import { formatCN, yuan } from "@/lib/finance";
import type { BillParseResult, ImportCardOption } from "@/lib/types";
import { SubmitButton } from "./submit-button";

type RowState = {
  selected: boolean;
  cardId: number | null;
};

export function BillImport({ cards }: { cards: ImportCardOption[] }) {
  const [parseState, parseAction] = useActionState(parseBillAction, null);
  const result = parseState?.result ?? null;

  return (
    <div className="space-y-6">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">上传账单</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              支持支付宝、微信导出的个人对账 CSV 账单
            </p>
          </div>
        </div>
        <div className="panel-body space-y-4">
          {parseState?.error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {parseState.error}
            </div>
          )}

          <form
            action={parseAction}
            className="grid gap-4 sm:grid-cols-[190px_1fr_auto] sm:items-end"
          >
            <div>
              <label htmlFor="billSource" className="field-label">
                账单来源
              </label>
              <select
                id="billSource"
                name="source"
                defaultValue="auto"
                className="field-input"
              >
                <option value="auto">自动识别（推荐）</option>
                <option value="alipay">支付宝账单</option>
                <option value="wechat">微信账单</option>
              </select>
            </div>

            <div>
              <label htmlFor="billFile" className="field-label">
                CSV 账单文件
              </label>
              <input
                id="billFile"
                name="billFile"
                type="file"
                required
                accept=".csv,.txt,text/csv,text/plain"
                className="field-input file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800"
              />
            </div>

            <SubmitButton pendingText="解析中…">解析账单</SubmitButton>
          </form>

          <p className="text-xs leading-5 text-zinc-500">
            账单文件只在本机内存中解析，不会上传到其他服务器，也不会保存原始账单文件。只会读取「支出」且付款方式包含「信用卡」的记录，按付款方式里的卡尾号自动归到对应卡片；导入前会先显示预览，由你确认。
          </p>
        </div>
      </section>

      {result && (
        <BillPreview key={result.batchId} result={result} cards={cards} />
      )}

      <HowTo />
    </div>
  );
}

function BillPreview({
  result,
  cards,
}: {
  result: BillParseResult;
  cards: ImportCardOption[];
}) {
  const [confirmState, confirmAction] = useActionState(
    importBillTransactions,
    null,
  );
  const [rowStates, setRowStates] = useState<Record<string, RowState>>(() => {
    const initial: Record<string, RowState> = {};
    for (const row of result.rows) {
      initial[row.key] = {
        selected: !row.alreadyImported && row.suggestedCardId != null,
        cardId: row.suggestedCardId,
      };
    }
    return initial;
  });

  const selectableRows = result.rows.filter(
    (row) =>
      !row.alreadyImported && (rowStates[row.key]?.cardId ?? null) != null,
  );
  const allSelected =
    selectableRows.length > 0 &&
    selectableRows.every((row) => rowStates[row.key]?.selected);
  const selectedRows = result.rows.filter((row) => {
    const state = rowStates[row.key];
    return !row.alreadyImported && state?.selected && state.cardId != null;
  });
  const selectedTotal = selectedRows.reduce(
    (sum, row) => sum + row.amount,
    0,
  );
  const payload = JSON.stringify(
    selectedRows.map((row) => ({
      importKey: row.importKey,
      cardId: rowStates[row.key]?.cardId ?? null,
      occurredOn: row.occurredOn,
      amount: row.amount,
      note: row.note,
    })),
  );

  const setRowState = (key: string, next: RowState) => {
    setRowStates((previous) => ({ ...previous, [key]: next }));
  };

  const toggleAll = () => {
    setRowStates((previous) => {
      const next = { ...previous };
      for (const row of selectableRows) {
        const state = next[row.key];
        if (!state || state.cardId == null) continue;
        next[row.key] = { ...state, selected: !allSelected };
      }
      return next;
    });
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="panel-title">确认导入</h2>
            <Badge tone="sky">{sourceLabel(result.source)}</Badge>
          </div>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            {result.fileName} · 共解析 {result.totalRecords} 条交易，其中信用卡支出{" "}
            {result.rows.length} 条
            {result.ignoredCount > 0
              ? `；非信用卡或非支出 ${result.ignoredCount} 条未列出`
              : ""}
            {result.duplicateCount > 0
              ? `；已导入过 ${result.duplicateCount} 条`
              : ""}
          </p>
        </div>
        <p className="text-sm text-zinc-600">
          已选 <span className="font-semibold text-zinc-900">{selectedRows.length}</span>{" "}
          笔 · 合计{" "}
          <span className="font-semibold tabular-nums text-zinc-900">
            {yuan(selectedTotal)}
          </span>
        </p>
      </div>

      <form action={confirmAction}>
        <input type="hidden" name="items" value={payload} />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3 sm:px-6">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={allSelected}
              disabled={selectableRows.length === 0}
              onChange={toggleAll}
              className="h-4 w-4 accent-emerald-600"
            />
            全选可导入（{selectableRows.length} 条）
          </label>
          <p className="text-xs text-zinc-500">
            未自动匹配的记录请先在「归属卡片」里选择卡片
          </p>
        </div>

        {confirmState?.error && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:mx-6"
          >
            {confirmState.error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                <th className="w-10 px-4 py-3 font-medium sm:pl-6" />
                <th className="px-3 py-3 font-medium">交易时间</th>
                <th className="px-3 py-3 font-medium">商户 / 商品</th>
                <th className="px-3 py-3 text-right font-medium">金额</th>
                <th className="px-3 py-3 font-medium">付款方式</th>
                <th className="px-3 py-3 font-medium">归属卡片</th>
                <th className="px-3 py-3 pr-5 font-medium sm:pr-6">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {result.rows.map((row) => {
                const state = rowStates[row.key] ?? {
                  selected: false,
                  cardId: row.suggestedCardId,
                };
                return (
                  <tr
                    key={row.key}
                    className={row.alreadyImported ? "bg-zinc-50/60" : ""}
                  >
                    <td className="px-4 py-3 align-top sm:pl-6">
                      <input
                        type="checkbox"
                        aria-label={`选择 ${row.merchant || row.item || row.paidAt}`}
                        checked={!row.alreadyImported && state.selected}
                        disabled={
                          row.alreadyImported || state.cardId == null
                        }
                        onChange={(event) => {
                          if (event.target.checked && state.cardId == null) {
                            return;
                          }
                          setRowState(row.key, {
                            ...state,
                            selected: event.target.checked,
                          });
                        }}
                        className="mt-1 h-4 w-4 accent-emerald-600"
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 align-top text-xs text-zinc-500">
                      <span className="block text-zinc-700">
                        {formatCN(row.occurredOn)}
                      </span>
                      <span>{row.paidAt.slice(11) || ""}</span>
                    </td>
                    <td className="max-w-[260px] px-3 py-3 align-top">
                      <p className="truncate text-sm text-zinc-900">
                        {row.merchant || row.item || "—"}
                      </p>
                      {row.item && row.item !== row.merchant && (
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {row.item}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right align-top font-medium tabular-nums text-zinc-900">
                      -{yuan(row.amount)}
                    </td>
                    <td className="max-w-[190px] px-3 py-3 align-top text-xs text-zinc-600">
                      <span className="break-all">{row.paymentMethod}</span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <select
                        aria-label="归属卡片"
                        value={state.cardId ?? ""}
                        disabled={row.alreadyImported}
                        onChange={(event) => {
                          const value = event.target.value;
                          const cardId = value ? Number(value) : null;
                          setRowState(row.key, {
                            cardId,
                            selected: cardId != null,
                          });
                        }}
                        className="field-input min-w-[180px] py-1.5 text-xs"
                      >
                        <option value="">选择卡片…</option>
                        {cards.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.bank} · {card.name}
                            {card.last4 ? `（${card.last4}）` : ""}
                            {card.isActive ? "" : " · 已停用"}
                          </option>
                        ))}
                      </select>
                      {row.matchLabel && !row.alreadyImported && (
                        <p
                          className={`mt-1 text-[11px] ${
                            state.cardId != null
                              ? "text-zinc-400"
                              : "text-amber-600"
                          }`}
                        >
                          {state.cardId != null
                            ? `自动匹配：${row.matchLabel}`
                            : row.matchLabel}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 pr-5 align-top sm:pr-6">
                      {row.alreadyImported ? (
                        <Badge tone="zinc">已导入过</Badge>
                      ) : state.cardId == null ? (
                        <Badge tone="amber">未匹配</Badge>
                      ) : state.selected ? (
                        <Badge tone="emerald">待导入</Badge>
                      ) : (
                        <Badge tone="zinc">未选</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100 px-5 py-4 sm:px-6">
          <p className="max-w-xl text-xs leading-5 text-zinc-500">
            导入后会作为「消费」记录计入对应卡片并更新已用额度；同一笔交易重复导入会自动跳过。
          </p>
          <SubmitButton
            className="btn-primary"
            pendingText="导入中…"
            disabled={selectedRows.length === 0}
          >
            导入 {selectedRows.length} 笔
            {selectedTotal > 0 ? `（${yuan(selectedTotal)}）` : ""}
          </SubmitButton>
        </div>
      </form>
    </section>
  );
}

function HowTo() {
  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">如何导出支付宝账单</h2>
        </div>
        <ol className="panel-body list-decimal space-y-2 pl-9 text-sm leading-6 text-zinc-600">
          <li>打开支付宝 App，进入「我的 → 账单」</li>
          <li>
            点右上角「…」→「开具交易流水证明」→ 选择「用于个人对账」
          </li>
          <li>选择要导入的时间范围，填写邮箱并提交</li>
          <li>到邮箱下载压缩包，解压出 CSV 文件后上传到上方</li>
        </ol>
        <p className="px-5 pb-5 text-xs leading-5 text-zinc-400 sm:px-6">
          需要包含「收/付款方式」列的账单（里面会显示类似「中国建设银行信用卡(9078)」的付款方式）。
        </p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">如何导出微信账单</h2>
        </div>
        <ol className="panel-body list-decimal space-y-2 pl-9 text-sm leading-6 text-zinc-600">
          <li>打开微信，进入「我 → 服务 → 钱包 → 账单」</li>
          <li>
            点右上角「常见问题」→「下载账单」→ 选择「用于个人对账」
          </li>
          <li>选择时间范围、填写邮箱，按提示完成验证</li>
          <li>
            微信支付会发来压缩包和解压密码，解压出 CSV 文件后上传到上方
          </li>
        </ol>
        <p className="px-5 pb-5 text-xs leading-5 text-zinc-400 sm:px-6">
          菜单路径可能因支付宝/微信版本略有不同；如果找不到，可以在 App 内搜索「交易流水证明」或「下载账单」。
        </p>
      </div>
    </section>
  );
}
