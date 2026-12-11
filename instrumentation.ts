export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const [
    { startDiscoveryScheduler },
    { startBackupScheduler },
    { startJobWorker },
    { startEmailScheduler },
  ] = await Promise.all([
    import("@/lib/discovery-scheduler"),
    import("@/lib/backups"),
    import("@/lib/jobs/worker"),
    import("@/lib/email/scheduler"),
  ]);

  startJobWorker();
  startEmailScheduler();
  startDiscoveryScheduler();
  startBackupScheduler();
}
