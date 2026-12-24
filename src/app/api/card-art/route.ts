import { NextResponse } from "next/server";
import { findCardArtCandidates } from "@/lib/card-art";
import { getDeepseekApiKey } from "@/lib/data";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | { bank?: unknown; name?: unknown; last4?: unknown; network?: unknown }
      | null;

    const bank = String(body?.bank ?? "").trim();
    const name = String(body?.name ?? "").trim();
    const last4 = String(body?.last4 ?? "").trim();
    const network = String(body?.network ?? "").trim();

    if (!bank || !name) {
      return NextResponse.json(
        { ok: false, error: "请先填写发卡银行和卡片名称" },
        { status: 400 },
      );
    }
    if (!getDeepseekApiKey()) {
      return NextResponse.json(
        {
          ok: false,
          error: "未配置 DeepSeek API Key，请先在「设置」页填写",
        },
        { status: 500 },
      );
    }

    const candidates = await findCardArtCandidates({
      bank,
      name,
      last4,
      network,
    });

    if (candidates.length === 0) {
      return NextResponse.json({
        ok: false,
        error:
          "没有找到合适的候选卡面。可以换个更完整的卡片名称再试，或手动上传图片。",
      });
    }

    return NextResponse.json({ ok: true, candidates });
  } catch {
    return NextResponse.json(
      { ok: false, error: "生成卡面失败，请稍后重试" },
      { status: 500 },
    );
  }
}
