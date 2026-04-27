"use server";

import { revalidatePath } from "next/cache";

import { addWatchKeyword, deleteWatchKeyword } from "@/lib/db";
import { runMonitoringCycle } from "@/lib/pipeline";
import type { WatchType } from "@/lib/types";

function parseWatchType(value: FormDataEntryValue | null): WatchType {
  return value === "topic" ? "topic" : "keyword";
}

export async function addWatchKeywordAction(formData: FormData): Promise<void> {
  const term = String(formData.get("term") ?? "").trim();
  const type = parseWatchType(formData.get("type"));
  addWatchKeyword(term, type);
  revalidatePath("/");
  revalidatePath("/rules");
}

export async function deleteWatchKeywordAction(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  if (!Number.isFinite(id)) {
    throw new Error("监控词 ID 无效");
  }
  deleteWatchKeyword(id);
  revalidatePath("/");
  revalidatePath("/rules");
}

export async function runMonitorNowAction(): Promise<void> {
  await runMonitoringCycle();
  revalidatePath("/");
  revalidatePath("/hot");
  revalidatePath("/alerts");
}
