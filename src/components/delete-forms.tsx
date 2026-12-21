"use client";

import { deleteBenefit, deleteCard, deleteTransaction } from "@/lib/actions";

export function DeleteCardButton({ cardId }: { cardId: number }) {
  return (
    <form
      action={deleteCard}
      onSubmit={(event) => {
        if (
          !window.confirm(
            "确定删除这张卡吗？所有消费和还款记录也会一并删除，操作无法撤销。",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={cardId} />
      <button type="submit" className="btn-danger btn-sm">
        删除卡片
      </button>
    </form>
  );
}

export function DeleteBenefitButton({
  benefitId,
  redirectTo,
}: {
  benefitId: number;
  redirectTo: string;
}) {
  return (
    <form
      action={deleteBenefit}
      onSubmit={(event) => {
        if (!window.confirm("删除这项权益？")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={benefitId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <button
        type="submit"
        className="shrink-0 rounded-md px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600"
      >
        删除
      </button>
    </form>
  );
}

export function DeleteTransactionButton({
  transactionId,
  redirectTo,
}: {
  transactionId: number;
  redirectTo: string;
}) {
  return (
    <form
      action={deleteTransaction}
      onSubmit={(event) => {
        if (!window.confirm("删除这条记录？")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={transactionId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <button
        type="submit"
        className="rounded-md px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600"
      >
        删除
      </button>
    </form>
  );
}
