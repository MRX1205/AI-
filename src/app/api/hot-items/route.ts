import { NextResponse } from "next/server";

import { queryHotItems } from "@/lib/db";
import type { AccountTier, HotSortBy, SignalType } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const limit = Number(searchParams.get("limit") ?? "10");
  const offset = Number(searchParams.get("offset") ?? "");
  const sortBy = (searchParams.get("sortBy") ?? "rank") as HotSortBy;
  const tier = (searchParams.get("tier") ?? "all") as AccountTier | "all";
  const signalType = (searchParams.get("signalType") ?? "all") as SignalType | "all";
  const minValueScore = Number(searchParams.get("minValueScore") ?? "60");
  const minConfidence = Number(searchParams.get("minConfidence") ?? "0.6");
  const cursor = searchParams.get("cursor") ?? undefined;
  const queryTerm = searchParams.get("queryTerm") ?? undefined;
  const excludeRumor = searchParams.get("excludeRumor") !== "false";
  const timeWindowHours = Number(searchParams.get("timeWindowHours") ?? "72");
  const accountCap = Number(searchParams.get("accountCap") ?? "");

  const page = queryHotItems({
    limit: Number.isFinite(limit) ? limit : 10,
    offset: Number.isFinite(offset) ? offset : undefined,
    sortBy,
    tier,
    signalType,
    minValueScore: Number.isFinite(minValueScore) ? minValueScore : 60,
    minConfidence: Number.isFinite(minConfidence) ? minConfidence : 0.6,
    cursor,
    queryTerm,
    excludeRumor,
    timeWindowHours: Number.isFinite(timeWindowHours) ? timeWindowHours : 72,
    accountCap: Number.isFinite(accountCap) ? accountCap : undefined,
  });

  return NextResponse.json(page);
}
