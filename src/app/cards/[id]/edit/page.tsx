import Link from "next/link";
import { notFound } from "next/navigation";
import { CardForm } from "@/components/card-form";
import { updateCard } from "@/lib/actions";
import { getCard } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const card = getCard(Number(id));
  return { title: card ? `编辑 ${card.name}` : "编辑卡片" };
}

export default async function EditCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const card = getCard(Number(id));
  if (!card) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Link
          href={`/cards/${card.id}`}
          className="text-sm text-zinc-500 transition hover:text-zinc-900"
        >
          ← 返回卡片详情
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">编辑卡片</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {card.bank} · {card.name}
        </p>
      </div>

      <CardForm
        action={updateCard}
        card={card}
        cancelHref={`/cards/${card.id}`}
        submitLabel="保存修改"
      />
    </div>
  );
}
