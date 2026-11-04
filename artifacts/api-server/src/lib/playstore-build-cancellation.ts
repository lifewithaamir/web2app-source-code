import { and, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { appRequestsTable, uploadTicketsTable } from "@workspace/db/schema";
import { deleteStoredObject } from "./storage";
import { logger } from "./logger";

export async function finalizePlayStoreBuildCancellation(input: {
  appRequestId: number;
  buildTokenHash: string;
  packageError: string;
}) {
  const result = await db.transaction(async (tx) => {
    const [app] = await tx
      .select()
      .from(appRequestsTable)
      .where(
        and(
          eq(appRequestsTable.id, input.appRequestId),
          eq(appRequestsTable.playStoreStatus, "building"),
          eq(appRequestsTable.playStoreBuildTokenHash, input.buildTokenHash),
        ),
      )
      .for("update")
      .limit(1);

    if (!app) {
      const [current] = await tx
        .select()
        .from(appRequestsTable)
        .where(eq(appRequestsTable.id, input.appRequestId))
        .limit(1);
      return { kind: "already_finished" as const, app: current ?? null };
    }

    const pendingObjects = [
      app.playStorePackageObjectKey,
      app.playStoreSigningVaultUploadObjectKey,
    ].filter((objectKey): objectKey is string => Boolean(objectKey));

    const [updated] = await tx
      .update(appRequestsTable)
      .set({
        playStoreStatus: app.playStorePreviousPackageObjectKey ? "ready" : "failed",
        playStorePackageObjectKey: app.playStorePreviousPackageObjectKey,
        playStoreApplicationId:
          app.playStorePreviousApplicationId ?? app.playStoreApplicationId,
        playStorePreviousPackageObjectKey: null,
        playStorePreviousApplicationId: null,
        playStorePackageError: input.packageError,
        playStoreBuildTokenHash: null,
        playStoreSigningVaultUploadObjectKey: null,
        playStoreSigningVaultUploadTokenHash: null,
        playStoreBuildVersionName: null,
        playStoreBuildVersionCode: null,
        playStoreBuildAttemptId: null,
        playStoreGithubRunId: null,
        playStoreCancelRequestedAt: null,
      })
      .where(
        and(
          eq(appRequestsTable.id, app.id),
          eq(appRequestsTable.playStoreStatus, "building"),
          eq(appRequestsTable.playStoreBuildTokenHash, input.buildTokenHash),
        ),
      )
      .returning();

    if (!updated) {
      return { kind: "already_finished" as const, app: null };
    }

    await tx
      .delete(uploadTicketsTable)
      .where(eq(uploadTicketsTable.tokenHash, input.buildTokenHash));
    if (app.playStoreSigningVaultUploadTokenHash) {
      await tx
        .delete(uploadTicketsTable)
        .where(
          eq(
            uploadTicketsTable.tokenHash,
            app.playStoreSigningVaultUploadTokenHash,
          ),
        );
    }
    return { kind: "cancelled" as const, app: updated, pendingObjects };
  });

  if (result.kind === "cancelled") {
    for (const objectKey of result.pendingObjects) {
      await deleteStoredObject(objectKey).catch((error) =>
        logger.warn(
          { err: error, appRequestId: input.appRequestId },
          "Could not remove a cancelled Play Store build upload",
        ),
      );
    }
  }
  return result;
}
