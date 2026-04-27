import { NextResponse } from "next/server";

import { addWatchKeyword, deleteWatchKeyword, listWatchKeywords } from "@/lib/db";
import type { WatchType } from "@/lib/types";

export const runtime = "nodejs";

type WatchKeywordRequest = {
  term?: string;
  type?: WatchType;
};

export async function GET() {
  return NextResponse.json({ data: listWatchKeywords() });
}

export async function POST(request: Request) {
  const body = (await request.json()) as WatchKeywordRequest;
  const type = body.type === "topic" ? "topic" : "keyword";
  const item = addWatchKeyword(String(body.term ?? ""), type);
  return NextResponse.json({ data: item }, { status: 201 });
}

export async function DELETE(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "id 参数无效" }, { status: 400 });
  }
  deleteWatchKeyword(id);
  return NextResponse.json({ success: true });
}
