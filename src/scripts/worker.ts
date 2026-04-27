import cron from "node-cron";

import { appConfig } from "../lib/config";
import { ensureDatabase } from "../lib/db";
import { runMonitoringCycle } from "../lib/pipeline";

function cronExpression(intervalMinutes: number): string {
  if (intervalMinutes === 60) {
    return "0 * * * *";
  }
  if (intervalMinutes < 60) {
    return `*/${intervalMinutes} * * * *`;
  }
  const hours = Math.max(1, Math.floor(intervalMinutes / 60));
  return `0 */${hours} * * *`;
}

async function executeCycle(): Promise<void> {
  try {
    const summary = await runMonitoringCycle();
    console.log(
      `[worker] done runId=${summary.runId} collected=${summary.collected} analyzed=${summary.analyzed} alerts=${summary.newAlerts}`
    );
    if (summary.errors.length > 0) {
      console.error(`[worker] partial errors: ${summary.errors.join(" | ")}`);
    }
  } catch (error) {
    if (error instanceof Error) {
      console.error(`[worker] failed: ${error.message}`);
      return;
    }
    console.error("[worker] failed: unknown error");
  }
}

async function startWorker(): Promise<void> {
  ensureDatabase();
  const expression = cronExpression(appConfig.monitorIntervalMinutes);
  console.log(
    `[worker] started with interval=${appConfig.monitorIntervalMinutes}min expression="${expression}"`
  );

  await executeCycle();
  cron.schedule(expression, () => {
    void executeCycle();
  });
}

void startWorker();
