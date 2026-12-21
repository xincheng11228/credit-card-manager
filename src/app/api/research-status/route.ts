import { NextResponse } from "next/server";
import { getResearchState } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getResearchState(), {
    headers: { "Cache-Control": "no-store" },
  });
}
