export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const [{ startDiscoveryScheduler }, { startBackupScheduler }] =
    await Promise.all([
      import("@/lib/discovery-scheduler"),
      import("@/lib/backups"),
    ]);

  startDiscoveryScheduler();
  startBackupScheduler();
}
