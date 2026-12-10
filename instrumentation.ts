export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startDiscoveryScheduler } = await import(
    "@/lib/discovery-scheduler"
  );
  startDiscoveryScheduler();
}
