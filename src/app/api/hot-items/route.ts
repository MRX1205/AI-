import { NextResponse } from "next/server";

import { listHotItems } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? "60");
  const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 200) : 60;
  return NextResponse.json({ data: listHotItems(safeLimit) });
}
