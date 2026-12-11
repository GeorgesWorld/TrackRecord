"use server";

import { revalidatePath } from "next/cache";

import type { BackupActionState } from "@/lib/actions/types";
import { requireAdmin } from "@/lib/auth/session";
import { createBackup } from "@/lib/backups";

export async function createBackupNow(): Promise<BackupActionState> {
  await requireAdmin();
  const result = await createBackup("manual");

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  revalidatePath("/admin");
  return { status: "saved", message: `Created ${result.name}.` };
}
