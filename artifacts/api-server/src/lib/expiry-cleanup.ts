import { pool } from "@workspace/db";
import { deleteStoredObject, isValidObjectKey } from "./storage";
import { deleteBuildArtifact } from "./github-artifacts";
import { logger } from "./logger";
import { requestPinHash } from "./play-store-signing-vault";

const CLEANUP_LOCK_NAMESPACE = 73_000;
const CLEANUP_LOCK_ID = 1;
const REQUEST_BATCH_SIZE = 500;
const TICKET_BATCH_SIZE = 1_000;
const PLAY_STORE_PACKAGE_BATCH_SIZE = 500;
const VISITOR_ANALYTICS_BATCH_SIZE = 1_000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1_000;

type ExpiredRequest = {
  id: number;
  pin: string;
  failedDataExpiresAt: Date | null;
  logoObjectKey: string | null;
  apkObjectKey: string | null;
  buildUploadObjectKey: string | null;
  playStorePackageObjectKey: string | null;
  playStorePreviousPackageObjectKey: string | null;
  playStoreSigningSourceObjectKey: string | null;
  githubRunId: string | null;
  githubArtifactId: string | null;
};

type ExpiredUploadTicket = {
  tokenHash: string;
  objectKey: string;
};

async function cleanupExpiredPlayStorePackages(
  client: CleanupClient,
): Promise<void> {
  const expiredPackages = await client.query<{
    id: number;
    objectKey: string;
  }>(
    `WITH candidates AS (
       SELECT id
         FROM web2app_app_requests
        WHERE (
          (
            play_store_status = 'ready'
            AND play_store_package_object_key IS NOT NULL
            AND (
              (
                play_store_package_first_download_at IS NOT NULL
                AND play_store_package_first_download_at <=
                  CURRENT_TIMESTAMP - INTERVAL '2 hours'
              )
              OR (
                play_store_package_first_download_at IS NULL
                AND COALESCE(play_store_package_generated_at, created_at) <=
                  CURRENT_TIMESTAMP - INTERVAL '3 days'
              )
            )
          )
          OR (
            play_store_status = 'expired'
            AND play_store_package_object_key IS NOT NULL
          )
        )
        ORDER BY COALESCE(
          play_store_package_first_download_at,
          play_store_package_generated_at,
          created_at
        )
        LIMIT $1
        FOR UPDATE SKIP LOCKED
     )
     UPDATE web2app_app_requests AS request
        SET play_store_status = 'expired'
       FROM candidates
      WHERE request.id = candidates.id
     RETURNING request.id,
               request.play_store_package_object_key AS "objectKey"`,
    [PLAY_STORE_PACKAGE_BATCH_SIZE],
  );

  for (const item of expiredPackages.rows) {
    if (!item.objectKey || !isValidObjectKey(item.objectKey)) {
      logger.warn(
        { appRequestId: item.id, objectKey: item.objectKey },
        "Expired Play Store package has an invalid object key",
      );
      continue;
    }
    try {
      await deleteStoredObject(item.objectKey);
      await client.query(
        `UPDATE web2app_app_requests
            SET play_store_package_object_key = NULL
          WHERE id = $1
            AND play_store_package_object_key = $2
            AND play_store_status = 'expired'`,
        [item.id, item.objectKey],
      );
      await client.query(
        `UPDATE web2app_upload_tickets
            SET expires_at = LEAST(expires_at, CURRENT_TIMESTAMP)
          WHERE object_key = $1`,
        [item.objectKey],
      );
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: item.id, objectKey: item.objectKey },
        "Could not remove an expired Play Store ZIP; cleanup will retry",
      );
    }
  }
}

type CleanupClient = {
  query<T>(
    text: string,
    values?: any[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  release(): void;
};

async function retireExpiredCustomerAccess(
  client: CleanupClient,
): Promise<void> {
  const expiredCustomers = await client.query<{
    id: number;
    apkObjectKey: string | null;
    buildUploadObjectKey: string | null;
  }>(
    `SELECT id,
            apk_object_key AS "apkObjectKey",
            build_upload_object_key AS "buildUploadObjectKey"
       FROM web2app_app_requests
      WHERE expires_at <= CURRENT_TIMESTAMP
        AND COALESCE(
              play_store_profile_expires_at,
              created_at + INTERVAL '14 days'
            ) > CURRENT_TIMESTAMP
      ORDER BY expires_at
      LIMIT $1`,
    [REQUEST_BATCH_SIZE],
  );

  for (const request of expiredCustomers.rows) {
    await client.query(
      `DELETE FROM web2app_app_sessions WHERE app_request_id = $1`,
      [request.id],
    );
    const keys = [request.apkObjectKey, request.buildUploadObjectKey].filter(
      (key): key is string => Boolean(key),
    );
    for (const objectKey of keys) {
      if (!isValidObjectKey(objectKey)) continue;
      const liveReference = await client.query(
        `SELECT 1
           FROM web2app_app_requests
          WHERE id <> $1
            AND (
              logo_object_key = $2 OR apk_object_key = $2
              OR build_upload_object_key = $2
              OR play_store_package_object_key = $2
            )
          LIMIT 1`,
        [request.id, objectKey],
      );
      if (liveReference.rowCount) continue;
      try {
        await deleteStoredObject(objectKey);
      } catch (error) {
        logger.warn(
          { err: error, appRequestId: request.id, objectKey },
          "Could not remove an expired customer APK file; cleanup will retry",
        );
        continue;
      }
      if (objectKey === request.apkObjectKey) {
        await client.query(
          `UPDATE web2app_app_requests SET apk_object_key = NULL WHERE id = $1 AND apk_object_key = $2`,
          [request.id, objectKey],
        );
      }
      if (objectKey === request.buildUploadObjectKey) {
        await client.query(
          `UPDATE web2app_app_requests SET build_upload_object_key = NULL WHERE id = $1 AND build_upload_object_key = $2`,
          [request.id, objectKey],
        );
      }
      await client.query(
        `UPDATE web2app_upload_tickets
            SET expires_at = LEAST(expires_at, CURRENT_TIMESTAMP)
          WHERE object_key = $1`,
        [objectKey],
      );
    }
    await client.query(
      `UPDATE web2app_app_requests SET is_unlocked = FALSE WHERE id = $1`,
      [request.id],
    );
  }
}

/**
 * Ends customer access at the APK deadline, but retains the admin-only profile
 * and package assets until their 14-day deadline. A PostgreSQL advisory lock
 * keeps multiple API replicas from running the same cleanup simultaneously.
 * Failed object deletions leave the related request in place for the next run.
 */
export async function cleanupExpiredRequests(): Promise<{
  deletedRequests: number;
  deletedFailedRequests: number;
  deletedUploadTickets: number;
  skipped: boolean;
}> {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      [CLEANUP_LOCK_NAMESPACE, CLEANUP_LOCK_ID],
    );
    lockAcquired = lock.rows[0]?.locked === true;
    if (!lockAcquired) {
      return {
        deletedRequests: 0,
        deletedFailedRequests: 0,
        deletedUploadTickets: 0,
        skipped: true,
      };
    }

    const deletedVisitorAnalyticsResult = await client.query<{ id: number }>(
      `WITH candidates AS (
         SELECT id
           FROM web2app_visitor_analytics
          WHERE visited_at < CURRENT_TIMESTAMP - INTERVAL '90 days'
          ORDER BY visited_at
          LIMIT $1
          FOR UPDATE SKIP LOCKED
       )
       DELETE FROM web2app_visitor_analytics AS visitor
        USING candidates
        WHERE visitor.id = candidates.id
       RETURNING visitor.id`,
      [VISITOR_ANALYTICS_BATCH_SIZE],
    );
    const deletedVisitorAnalytics =
      deletedVisitorAnalyticsResult.rowCount ??
      deletedVisitorAnalyticsResult.rows.length;

    await retireExpiredCustomerAccess(client);
    await cleanupExpiredPlayStorePackages(client);
    // Existing failed requests do not have a stored failure timestamp. Give
    // them a full 48-hour grace period from the first cleanup after rollout.
    await client.query(
      `UPDATE web2app_app_requests
          SET failed_data_expires_at = CURRENT_TIMESTAMP + INTERVAL '48 hours'
        WHERE status = 'failed'
          AND failed_data_expires_at IS NULL
          AND play_store_status NOT IN ('building', 'ready')
          AND play_store_package_generated_at IS NULL`,
    );
    const failedCleanupCandidates = await client.query<{ id: number }>(
      `WITH candidates AS (
         SELECT id
           FROM web2app_app_requests
          WHERE status = 'failed'
            AND failed_data_expires_at IS NOT NULL
            AND failed_data_expires_at <= CURRENT_TIMESTAMP
            AND play_store_status NOT IN ('building', 'ready')
          ORDER BY failed_data_expires_at
          LIMIT $1
          FOR UPDATE SKIP LOCKED
       )
       UPDATE web2app_app_requests AS request
          SET expires_at = LEAST(request.expires_at, CURRENT_TIMESTAMP)
         FROM candidates
        WHERE request.id = candidates.id
          AND request.status = 'failed'
          AND request.failed_data_expires_at <= CURRENT_TIMESTAMP
          AND request.play_store_status NOT IN ('building', 'ready')
       RETURNING request.id`,
      [REQUEST_BATCH_SIZE],
    );
    const expiredRequests = await client.query<ExpiredRequest>(
      `SELECT id,
              pin,
              failed_data_expires_at AS "failedDataExpiresAt",
              logo_object_key AS "logoObjectKey",
              apk_object_key AS "apkObjectKey",
              build_upload_object_key AS "buildUploadObjectKey",
              play_store_package_object_key AS "playStorePackageObjectKey",
              play_store_previous_package_object_key AS "playStorePreviousPackageObjectKey",
              play_store_signing_source_object_key AS "playStoreSigningSourceObjectKey",
              github_run_id AS "githubRunId",
              github_artifact_id AS "githubArtifactId"
         FROM web2app_app_requests
         WHERE COALESCE(
                 play_store_profile_expires_at,
                 created_at + INTERVAL '14 days'
               ) <= CURRENT_TIMESTAMP
            OR (
                 status = 'failed'
                 AND failed_data_expires_at <= CURRENT_TIMESTAMP
                 AND play_store_status NOT IN ('building', 'ready')
               )
         ORDER BY CASE
                    WHEN status = 'failed'
                     AND failed_data_expires_at <= CURRENT_TIMESTAMP
                     AND play_store_status NOT IN ('building', 'ready')
                    THEN failed_data_expires_at
                    ELSE COALESCE(
                      play_store_profile_expires_at,
                      created_at + INTERVAL '14 days'
                    )
                  END
        LIMIT $1`,
      [REQUEST_BATCH_SIZE],
    );

    const objectKeys = [
      ...new Set(
        expiredRequests.rows
          .flatMap((row) => [
            row.logoObjectKey,
            row.apkObjectKey,
            row.buildUploadObjectKey,
            row.playStorePackageObjectKey,
            row.playStorePreviousPackageObjectKey,
            row.playStoreSigningSourceObjectKey,
          ])
          .filter((key): key is string => Boolean(key)),
      ),
    ];
    const liveObjectKeys = new Set<string>();
    if (objectKeys.length) {
      const referenced = await client.query<{ objectKey: string }>(
        `SELECT DISTINCT object_key AS "objectKey"
           FROM (
             SELECT logo_object_key AS object_key FROM web2app_app_requests
             UNION ALL
             SELECT apk_object_key AS object_key FROM web2app_app_requests
             UNION ALL
             SELECT build_upload_object_key AS object_key FROM web2app_app_requests
              UNION ALL
              SELECT play_store_package_object_key AS object_key FROM web2app_app_requests
               UNION ALL
               SELECT play_store_previous_package_object_key AS object_key FROM web2app_app_requests
               UNION ALL
               SELECT play_store_signing_source_object_key AS object_key FROM web2app_app_requests
                UNION ALL
                SELECT object_key FROM web2app_play_store_signing_vault
           ) AS stored_objects
          WHERE object_key = ANY($1::text[])
            AND EXISTS (
              SELECT 1
                FROM web2app_app_requests AS live_request
               WHERE live_request.expires_at > CURRENT_TIMESTAMP
                 AND (
                   live_request.logo_object_key = stored_objects.object_key
                   OR live_request.apk_object_key = stored_objects.object_key
                   OR live_request.build_upload_object_key = stored_objects.object_key
                     OR live_request.play_store_package_object_key = stored_objects.object_key
                     OR live_request.play_store_previous_package_object_key = stored_objects.object_key
                     OR live_request.play_store_signing_source_object_key = stored_objects.object_key
                 )
                  OR EXISTS (
                    SELECT 1
                      FROM web2app_play_store_signing_vault AS signing_vault
                     WHERE signing_vault.object_key = stored_objects.object_key
                  )
            )`,
        [objectKeys],
      );
      for (const row of referenced.rows) liveObjectKeys.add(row.objectKey);

      const paymentReferences = await client.query<{ objectKey: string }>(
        `SELECT DISTINCT qr_object_key AS "objectKey"
           FROM web2app_payment_methods
          WHERE qr_object_key = ANY($1::text[])`,
        [objectKeys],
      );
      for (const row of paymentReferences.rows) liveObjectKeys.add(row.objectKey);
    }

    const failedObjectKeys = new Set<string>();
    for (const objectKey of objectKeys) {
      if (liveObjectKeys.has(objectKey)) continue;
      if (!isValidObjectKey(objectKey)) {
        failedObjectKeys.add(objectKey);
        logger.warn({ objectKey }, "Expired app references an invalid stored object key");
        continue;
      }
      try {
        await deleteStoredObject(objectKey);
      } catch (error) {
        failedObjectKeys.add(objectKey);
        logger.warn({ err: error, objectKey }, "Could not delete an expired app file; cleanup will retry");
      }
    }

    const failedArtifactRequestIds = new Set<number>();
    for (const request of expiredRequests.rows) {
      // New customer builds use R2 as the source of truth and no longer create
      // duplicate customer APK artifacts in GitHub Actions.
      if (
        !request.githubArtifactId &&
        request.githubRunId &&
        !request.failedDataExpiresAt
      ) continue;
      try {
        await deleteBuildArtifact({
          pin: request.pin,
          artifactId: request.githubArtifactId,
        });
      } catch (error) {
        failedArtifactRequestIds.add(request.id);
        logger.warn(
          { err: error, pin: request.pin, githubArtifactId: request.githubArtifactId },
          "Could not delete an expired GitHub APK artifact; cleanup will retry",
        );
      }
    }

    const deletableRequestIds = expiredRequests.rows
      .filter(
        (row) =>
          !failedArtifactRequestIds.has(row.id) &&
          [
            row.logoObjectKey,
            row.apkObjectKey,
            row.buildUploadObjectKey,
            row.playStorePackageObjectKey,
            row.playStorePreviousPackageObjectKey,
            row.playStoreSigningSourceObjectKey,
          ]
            .filter((key): key is string => Boolean(key))
            .every((key) => liveObjectKeys.has(key) || !failedObjectKeys.has(key)),
      )
      .map((row) => row.id);

    let deletedRequests = 0;
    let deletedFailedRequests = 0;
    let deletedUploadTickets = 0;
    if (deletableRequestIds.length) {
      const deletableRows = expiredRequests.rows.filter((row) =>
        deletableRequestIds.includes(row.id),
      );
      const pinHashes = deletableRows.map((row) => requestPinHash(row.pin));
      await client.query(
        `INSERT INTO web2app_request_pin_registry (pin_hash)
         SELECT reservations.pin_hash
           FROM unnest($1::integer[], $2::text[]) AS reservations(id, pin_hash)
           JOIN web2app_app_requests AS request ON request.id = reservations.id
          WHERE COALESCE(
                  request.play_store_profile_expires_at,
                  request.created_at + INTERVAL '14 days'
                ) <= CURRENT_TIMESTAMP
              OR (
                   request.status = 'failed'
                   AND request.failed_data_expires_at <= CURRENT_TIMESTAMP
                   AND request.play_store_status NOT IN ('building', 'ready')
                 )
         ON CONFLICT (pin_hash) DO NOTHING`,
        [deletableRequestIds, pinHashes],
      );
      const deleted = await client.query<ExpiredRequest>(
        `DELETE FROM web2app_app_requests
          WHERE id = ANY($1::integer[])
             AND (
                   COALESCE(
                     play_store_profile_expires_at,
                     created_at + INTERVAL '14 days'
                   ) <= CURRENT_TIMESTAMP
                   OR (
                     status = 'failed'
                     AND failed_data_expires_at <= CURRENT_TIMESTAMP
                     AND play_store_status NOT IN ('building', 'ready')
                   )
                 )
        RETURNING id,
                   failed_data_expires_at AS "failedDataExpiresAt",
                  logo_object_key AS "logoObjectKey",
                  apk_object_key AS "apkObjectKey",
                  build_upload_object_key AS "buildUploadObjectKey",
                  play_store_package_object_key AS "playStorePackageObjectKey",
                  play_store_previous_package_object_key AS "playStorePreviousPackageObjectKey",
                  play_store_signing_source_object_key AS "playStoreSigningSourceObjectKey"`,
        [deletableRequestIds],
      );
      deletedRequests = deleted.rowCount ?? 0;
      deletedFailedRequests = deleted.rows.filter(
        (row) => row.failedDataExpiresAt !== null,
      ).length;

      const removedObjectKeys = [
        ...new Set(
          deleted.rows
            .flatMap((row) => [
              row.logoObjectKey,
              row.apkObjectKey,
              row.buildUploadObjectKey,
              row.playStorePackageObjectKey,
              row.playStorePreviousPackageObjectKey,
              row.playStoreSigningSourceObjectKey,
            ])
            .filter((key): key is string => key !== null && !liveObjectKeys.has(key)),
        ),
      ];
      if (removedObjectKeys.length) {
        await client.query(
          `UPDATE web2app_upload_tickets
              SET expires_at = LEAST(expires_at, CURRENT_TIMESTAMP)
            WHERE object_key = ANY($1::text[])`,
          [removedObjectKeys],
        );
      }
    }

    const expiredTickets = await client.query<ExpiredUploadTicket>(
      `SELECT token_hash AS "tokenHash", object_key AS "objectKey"
         FROM web2app_upload_tickets
        WHERE expires_at <= CURRENT_TIMESTAMP
        ORDER BY expires_at
        LIMIT $1`,
      [TICKET_BATCH_SIZE],
    );
    const ticketObjectKeys = [
      ...new Set(expiredTickets.rows.map((ticket) => ticket.objectKey)),
    ];
    const referencedTicketKeys = new Set<string>();
    if (ticketObjectKeys.length) {
      const referenced = await client.query<{ objectKey: string }>(
        `SELECT object_key AS "objectKey"
           FROM (
             SELECT logo_object_key AS object_key FROM web2app_app_requests
             UNION ALL
             SELECT apk_object_key AS object_key FROM web2app_app_requests
             UNION ALL
             SELECT build_upload_object_key AS object_key FROM web2app_app_requests
              UNION ALL
              SELECT play_store_package_object_key AS object_key FROM web2app_app_requests
              UNION ALL
              SELECT object_key FROM web2app_play_store_signing_vault
             UNION ALL
             SELECT qr_object_key AS object_key FROM web2app_payment_methods
           ) AS stored_objects
          WHERE object_key = ANY($1::text[])`,
        [ticketObjectKeys],
      );
      for (const row of referenced.rows) referencedTicketKeys.add(row.objectKey);
    }

    const failedTicketKeys = new Set<string>();
    for (const objectKey of ticketObjectKeys) {
      if (referencedTicketKeys.has(objectKey)) continue;
      if (!isValidObjectKey(objectKey)) {
        failedTicketKeys.add(objectKey);
        logger.warn({ objectKey }, "Expired upload ticket references an invalid stored object key");
        continue;
      }
      try {
        await deleteStoredObject(objectKey);
      } catch (error) {
        failedTicketKeys.add(objectKey);
        logger.warn({ err: error, objectKey }, "Could not delete an expired upload; cleanup will retry");
      }
    }

    const deletableTicketHashes = expiredTickets.rows
      .filter((ticket) =>
        referencedTicketKeys.has(ticket.objectKey) ||
        !failedTicketKeys.has(ticket.objectKey),
      )
      .map((ticket) => ticket.tokenHash);
    if (deletableTicketHashes.length) {
      const deleted = await client.query(
        `DELETE FROM web2app_upload_tickets
          WHERE token_hash = ANY($1::text[])
            AND expires_at <= CURRENT_TIMESTAMP
        RETURNING token_hash`,
        [deletableTicketHashes],
      );
      deletedUploadTickets = deleted.rowCount ?? 0;
    }

    if (
      deletedRequests ||
      deletedFailedRequests ||
      failedCleanupCandidates.rowCount ||
      deletedUploadTickets ||
      deletedVisitorAnalytics ||
      failedObjectKeys.size ||
      failedTicketKeys.size ||
      failedArtifactRequestIds.size
    ) {
      logger.info(
        {
          deletedRequests,
          deletedFailedRequests,
          failedCleanupCandidates: failedCleanupCandidates.rowCount ?? 0,
          deletedUploadTickets,
          deletedVisitorAnalytics,
          retryingRequestFiles: failedObjectKeys.size,
          retryingUploadFiles: failedTicketKeys.size,
          retryingGithubArtifacts: failedArtifactRequestIds.size,
        },
        "App data cleanup completed",
      );
    }

    return {
      deletedRequests,
      deletedFailedRequests,
      deletedUploadTickets,
      skipped: false,
    };
  } finally {
    if (lockAcquired) {
      await client
        .query("SELECT pg_advisory_unlock($1, $2)", [
          CLEANUP_LOCK_NAMESPACE,
          CLEANUP_LOCK_ID,
        ])
        .catch((error) => logger.warn({ err: error }, "Could not release cleanup lock"));
    }
    client.release();
  }
}

export function startExpiryCleanupWorker(): void {
  let cleanupRunning = false;
  const run = () => {
    if (cleanupRunning) return;
    cleanupRunning = true;
    void cleanupExpiredRequests()
      .catch((error) => {
        logger.error({ err: error }, "App data cleanup failed");
      })
      .finally(() => {
        cleanupRunning = false;
      });
  };

  run();
  const timer = setInterval(run, CLEANUP_INTERVAL_MS);
  timer.unref();
  logger.info({ intervalMs: CLEANUP_INTERVAL_MS }, "App data cleanup worker started");
}
