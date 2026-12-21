import Link from "next/link";
import { addBenefit, updateBenefit } from "@/lib/actions";
import { BENEFIT_CATEGORIES } from "@/lib/constants";
import type { Benefit } from "@/lib/types";
import { SubmitButton } from "./submit-button";

export function BenefitForm({
  cardId,
  redirectTo,
  benefit,
  cancelHref,
}: {
  cardId: number;
  redirectTo: string;
  benefit?: Benefit;
  cancelHref?: string;
}) {
  const editing = Boolean(benefit);

  return (
    <form
      action={editing ? updateBenefit : addBenefit}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <input type="hidden" name="cardId" value={cardId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      {benefit && <input type="hidden" name="id" value={benefit.id} />}

      <div>
        <label htmlFor="benefit-title" className="sr-only">
          权益名称
        </label>
        <input
          id="benefit-title"
          name="title"
          required
          maxLength={60}
          defaultValue={benefit?.title ?? ""}
          placeholder="权益名称，如：机场贵宾厅"
          className="field-input"
        />
      </div>

      <div>
        <label htmlFor="benefit-category" className="sr-only">
          权益分类
        </label>
        <select
          id="benefit-category"
          name="category"
          defaultValue={benefit?.category ?? "出行"}
          className="field-input"
        >
          {BENEFIT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="benefit-description" className="sr-only">
          权益说明
        </label>
        <input
          id="benefit-description"
          name="description"
          maxLength={200}
          defaultValue={benefit?.description ?? ""}
          placeholder="权益说明，如：每年 6 次，可免费携带 1 位同行"
          className="field-input"
        />
      </div>

      <div>
        <label htmlFor="benefit-valid-until" className="sr-only">
          有效期
        </label>
        <input
          id="benefit-valid-until"
          name="validUntil"
          type="date"
          defaultValue={benefit?.validUntil ?? ""}
          aria-label="有效期至（可选）"
          className="field-input"
        />
      </div>

      <div className="flex items-end gap-3">
        <SubmitButton
          className="btn-secondary w-full sm:w-auto"
          pendingText="保存中…"
        >
          {editing ? "保存修改" : "添加权益"}
        </SubmitButton>
        {editing && cancelHref && (
          <Link
            href={cancelHref}
            className="py-2 text-xs text-zinc-500 transition hover:text-zinc-900"
          >
            取消
          </Link>
        )}
      </div>
    </form>
  );
}
