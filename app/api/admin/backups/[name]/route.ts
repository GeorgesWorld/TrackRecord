import { readFile } from "node:fs/promises";

import { getCurrentUser } from "@/lib/auth/session";
import { backupPath } from "@/lib/backups";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const { name } = await params;
  const filePath = backupPath(name);
  if (!filePath) {
    return Response.json({ error: "Invalid backup name" }, { status: 400 });
  }

  try {
    const data = await readFile(filePath);
    return new Response(data, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "Backup not found" }, { status: 404 });
  }
}
