import { NextResponse } from "next/server";

import { addWatchAccount, deleteWatchAccount, listWatchAccounts } from "@/lib/db";
import type { AccountTier } from "@/lib/types";

export const runtime = "nodejs";

type WatchAccountRequest = {
  queryTerm?: string;
  userName?: string;
  tier?: AccountTier;
  note?: string;
};

function parseTier(value: unknown): AccountTier {
  if (value === "L1" || value === "L2") {
    return value;
  }
  return "L3";
}

export async function GET(request: Request) {
  const queryTerm = new URL(request.url).searchParams.get("queryTerm");
  return NextResponse.json({ data: listWatchAccounts(queryTerm ?? undefined) });
}

export async function POST(request: Request) {
  const body = (await request.json()) as WatchAccountRequest;
  const item = addWatchAccount(
    String(body.queryTerm ?? ""),
    String(body.userName ?? ""),
    parseTier(body.tier),
    String(body.note ?? "")
  );
  return NextResponse.json({ data: item }, { status: 201 });
}

export async function DELETE(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "id 参数无效" }, { status: 400 });
  }
  deleteWatchAccount(id);
  return NextResponse.json({ success: true });
}
