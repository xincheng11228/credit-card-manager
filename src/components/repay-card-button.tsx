"use client";

import { markCardRepaid } from "@/lib/actions";
import { formatMoney } from "@/lib/finance";

export function RepayCardButton({
  cardId,
  used,
  className,
}: {
  cardId: number;
  used: number;
  className?: string;
}) {
  if (used <= 0) {
    return (
      <button
        type="button"
        disabled
        className={className}
      >
        已还清
      </button>
    );
  }

  return (
    <form
      action={markCardRepaid}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `确认已还款 ¥${formatMoney(used)}？将记录一笔还款并恢复可用额度。`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={cardId} />
      <button type="submit" className={className}>
        已还款
      </button>
    </form>
  );
}
