import { addTransaction } from "@/lib/actions";
import { todayISO } from "@/lib/finance";
import type { Card } from "@/lib/types";
import { SubmitButton } from "./submit-button";

type CardOption = Pick<Card, "id" | "bank" | "name" | "last4">;

export function TransactionForm({
  cards = [],
  fixedCardId,
  redirectTo,
}: {
  cards?: CardOption[];
  fixedCardId?: number;
  redirectTo: string;
}) {
  return (
    <form
      action={addTransaction}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <input type="hidden" name="redirectTo" value={redirectTo} />
      {fixedCardId != null ? (
        <input type="hidden" name="cardId" value={fixedCardId} />
      ) : (
        <div className="sm:col-span-2">
          <label htmlFor="tx-card" className="sr-only">
            选择卡片
          </label>
          <select
            id="tx-card"
            name="cardId"
            required
            defaultValue={cards[0]?.id ?? ""}
            className="field-input"
          >
            {cards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.bank} · {card.name}
                {card.last4 ? `（${card.last4}）` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="tx-type" className="sr-only">
          类型
        </label>
        <select
          id="tx-type"
          name="type"
          defaultValue="expense"
          className="field-input"
        >
          <option value="expense">消费</option>
          <option value="repayment">还款</option>
        </select>
      </div>

      <div>
        <label htmlFor="tx-amount" className="sr-only">
          金额
        </label>
        <input
          id="tx-amount"
          name="amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          required
          placeholder="金额（元）"
          className="field-input"
        />
      </div>

      <div>
        <label htmlFor="tx-date" className="sr-only">
          日期
        </label>
        <input
          id="tx-date"
          name="occurredOn"
          type="date"
          required
          defaultValue={todayISO()}
          className="field-input"
        />
      </div>

      <div>
        <label htmlFor="tx-note" className="sr-only">
          备注
        </label>
        <input
          id="tx-note"
          name="note"
          maxLength={100}
          placeholder="备注（可选）"
          className="field-input"
        />
      </div>

      <div className="sm:col-span-2">
        <SubmitButton
          className="btn-primary w-full sm:w-auto"
          pendingText="保存中…"
        >
          记一笔
        </SubmitButton>
      </div>
    </form>
  );
}
