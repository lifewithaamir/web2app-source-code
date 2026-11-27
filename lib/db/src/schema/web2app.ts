import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const appRequestsTable = pgTable(
  "web2app_app_requests",
  {
    id: serial("id").primaryKey(),
    pin: varchar("pin", { length: 12 }).notNull(),
    sequenceId: text("sequence_id"),
    appName: varchar("app_name", { length: 60 }).notNull(),
    websiteUrl: text("website_url").notNull(),
    themeColor: varchar("theme_color", { length: 7 }).notNull(),
    logoObjectKey: text("logo_object_key"),
    logoRatio: varchar("logo_ratio", { length: 5 }).notNull().default("1:1"),
    countryCode: varchar("country_code", { length: 2 }),
    enablePullToRefresh: boolean("enable_pull_to_refresh").notNull().default(false),
    enableBackToTop: boolean("enable_back_to_top").notNull().default(false),
    selectedLanguages: jsonb("selected_languages").$type<string[]>().notNull(),
    defaultLanguage: varchar("default_language", { length: 5 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("queued"),
    isUnlocked: boolean("is_unlocked").notNull().default(false),
    githubRunId: text("github_run_id"),
    githubBuildDispatchedAt: timestamp("github_build_dispatched_at", {
      withTimezone: true,
    }),
    githubBuildStartedAt: timestamp("github_build_started_at", {
      withTimezone: true,
    }),
    buildQueueEnteredAt: timestamp("build_queue_entered_at", {
      withTimezone: true,
    }).notNull().defaultNow(),
    githubArtifactId: text("github_artifact_id"),
    buildUploadObjectKey: text("build_upload_object_key"),
    apkObjectKey: text("apk_object_key"),
    lastSuccessfulDownloadAt: timestamp("last_successful_download_at", {
      withTimezone: true,
    }),
    successfulDownloadCount: integer("successful_download_count")
      .notNull()
      .default(0),
    buildError: text("build_error"),
    failedDataExpiresAt: timestamp("failed_data_expires_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    playStoreProfileExpiresAt: timestamp("play_store_profile_expires_at", {
      withTimezone: true,
    }),
    playStoreStatus: varchar("play_store_status", { length: 24 })
      .notNull()
      .default("available"),
    playStoreApplicationId: varchar("play_store_application_id", { length: 255 }),
    playStorePackageObjectKey: text("play_store_package_object_key"),
    playStorePreviousPackageObjectKey: text("play_store_previous_package_object_key"),
    playStorePreviousApplicationId: varchar("play_store_previous_application_id", {
      length: 255,
    }),
    playStoreSigningSourceObjectKey: text("play_store_signing_source_object_key"),
    playStoreSigningSourceEncrypted: boolean("play_store_signing_source_encrypted")
      .notNull()
      .default(false),
    playStoreSigningVaultUploadObjectKey: text(
      "play_store_signing_vault_upload_object_key",
    ),
    playStoreSigningVaultUploadTokenHash: varchar(
      "play_store_signing_vault_upload_token_hash",
      { length: 64 },
    ),
    playStoreVersionName: varchar("play_store_version_name", { length: 32 }),
    playStoreVersionCode: integer("play_store_version_code"),
    playStoreBuildVersionName: varchar("play_store_build_version_name", {
      length: 32,
    }),
    playStoreBuildVersionCode: integer("play_store_build_version_code"),
    playStorePackageError: text("play_store_package_error"),
    playStoreBuildAttemptId: varchar("play_store_build_attempt_id", { length: 36 }),
    playStoreGithubRunId: varchar("play_store_github_run_id", { length: 32 }),
    playStoreCancelRequestedAt: timestamp("play_store_cancel_requested_at", {
      withTimezone: true,
    }),
    playStorePackageGeneratedAt: timestamp("play_store_package_generated_at", {
      withTimezone: true,
    }),
    playStorePackageFirstDownloadAt: timestamp(
      "play_store_package_first_download_at",
      { withTimezone: true },
    ),
    playStorePackageRemovedEarlyAt: timestamp("play_store_package_removed_early_at", {
      withTimezone: true,
    }),
    playStoreBuildTokenHash: varchar("play_store_build_token_hash", { length: 64 }),
  },
  (table) => [
    uniqueIndex("web2app_app_requests_pin_uidx").on(table.pin),
    uniqueIndex("web2app_app_requests_sequence_id_uidx").on(table.sequenceId),
    index("web2app_app_requests_status_created_idx").on(table.status, table.createdAt),
    index("web2app_app_requests_failed_data_expiry_idx").on(
      table.status,
      table.failedDataExpiresAt,
    ),
    index("web2app_app_requests_expiry_idx").on(table.expiresAt),
    index("web2app_app_requests_play_store_expiry_idx").on(table.playStoreProfileExpiresAt),
    index("web2app_app_requests_play_store_status_idx").on(table.playStoreStatus, table.createdAt),
    index("web2app_app_requests_play_store_package_download_idx").on(
      table.playStoreStatus,
      table.playStorePackageFirstDownloadAt,
      table.playStorePackageGeneratedAt,
    ),
  ],
);

// PIN hashes are permanent, so an expired or manually deleted request PIN is
// never issued to a different customer. PIN hashes are keyed because six-character
// PINs have a small enough search space to brute-force if stored as plain SHA-256.
export const requestPinRegistryTable = pgTable(
  "web2app_request_pin_registry",
  {
    pinHash: varchar("pin_hash", { length: 64 }).primaryKey(),
    countryCode: varchar("country_code", { length: 2 }),
    buildState: varchar("build_state", { length: 16 }).notNull().default("queued"),
    downloadedAt: timestamp("downloaded_at", { withTimezone: true }),
    maskedAppName: varchar("masked_app_name", { length: 60 }),
    reviewSubmittedAt: timestamp("review_submitted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("web2app_request_pin_registry_created_idx").on(table.createdAt),
    index("web2app_request_pin_registry_review_idx").on(
      table.reviewSubmittedAt,
      table.downloadedAt,
    ),
    check(
      "web2app_request_pin_registry_build_state_check",
      sql`${table.buildState} IN ('queued', 'building', 'ready', 'failed')`,
    ),
  ],
);

// Review text is intentionally stored separately from the permanent, keyed PIN
// registry so old review content can be pruned without releasing a PIN claim.
export const customerReviewsTable = pgTable(
  "web2app_customer_reviews",
  {
    id: serial("id").primaryKey(),
    pinHash: varchar("pin_hash", { length: 64 })
      .notNull()
      .references(() => requestPinRegistryTable.pinHash, { onDelete: "restrict" }),
    maskedAppName: varchar("masked_app_name", { length: 60 }).notNull(),
    rating: integer("rating").notNull(),
    badge: varchar("badge", { length: 12 }).notNull(),
    comment: varchar("comment", { length: 500 }),
    status: varchar("status", { length: 12 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("web2app_customer_reviews_pin_uidx").on(table.pinHash),
    index("web2app_customer_reviews_status_created_idx").on(
      table.status,
      table.createdAt,
      table.id,
    ),
    check(
      "web2app_customer_reviews_rating_check",
      sql`${table.rating} BETWEEN 1 AND 5`,
    ),
    check(
      "web2app_customer_reviews_badge_check",
      sql`${table.badge} IN ('silver', 'gold', 'diamond')`,
    ),
    check(
      "web2app_customer_reviews_status_check",
      sql`${table.status} IN ('pending', 'approved')`,
    ),
  ],
);

export const requestPinGeneratorTable = pgTable("web2app_request_pin_generator", {
  id: integer("id").primaryKey().default(1),
  phase: varchar("phase", { length: 16 }).notNull().default("digits"),
});

export const requestSequenceGeneratorTable = pgTable(
  "web2app_request_sequence_generator",
  {
    id: integer("id").primaryKey().default(1),
    nextValue: text("next_value").notNull().default("1"),
  },
);

// This vault intentionally has no foreign key to appRequestsTable: signing
// keys remain recoverable after request/profile cleanup or manual deletion.
export const playStoreSigningVaultTable = pgTable(
  "web2app_play_store_signing_vault",
  {
    pinHash: varchar("pin_hash", { length: 64 }).primaryKey(),
    appRequestId: integer("app_request_id").notNull(),
    objectKey: text("object_key").notNull(),
    appName: varchar("app_name", { length: 60 }).notNull(),
    applicationId: varchar("application_id", { length: 255 }).notNull(),
    versionName: varchar("version_name", { length: 32 }).notNull(),
    certificateSha256: varchar("certificate_sha256", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("web2app_play_store_signing_vault_object_uidx").on(table.objectKey),
    index("web2app_play_store_signing_vault_request_idx").on(table.appRequestId),
  ],
);

// Version codes stay reserved per Play package even when an app request is
// deleted and its package-name reservation is later released.
export const playStorePackageVersionsTable = pgTable(
  "web2app_play_store_package_versions",
  {
    applicationId: varchar("application_id", { length: 255 }).primaryKey(),
    latestVersionCode: integer("latest_version_code").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const appSessionsTable = pgTable(
  "web2app_app_sessions",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    appRequestId: integer("app_request_id")
      .notNull()
      .references(() => appRequestsTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("web2app_app_sessions_expiry_idx").on(table.expiresAt)],
);

export const adminUsersTable = pgTable(
  "web2app_admin_users",
  {
    id: serial("id").primaryKey(),
    username: varchar("username", { length: 100 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    totpSecretEncrypted: text("totp_secret_encrypted"),
    totpPendingSecretEncrypted: text("totp_pending_secret_encrypted"),
    totpPendingExpiresAt: timestamp("totp_pending_expires_at", {
      withTimezone: true,
    }),
    totpLastCounter: integer("totp_last_counter"),
    totpRecoveryCodeHashes: text("totp_recovery_code_hashes")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("web2app_admin_users_username_uidx").on(table.username)],
);

export const adminSessionsTable = pgTable(
  "web2app_admin_sessions",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    adminUserId: integer("admin_user_id")
      .notNull()
      .references(() => adminUsersTable.id, { onDelete: "cascade" }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("web2app_admin_sessions_expiry_idx").on(table.expiresAt)],
);

export const paymentMethodsTable = pgTable(
  "web2app_payment_methods",
  {
    id: serial("id").primaryKey(),
    currencyName: varchar("currency_name", { length: 50 }).notNull(),
    extraDetails: varchar("extra_details", { length: 255 }),
    qrObjectKey: text("qr_object_key"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("web2app_payment_methods_active_idx").on(table.isActive)],
);

export const contactSettingsTable = pgTable(
  "web2app_contact_settings",
  {
    id: serial("id").primaryKey(),
    category: varchar("category", { length: 32 }).notNull(),
    labelName: varchar("label_name", { length: 100 }).notNull(),
    phoneNumber: varchar("phone_number", { length: 50 }).notNull(),
    messageTemplate: text("message_template").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("web2app_contact_settings_category_idx").on(table.category, table.isActive)],
);

export const siteSettingsTable = pgTable("web2app_site_settings", {
  id: integer("id").primaryKey().default(1),
  demoVideoTitle: varchar("demo_video_title", { length: 120 })
    .notNull()
    .default("How to Create & Download Your App"),
  demoVideoUrl: text("demo_video_url"),
  googleTagId: varchar("google_tag_id", { length: 32 }),
  playStoreOfferUsd: numeric("play_store_offer_usd", { precision: 10, scale: 2 })
    .notNull()
    .default("0.00"),
  downloadFeeRequired: boolean("download_fee_required").notNull().default(false),
  appRequestLimitEnabled: boolean("app_request_limit_enabled")
    .notNull()
    .default(true),
  appRequestLimitHours: integer("app_request_limit_hours").notNull().default(12),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adUnitsTable = pgTable(
  "web2app_ad_units",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    placement: varchar("placement", { length: 24 }).notNull(),
    clientId: varchar("client_id", { length: 24 }).notNull(),
    slotId: varchar("slot_id", { length: 20 }).notNull(),
    format: varchar("format", { length: 20 }).notNull().default("auto"),
    responsive: boolean("responsive").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("web2app_ad_units_active_placement_idx").on(table.isActive, table.placement),
  ],
);

export const captchaChallengesTable = pgTable(
  "web2app_captcha_challenges",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    answerHash: varchar("answer_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [index("web2app_captcha_expiry_idx").on(table.expiresAt)],
);

export const uploadTicketsTable = pgTable(
  "web2app_upload_tickets",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    objectKey: text("object_key").notNull(),
    contentType: varchar("content_type", { length: 64 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    purpose: varchar("purpose", { length: 24 }).notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("web2app_upload_tickets_expiry_idx").on(table.expiresAt)],
);

export const visitorAnalyticsTable = pgTable(
  "web2app_visitor_analytics",
  {
    id: serial("id").primaryKey(),
    ipHash: varchar("ip_hash", { length: 64 }).notNull(),
    userAgent: varchar("user_agent", { length: 512 }).notNull().default(""),
    isReturning: boolean("is_returning").notNull().default(false),
    visitedAt: timestamp("visited_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("web2app_visitors_visited_idx").on(table.visitedAt),
    index("web2app_visitors_hash_visited_idx").on(table.ipHash, table.visitedAt),
  ],
);

// Small, anonymous daily totals used for public trust metrics. No customer
// identifiers or request details are stored in this table.
export const publicDailyMetricsTable = pgTable("web2app_public_daily_metrics", {
  day: date("day", { mode: "string" }).primaryKey(),
  appRequests: integer("app_requests").notNull().default(0),
  successfulBuilds: integer("successful_builds").notNull().default(0),
  apkDownloads: integer("apk_downloads").notNull().default(0),
  playStoreZipDownloads: integer("play_store_zip_downloads").notNull().default(0),
});

export const contactClicksTable = pgTable(
  "web2app_contact_clicks",
  {
    id: serial("id").primaryKey(),
    category: varchar("category", { length: 32 }).notNull(),
    ipHash: varchar("ip_hash", { length: 64 }).notNull(),
    clickedAt: timestamp("clicked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("web2app_contact_clicks_category_date_idx").on(table.category, table.clickedAt),
    index("web2app_contact_clicks_ip_date_idx").on(table.ipHash, table.clickedAt),
  ],
);

export const rateLimitsTable = pgTable(
  "web2app_rate_limits",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
    attempts: integer("attempts").notNull().default(0),
    blockedUntil: timestamp("blocked_until", { withTimezone: true }),
  },
  (table) => [index("web2app_rate_limit_block_idx").on(table.blockedUntil)],
);
