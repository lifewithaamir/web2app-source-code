import assert from "node:assert/strict";
import test from "node:test";

import { shouldSyncExternalDatabaseSchema } from "../src/lib/database-bootstrap-policy.ts";
import {
  getDrizzleDatabaseCredentials,
  getPoolConnectionOptions,
} from "../../../lib/db/src/connection-config.ts";

test("uses Replit's publish flow for Replit-managed databases", () => {
  assert.equal(
    shouldSyncExternalDatabaseSchema({
      REPL_ID: "replit-id",
      DATABASE_URL: "postgresql://user:pass@managed-db.example/app",
      PGHOST: "managed-db.example",
      PGDATABASE: "app",
    }),
    false,
  );
  assert.equal(
    shouldSyncExternalDatabaseSchema({
      REPLIT_ENVIRONMENT: "production",
      DATABASE_URL: "postgresql://user:pass@managed-db.example/app",
      PGHOST: "managed-db.example",
      PGDATABASE: "app",
    }),
    false,
  );
});

test("automatically checks schema when a Replit-hosted app selects another database", () => {
  assert.equal(
    shouldSyncExternalDatabaseSchema({
      REPL_ID: "replit-id",
      DATABASE_URL: "postgresql://user:pass@external-db.example/cloud",
      PGHOST: "managed-db.example",
      PGDATABASE: "app",
    }),
    true,
  );
});

test("automatically checks schema for an external PostgreSQL host", () => {
  assert.equal(
    shouldSyncExternalDatabaseSchema({
      DATABASE_URL: "postgresql://example",
    }),
    true,
  );
});

test("trusts custom PostgreSQL certificates without disabling verification", () => {
  const env = {
    DATABASE_URL:
      "postgresql://buyer:sample-password@db.example.test/web2app?sslmode=require&application_name=web2app",
    DATABASE_SSL_CA: "-----BEGIN CERTIFICATE-----\\nTEST\\n-----END CERTIFICATE-----",
  };

  const poolOptions = getPoolConnectionOptions(env);
  const connectionUrl = new URL(poolOptions.connectionString);
  assert.equal(connectionUrl.searchParams.has("sslmode"), false);
  assert.equal(connectionUrl.searchParams.get("application_name"), "web2app");
  assert.equal(poolOptions.ssl?.rejectUnauthorized, true);
  assert.equal(
    poolOptions.ssl?.ca,
    "-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----",
  );

  const drizzleCredentials = getDrizzleDatabaseCredentials(env);
  assert.equal("url" in drizzleCredentials, false);
  if ("url" in drizzleCredentials) return;
  assert.equal(drizzleCredentials.host, "db.example.test");
  assert.equal(drizzleCredentials.database, "web2app");
  assert.equal(drizzleCredentials.ssl.rejectUnauthorized, true);
});
