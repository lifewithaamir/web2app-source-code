import { pool } from "@workspace/db";
import { logger } from "./logger";
import {
  deleteStoredObject,
  isValidObjectKey,
  listStoredObjects,
  verifyObjectStorageOperations,
  type StoredObjectInfo,
} from "./storage";

export const DEFAULT_STORAGE_LIMIT_BYTES = 9_500_000_000;
export const STORAGE_GB_BYTES = 1_000_000_000;
export const MIN_STORAGE_LIMIT_BYTES = 100_000_000;
export const MAX_STORAGE_LIMIT_BYTES = 1_000_000_000_000;

const STORAGE_LOCK_NAMESPACE = 73_001;
const STORAGE_LOCK_ID = 1;
// Capacity is still enforced synchronously when uploads are reserved. This
// periodic scan only reconciles the dashboard snapshot and catches drift.
const STORAGE_CHECK_INTERVAL_MS = 15 * 60 * 1_000;
let initialStorageCheckLogged = false;
let storageSyncRunning = false;

export type StorageUsageSnapshot = {
  limitBytes: number;
  usedBytes: number;
  reservedBytes: number;
  availableBytes: number;
  isOverLimit: boolean;
  checkedAt: string;
  lastError: string | null;
  evictedApps: number;
};

export type UploadTicketReservation = {
  tokenHash: string;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  purpose: string;
  expiresAt: Date;
};

export class StorageCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageCapacityError";
  }
}

type PendingReservation = {
  objectKey: string;
  sizeBytes: number;
};

type StorageClient = {
  query<T = Record<string, unknown>>(
    text: string,
    values?: any[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  release(): void;
};

type EvictionCandidate = {
  id: number;
  objectKey: string;
  expiresAt: Date;
  objectType: "apk" | "playstore";
  playStoreStatus?: string | null;
};

type LockedUsage = {
  objectMap: Map<string, StoredObjectInfo>;
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number;
  evictedApps: number;
  error: string | null;
};

function asSafeBytes(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("Storage byte count is outside the supported integer range.");
  }
  return parsed;
}

async function ensureSettingsRow(client: StorageClient): Promise<void> {
  await client.query(
    `INSERT INTO web2app_storage_settings (id, limit_bytes, used_bytes, reserved_bytes)
     VALUES (1, $1, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [DEFAULT_STORAGE_LIMIT_BYTES],
  );
}

async function getLimitBytes(client: StorageClient): Promise<number> {
  const result = await client.query<{ limitBytes: string | number }>(
    `SELECT limit_bytes AS "limitBytes"
       FROM web2app_storage_settings
      WHERE id = 1`,
  );
  const value = result.rows[0]?.limitBytes;
  if (value === undefined) throw new Error("Storage limit setting is missing.");
  return asSafeBytes(value);
}

async function listReservations(client: StorageClient): Promise<PendingReservation[]> {
  const result = await client.query<PendingReservation>(
    `SELECT object_key AS "objectKey", size_bytes AS "sizeBytes"
       FROM web2app_upload_tickets
      WHERE uploaded_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP`,
  );
  return result.rows.map((row: PendingReservation) => ({
    objectKey: row.objectKey,
    sizeBytes: asSafeBytes(row.sizeBytes),
  }));
}

function calculateReservedBytes(
  reservations: PendingReservation[],
  storedKeys: Set<string>,
): number {
  return reservations.reduce(
    (sum, reservation) =>
      sum + (storedKeys.has(reservation.objectKey) ? 0 : reservation.sizeBytes),
    0,
  );
}

async function nextEvictionCandidate(
  client: StorageClient,
  objectKeys: string[],
  excludedIds: number[],
): Promise<EvictionCandidate | null> {
  if (!objectKeys.length) return null;
  const result = await client.query<EvictionCandidate>(
    `SELECT id, object_key AS "objectKey", expires_at AS "expiresAt",
            object_type AS "objectType", play_store_status AS "playStoreStatus"
       FROM (
         SELECT id,
                apk_object_key AS object_key,
                expires_at,
                'apk'::text AS object_type,
                 NULL::text AS play_store_status,
                CASE WHEN last_successful_download_at IS NOT NULL THEN 0 ELSE 1 END AS cleanup_group,
                COALESCE(last_successful_download_at, created_at) AS cleanup_at
           FROM web2app_app_requests
          WHERE status = 'ready'
            AND apk_object_key = ANY($1::text[])
            AND expires_at > CURRENT_TIMESTAMP
         UNION ALL
         SELECT id,
                play_store_package_object_key AS object_key,
                 COALESCE(play_store_profile_expires_at, created_at + INTERVAL '14 days') AS expires_at,
                'playstore'::text AS object_type,
                 play_store_status,
                0 AS cleanup_group,
                COALESCE(play_store_package_generated_at, created_at) AS cleanup_at
           FROM web2app_app_requests
           WHERE play_store_status IN ('ready', 'failed', 'expired')
            AND play_store_package_object_key = ANY($1::text[])
             AND COALESCE(play_store_profile_expires_at, created_at + INTERVAL '14 days') > CURRENT_TIMESTAMP
       ) AS candidates
      WHERE NOT (id = ANY($2::integer[]))
      ORDER BY CASE object_type WHEN 'apk' THEN 0 ELSE 1 END,
               cleanup_group,
               cleanup_at ASC,
               id ASC
      LIMIT 1`,
    [objectKeys, excludedIds],
  );
  return result.rows[0] ?? null;
}

async function setSnapshot(
  client: StorageClient,
  usage: {
    limitBytes: number;
    usedBytes: number;
    reservedBytes: number;
    error: string | null;
  },
): Promise<StorageUsageSnapshot> {
  const checkedAt = new Date();
  const isOverLimit = usage.usedBytes + usage.reservedBytes > usage.limitBytes;
  const lastError =
    usage.error ??
    (isOverLimit
      ? "Storage is above the configured limit; no more eligible app files or packages are available to remove."
      : null);
  await client.query(
    `UPDATE web2app_storage_settings
        SET limit_bytes = $1,
            used_bytes = $2,
            reserved_bytes = $3,
            checked_at = $4,
            last_error = $5,
            updated_at = CURRENT_TIMESTAMP
      WHERE id = 1`,
    [
      usage.limitBytes,
      usage.usedBytes,
      usage.reservedBytes,
      checkedAt,
      lastError,
    ],
  );
  return {
    limitBytes: usage.limitBytes,
    usedBytes: usage.usedBytes,
    reservedBytes: usage.reservedBytes,
    availableBytes: Math.max(0, usage.limitBytes - usage.usedBytes - usage.reservedBytes),
    isOverLimit,
    checkedAt: checkedAt.toISOString(),
    lastError,
    evictedApps: 0,
  };
}

async function currentUsage(
  client: StorageClient,
): Promise<LockedUsage> {
  const [objects, limitBytes, reservations] = await Promise.all([
    listStoredObjects(),
    getLimitBytes(client),
    listReservations(client),
  ]);
  const objectMap = new Map(objects.map((object) => [object.key, object]));
  const usedBytes = objects.reduce((sum, object) => sum + object.sizeBytes, 0);
  const reservedBytes = calculateReservedBytes(
    reservations,
    new Set(objectMap.keys()),
  );
  return {
    objectMap,
    usedBytes,
    reservedBytes,
    limitBytes,
    evictedApps: 0,
    error: null,
  };
}

async function enforceLocked(
  client: StorageClient,
  additionalBytes = 0,
): Promise<{ usage: LockedUsage; snapshot: StorageUsageSnapshot }> {
  await ensureSettingsRow(client);
  const usage = await currentUsage(client);
  const excludedIds: number[] = [];

  while (
    usage.usedBytes + usage.reservedBytes + additionalBytes > usage.limitBytes
  ) {
    const candidate = await nextEvictionCandidate(
      client,
      [...usage.objectMap.keys()].filter(isValidObjectKey),
      excludedIds,
    );
    if (!candidate) break;

    const object = usage.objectMap.get(candidate.objectKey);
    if (!object || object.sizeBytes <= 0) {
      excludedIds.push(candidate.id);
      continue;
    }

    const expiredAt = new Date();
    const marked =
      candidate.objectType === "apk"
        ? await client.query<{ expiresAt: Date }>(
            `UPDATE web2app_app_requests
                SET expires_at = $2
              WHERE id = $1
                AND expires_at > CURRENT_TIMESTAMP
                AND status = 'ready'
                AND apk_object_key = $3
            RETURNING expires_at AS "expiresAt"`,
            [candidate.id, expiredAt, candidate.objectKey],
          )
        : await client.query<{ expiresAt: Date }>(
            `UPDATE web2app_app_requests
                SET play_store_package_object_key = NULL,
                    play_store_status = 'removed_early',
                    play_store_package_removed_early_at = $2
              WHERE id = $1
                AND COALESCE(play_store_profile_expires_at, created_at + INTERVAL '14 days') > CURRENT_TIMESTAMP
                AND play_store_status = $4
                AND play_store_package_object_key = $3
            RETURNING COALESCE(play_store_profile_expires_at, created_at + INTERVAL '14 days') AS "expiresAt"`,
            [candidate.id, expiredAt, candidate.objectKey, candidate.playStoreStatus],
          );
    if (!marked.rowCount) {
      excludedIds.push(candidate.id);
      continue;
    }

    try {
      await deleteStoredObject(candidate.objectKey);
    } catch (error) {
      if (candidate.objectType === "apk") {
        await client
          .query(
            `UPDATE web2app_app_requests
                SET expires_at = $2
              WHERE id = $1 AND expires_at = $3 AND apk_object_key = $4`,
            [candidate.id, candidate.expiresAt, marked.rows[0]?.expiresAt, candidate.objectKey],
          )
          .catch(() => undefined);
      } else {
        await client
          .query(
            `UPDATE web2app_app_requests
                SET play_store_package_object_key = $2,
                    play_store_status = $3,
                    play_store_package_removed_early_at = NULL
              WHERE id = $1
                AND play_store_package_object_key IS NULL
                AND play_store_status = 'removed_early'`,
            [candidate.id, candidate.objectKey, candidate.playStoreStatus ?? "ready"],
          )
          .catch(() => undefined);
      }
      excludedIds.push(candidate.id);
      logger.warn(
        { appRequestId: candidate.id, err: error },
        "Could not remove an app file during storage pressure cleanup",
      );
      continue;
    }

    usage.objectMap.delete(candidate.objectKey);
    usage.usedBytes = Math.max(0, usage.usedBytes - object.sizeBytes);
    usage.evictedApps += 1;
    logger.warn(
      {
        appRequestId: candidate.id,
        freedBytes: object.sizeBytes,
        usedBytes: usage.usedBytes,
        limitBytes: usage.limitBytes,
      },
      candidate.objectType === "apk"
        ? "Removed an APK early to stay within the configured storage limit"
        : "Removed a Play Store package early to stay within the configured storage limit",
    );
  }

  const snapshot = await setSnapshot(client, {
    limitBytes: usage.limitBytes,
    usedBytes: usage.usedBytes,
    reservedBytes: usage.reservedBytes,
    error: usage.error,
  });
  snapshot.evictedApps = usage.evictedApps;
  if (additionalBytes > 0) {
    snapshot.availableBytes = Math.max(
      0,
      snapshot.availableBytes - additionalBytes,
    );
    snapshot.isOverLimit =
      usage.usedBytes + usage.reservedBytes + additionalBytes > usage.limitBytes;
  }
  return { usage, snapshot };
}

async function withStorageLock<T>(
  callback: (client: StorageClient) => Promise<T>,
  busyMessage: string,
): Promise<T> {
  const client = await pool.connect();
  let lockAcquired = false;
  try {
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      [STORAGE_LOCK_NAMESPACE, STORAGE_LOCK_ID],
    );
    lockAcquired = lock.rows[0]?.locked === true;
    if (!lockAcquired) throw new StorageCapacityError(busyMessage);
    return await callback(client);
  } finally {
    if (lockAcquired) {
      await client
        .query("SELECT pg_advisory_unlock($1, $2)", [
          STORAGE_LOCK_NAMESPACE,
          STORAGE_LOCK_ID,
        ])
        .catch((error) => logger.warn({ err: error }, "Could not release storage capacity lock"));
    }
    client.release();
  }
}

export async function createUploadTicketWithCapacity(
  ticket: UploadTicketReservation,
): Promise<StorageUsageSnapshot> {
  if (
    !Number.isSafeInteger(ticket.sizeBytes) ||
    ticket.sizeBytes <= 0 ||
    !isValidObjectKey(ticket.objectKey)
  ) {
    throw new Error("The upload reservation is invalid.");
  }

  return withStorageLock(async (client) => {
    const { usage, snapshot } = await enforceLocked(client, ticket.sizeBytes);
    if (
      usage.usedBytes + usage.reservedBytes + ticket.sizeBytes >
      usage.limitBytes
    ) {
      throw new StorageCapacityError(
        "Storage is temporarily full. Older app files could not free enough space.",
      );
    }

    await client.query(
      `INSERT INTO web2app_upload_tickets
         (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        ticket.tokenHash,
        ticket.objectKey,
        ticket.contentType,
        ticket.sizeBytes,
        ticket.purpose,
        ticket.expiresAt,
      ],
    );
    const reservedBytes = usage.reservedBytes + ticket.sizeBytes;
    const checkedAt = new Date();
    await client.query(
      `UPDATE web2app_storage_settings
          SET used_bytes = $1,
              reserved_bytes = $2,
              checked_at = $3,
              last_error = NULL,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = 1`,
      [usage.usedBytes, reservedBytes, checkedAt],
    );
    return {
      ...snapshot,
      reservedBytes,
      availableBytes: Math.max(
        0,
        usage.limitBytes - usage.usedBytes - reservedBytes,
      ),
      isOverLimit: usage.usedBytes + reservedBytes > usage.limitBytes,
      checkedAt: checkedAt.toISOString(),
    };
  }, "Storage is being checked. Please try the upload again shortly.");
}

export async function getStorageUsageSnapshot(): Promise<StorageUsageSnapshot> {
  return withStorageLock(async (client) => {
    const { snapshot } = await enforceLocked(client);
    return snapshot;
  }, "Storage is being checked. Please refresh in a moment.");
}

export async function updateStorageLimitBytes(
  limitBytes: number,
): Promise<StorageUsageSnapshot> {
  if (
    !Number.isSafeInteger(limitBytes) ||
    limitBytes < MIN_STORAGE_LIMIT_BYTES ||
    limitBytes > MAX_STORAGE_LIMIT_BYTES
  ) {
    throw new Error("Storage limit must be between 0.1 GB and 1,000 GB.");
  }
  return withStorageLock(async (client) => {
    await ensureSettingsRow(client);
    await client.query(
      `UPDATE web2app_storage_settings
          SET limit_bytes = $1,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = 1`,
      [limitBytes],
    );
    const { snapshot } = await enforceLocked(client);
    return snapshot;
  }, "Storage is being checked. Please save the limit again shortly.");
}

export async function syncStorageCapacity(): Promise<void> {
  if (storageSyncRunning) return;
  storageSyncRunning = true;
  try {
    const snapshot = await getStorageUsageSnapshot();
    if (!initialStorageCheckLogged) {
      initialStorageCheckLogged = true;
      logger.info(
        {
          usedBytes: snapshot.usedBytes,
          reservedBytes: snapshot.reservedBytes,
          limitBytes: snapshot.limitBytes,
        },
        "Initial object-storage usage scan succeeded",
      );
    }
    if (snapshot.evictedApps > 0) {
      logger.warn(
        {
          evictedApps: snapshot.evictedApps,
          usedBytes: snapshot.usedBytes,
          reservedBytes: snapshot.reservedBytes,
          limitBytes: snapshot.limitBytes,
        },
        "Storage pressure cleanup removed old APKs",
      );
    }
    if (snapshot.isOverLimit) {
      logger.error(
        {
          usedBytes: snapshot.usedBytes,
          reservedBytes: snapshot.reservedBytes,
          limitBytes: snapshot.limitBytes,
        },
        "Object storage remains over its configured limit",
      );
    }
  } catch (error) {
    logger.error({ err: error }, "Storage usage check failed");
  } finally {
    storageSyncRunning = false;
  }
}

export function startStorageCapacityWorker(): void {
  void (async () => {
    try {
      const verified = await verifyObjectStorageOperations();
      if (verified) {
        logger.info(
          "Object storage upload, download, and delete check succeeded",
        );
      }
    } catch (error) {
      logger.error(
        { err: error },
        "Object storage upload, download, or delete check failed",
      );
    }
    await syncStorageCapacity();
  })();
  const timer = setInterval(() => void syncStorageCapacity(), STORAGE_CHECK_INTERVAL_MS);
  timer.unref();
  logger.info(
    { intervalMs: STORAGE_CHECK_INTERVAL_MS },
    "Storage usage monitoring worker started",
  );
}
