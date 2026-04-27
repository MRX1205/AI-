import { NextResponse } from "next/server";

import { runMonitoringCycle } from "@/lib/pipeline";

export const runtime = "nodejs";

export async function POST() {
  const summary = await runMonitoringCycle();
  return NextResponse.json({ data: summary });
}
