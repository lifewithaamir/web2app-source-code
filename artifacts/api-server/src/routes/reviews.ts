import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  ApproveCustomerReviewParams,
  ApproveCustomerReviewResponse,
  DeleteCustomerReviewParams,
  ListAdminReviewsQueryParams,
  ListAdminReviewsResponse,
  ListPublicReviewsQueryParams,
  ListPublicReviewsResponse,
  SubmitCustomerReviewBody,
  SubmitCustomerReviewResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  appRequestsTable,
  customerReviewsTable,
  requestPinRegistryTable,
} from "@workspace/db/schema";
import { requireAdmin } from "../lib/auth";
import {
  allowRequest,
  clientAddress,
  verifyCaptcha,
} from "../lib/security";
import { requestPinHash } from "../lib/play-store-signing-vault";
import { maskAppName } from "../lib/request-country";

const router: IRouter = Router();
const REVIEW_CONTENT_LIMIT = 100;

type ReviewRejectionCode =
  | "invalid_pin"
  | "build_not_complete"
  | "build_failed"
  | "download_required"
  | "already_submitted"
  | "rate_limited";

class ReviewRejection extends Error {
  constructor(readonly code: ReviewRejectionCode) {
    super(code);
  }
}

const reviewMessages: Record<ReviewRejectionCode | "captcha_invalid", string> = {
  invalid_pin: "That PIN is invalid. Check it and try again.",
  captcha_invalid: "The security check is invalid or expired. Please try again.",
  build_not_complete: "Your APK build is not complete yet. Try again when it is ready.",
  build_failed: "The APK build failed, so a review cannot be submitted for it.",
  download_required: "Download your ready APK first, then submit your review.",
  already_submitted: "A review has already been submitted for this PIN.",
  rate_limited: "Too many review attempts. Please wait and try again.",
};

router.get("/public/reviews", async (req, res): Promise<void> => {
  const params = ListPublicReviewsQueryParams.parse(req.query);
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(50, Math.max(1, Math.floor(params.pageSize)));
  const [rows, totals] = await Promise.all([
    db
      .select({
        id: customerReviewsTable.id,
        maskedAppName: customerReviewsTable.maskedAppName,
        rating: customerReviewsTable.rating,
        badge: customerReviewsTable.badge,
        comment: customerReviewsTable.comment,
        countryCode: requestPinRegistryTable.countryCode,
        createdAt: customerReviewsTable.createdAt,
      })
      .from(customerReviewsTable)
      .innerJoin(
        requestPinRegistryTable,
        eq(customerReviewsTable.pinHash, requestPinRegistryTable.pinHash),
      )
      .where(eq(customerReviewsTable.status, "approved"))
      .orderBy(desc(customerReviewsTable.createdAt), desc(customerReviewsTable.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ value: count() })
      .from(customerReviewsTable)
      .where(eq(customerReviewsTable.status, "approved")),
  ]);
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  res.json(
    ListPublicReviewsResponse.parse({
      items: rows,
      page,
      pageSize,
      total: Number(totals[0]?.value ?? 0),
    }),
  );
});

router.post("/reviews", async (req, res): Promise<void> => {
  const input = SubmitCustomerReviewBody.parse(req.body);
  const rate = await allowRequest(
    `customer-review:${clientAddress(req)}`,
    10,
    60 * 60 * 1000,
    60 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 3600));
    res.status(429).json({
      code: "rate_limited",
      message: reviewMessages.rate_limited,
    });
    return;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
    res.status(400).json({
      code: "captcha_invalid",
      message: reviewMessages.captcha_invalid,
    });
    return;
  }

  const pinHash = requestPinHash(input.pin);
  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      let [eligibility] = await tx
        .select({
          countryCode: requestPinRegistryTable.countryCode,
          buildState: requestPinRegistryTable.buildState,
          downloadedAt: requestPinRegistryTable.downloadedAt,
          maskedAppName: requestPinRegistryTable.maskedAppName,
          reviewSubmittedAt: requestPinRegistryTable.reviewSubmittedAt,
        })
        .from(requestPinRegistryTable)
        .where(eq(requestPinRegistryTable.pinHash, pinHash))
        .for("update")
        .limit(1);

      const [activeRequest] = await tx
        .select({
          appName: appRequestsTable.appName,
          countryCode: appRequestsTable.countryCode,
          status: appRequestsTable.status,
          successfulDownloadCount: appRequestsTable.successfulDownloadCount,
          lastSuccessfulDownloadAt: appRequestsTable.lastSuccessfulDownloadAt,
        })
        .from(appRequestsTable)
        .where(eq(appRequestsTable.pin, input.pin))
        .limit(1);
      if (!eligibility && !activeRequest) {
        throw new ReviewRejection("invalid_pin");
      }
      if (activeRequest) {
        const recovered = {
          pinHash,
          countryCode: eligibility?.countryCode ?? activeRequest.countryCode,
          buildState: activeRequest.status,
          downloadedAt:
            eligibility?.downloadedAt ??
            (activeRequest.successfulDownloadCount > 0
              ? activeRequest.lastSuccessfulDownloadAt
              : null),
          maskedAppName:
            eligibility?.maskedAppName ?? maskAppName(activeRequest.appName),
        };
        if (eligibility) {
          await tx
            .update(requestPinRegistryTable)
            .set({
              countryCode: recovered.countryCode,
              buildState: recovered.buildState,
              downloadedAt: recovered.downloadedAt,
              maskedAppName: recovered.maskedAppName,
            })
            .where(eq(requestPinRegistryTable.pinHash, pinHash));
        } else {
          await tx
            .insert(requestPinRegistryTable)
            .values(recovered)
            .onConflictDoNothing();
        }
        eligibility = {
          ...recovered,
          reviewSubmittedAt: eligibility?.reviewSubmittedAt ?? null,
        };
      }
      if (!eligibility) throw new ReviewRejection("invalid_pin");
      if (eligibility.reviewSubmittedAt) {
        throw new ReviewRejection("already_submitted");
      }
      if (eligibility.buildState === "failed") {
        throw new ReviewRejection("build_failed");
      }
      if (eligibility.buildState !== "ready") {
        throw new ReviewRejection("build_not_complete");
      }
      if (!eligibility.downloadedAt) {
        throw new ReviewRejection("download_required");
      }

      const [claim] = await tx
        .update(requestPinRegistryTable)
        .set({ reviewSubmittedAt: now })
        .where(
          and(
            eq(requestPinRegistryTable.pinHash, pinHash),
            isNull(requestPinRegistryTable.reviewSubmittedAt),
          ),
        )
        .returning({ pinHash: requestPinRegistryTable.pinHash });
      if (!claim) throw new ReviewRejection("already_submitted");

      await tx.insert(customerReviewsTable).values({
        pinHash,
        maskedAppName: eligibility.maskedAppName ?? "App •••",
        rating: input.rating,
        // Keep the legacy storage column populated; customers now rate builds with stars only.
        badge: input.badge ?? "silver",
        comment: input.comment?.trim() || null,
        status: "pending",
        createdAt: now,
      });
      await tx.execute(sql`
        DELETE FROM ${customerReviewsTable}
         WHERE ${customerReviewsTable.id} IN (
           SELECT ${customerReviewsTable.id}
             FROM ${customerReviewsTable}
            ORDER BY ${customerReviewsTable.createdAt} DESC, ${customerReviewsTable.id} DESC
            OFFSET ${REVIEW_CONTENT_LIMIT}
         )
      `);
    });
  } catch (error) {
    if (error instanceof ReviewRejection) {
      res.status(error.code === "invalid_pin" ? 400 : 409).json({
        code: error.code,
        message: reviewMessages[error.code],
      });
      return;
    }
    throw error;
  }

  res.status(202).json(
    SubmitCustomerReviewResponse.parse({ success: true, status: "pending" }),
  );
});

router.get("/admin/reviews", requireAdmin, async (req, res): Promise<void> => {
  const params = ListAdminReviewsQueryParams.parse(req.query);
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const filter = params.status
    ? eq(customerReviewsTable.status, params.status)
    : undefined;
  const [rows, totals] = await Promise.all([
    db
      .select({
        id: customerReviewsTable.id,
        maskedAppName: customerReviewsTable.maskedAppName,
        rating: customerReviewsTable.rating,
        badge: customerReviewsTable.badge,
        comment: customerReviewsTable.comment,
        countryCode: requestPinRegistryTable.countryCode,
        status: customerReviewsTable.status,
        createdAt: customerReviewsTable.createdAt,
      })
      .from(customerReviewsTable)
      .innerJoin(
        requestPinRegistryTable,
        eq(customerReviewsTable.pinHash, requestPinRegistryTable.pinHash),
      )
      .where(filter)
      .orderBy(desc(customerReviewsTable.createdAt), desc(customerReviewsTable.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(customerReviewsTable).where(filter),
  ]);
  res.json(
    ListAdminReviewsResponse.parse({
      items: rows,
      page,
      pageSize,
      total: Number(totals[0]?.value ?? 0),
    }),
  );
});

router.post(
  "/admin/reviews/:id/approve",
  requireAdmin,
  async (req, res): Promise<void> => {
    const params = ApproveCustomerReviewParams.parse(req.params);
    const [approved] = await db
      .update(customerReviewsTable)
      .set({ status: "approved", approvedAt: new Date() })
      .where(
        and(
          eq(customerReviewsTable.id, params.id),
          eq(customerReviewsTable.status, "pending"),
        ),
      )
      .returning({
        id: customerReviewsTable.id,
        maskedAppName: customerReviewsTable.maskedAppName,
        rating: customerReviewsTable.rating,
        badge: customerReviewsTable.badge,
        comment: customerReviewsTable.comment,
        status: customerReviewsTable.status,
        createdAt: customerReviewsTable.createdAt,
        pinHash: customerReviewsTable.pinHash,
      });
    if (!approved) {
      const [existing] = await db
        .select({ id: customerReviewsTable.id })
        .from(customerReviewsTable)
        .where(eq(customerReviewsTable.id, params.id))
        .limit(1);
      res.status(existing ? 409 : 404).json({
        message: existing ? "This review has already been approved." : "Review not found.",
      });
      return;
    }
    const [registry] = await db
      .select({ countryCode: requestPinRegistryTable.countryCode })
      .from(requestPinRegistryTable)
      .where(eq(requestPinRegistryTable.pinHash, approved.pinHash))
      .limit(1);
    const { pinHash: _pinHash, ...review } = approved;
    res.json(
      ApproveCustomerReviewResponse.parse({
        ...review,
        countryCode: registry?.countryCode ?? null,
      }),
    );
  },
);

router.delete(
  "/admin/reviews/:id",
  requireAdmin,
  async (req, res): Promise<void> => {
    const params = DeleteCustomerReviewParams.parse(req.params);
    const deleted = await db
      .delete(customerReviewsTable)
      .where(eq(customerReviewsTable.id, params.id))
      .returning({ id: customerReviewsTable.id });
    if (!deleted.length) {
      res.status(404).json({ message: "Review not found." });
      return;
    }
    res.json({ success: true });
  },
);

export default router;
