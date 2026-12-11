"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/session";
import { requeueFailedJobs } from "@/lib/jobs/queue";

/** Resets every failed job to pending so the worker tries it again. */
export async function retryFailedJobs(): Promise<void> {
  await requireAdmin();
  await requeueFailedJobs();
  revalidatePath("/admin");
}
