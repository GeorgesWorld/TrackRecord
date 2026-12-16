export type IntegrationName = "lidarr" | "subsonic";

export type IntegrationStatus = "ok" | "missing" | "error";

export type IntegrationStatusSummary = {
  configured: boolean;
  total: number;
  ok: number;
  missing: number;
  errors: number;
  lastCheckedAt: string | null;
};

export type IntegrationCompleteness = {
  lidarr: IntegrationStatusSummary;
  subsonic: IntegrationStatusSummary;
  checking: boolean;
};
