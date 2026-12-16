import "server-only";

import { z } from "zod";

import { enrichAlbumMetadata } from "@/lib/albums";
import { refreshDiscoveryForUser } from "@/lib/discovery";
import { sendDigestForUser } from "@/lib/email/digest";
import { requestAlbumInLidarrForUser } from "@/lib/integrations/lidarr-sync";
import { checkIntegrationStatusForUser } from "@/lib/integrations/status";
import {
  syncSubsonicAlbumForUser,
  syncSubsonicPlaylistForUser,
} from "@/lib/integrations/subsonic-sync";
import type { ClaimedJob } from "@/lib/jobs/queue";

const albumPayload = z.object({
  userId: z.string().uuid(),
  albumId: z.string().uuid(),
});

const albumOnlyPayload = z.object({
  albumId: z.string().uuid(),
});

const discoveryPayload = z.object({
  userId: z.string().uuid(),
});

/**
 * Runs one claimed job. Throwing marks the attempt as failed and lets the
 * queue retry with backoff, so handlers should throw on transient failures.
 */
export async function handleJob(job: ClaimedJob): Promise<void> {
  switch (job.type) {
    case "album.enrich": {
      const { albumId } = albumOnlyPayload.parse(job.payload);
      await enrichAlbumMetadata(albumId);
      return;
    }

    case "lidarr.request-album": {
      const { userId, albumId } = albumPayload.parse(job.payload);
      await requestAlbumInLidarrForUser(userId, albumId);
      return;
    }

    case "subsonic.sync-album": {
      const { userId, albumId } = albumPayload.parse(job.payload);
      await syncSubsonicAlbumForUser(userId, albumId);
      return;
    }

    case "subsonic.sync-playlist": {
      const { userId } = discoveryPayload.parse(job.payload);
      await syncSubsonicPlaylistForUser(userId);
      return;
    }

    case "integrations.check-status": {
      const { userId } = discoveryPayload.parse(job.payload);
      await checkIntegrationStatusForUser(userId);
      return;
    }

    case "discovery.refresh": {
      const { userId } = discoveryPayload.parse(job.payload);
      await refreshDiscoveryForUser(userId);
      return;
    }

    case "notifications.digest": {
      const { userId } = discoveryPayload.parse(job.payload);
      await sendDigestForUser(userId);
      return;
    }

    default:
      throw new Error(`Unknown job type: ${String(job.type)}`);
  }
}
