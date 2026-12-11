export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const [
    { startDiscoveryScheduler },
    { startBackupScheduler },
    { startJobWorker },
  ] = await Promise.all([
    import("@/lib/discovery-scheduler"),
    import("@/lib/backups"),
    import("@/lib/jobs/worker"),
  ]);

  startJobWorker();
  startDiscoveryScheduler();
  startBackupScheduler();
}
