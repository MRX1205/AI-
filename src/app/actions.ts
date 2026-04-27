"use server";

import { revalidatePath } from "next/cache";

import {
  addWatchAccount,
  addWatchKeyword,
  deleteWatchAccount,
  deleteWatchKeyword,
} from "@/lib/db";
import { runMonitoringCycle } from "@/lib/pipeline";
import type { AccountTier, WatchType } from "@/lib/types";

function parseWatchType(value: FormDataEntryValue | null): WatchType {
  return value === "topic" ? "topic" : "keyword";
}

function parseTier(value: FormDataEntryValue | null): AccountTier {
  if (value === "L1" || value === "L2") {
    return value;
  }
  return "L3";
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

export async function addWatchAccountAction(formData: FormData): Promise<void> {
  const queryTerm = String(formData.get("queryTerm") ?? "").trim();
  const userName = String(formData.get("userName") ?? "").trim();
  const tier = parseTier(formData.get("tier"));
  const note = String(formData.get("note") ?? "").trim();
  addWatchAccount(queryTerm, userName, tier, note);
  revalidatePath("/");
  revalidatePath("/rules");
}

export async function deleteWatchAccountAction(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  if (!Number.isFinite(id)) {
    throw new Error("账号规则 ID 无效");
  }
  deleteWatchAccount(id);
  revalidatePath("/");
  revalidatePath("/rules");
}

export async function runMonitorNowAction(): Promise<void> {
  await runMonitoringCycle();
  revalidatePath("/");
  revalidatePath("/hot");
  revalidatePath("/alerts");
}
