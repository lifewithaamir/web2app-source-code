import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL?.trim();
const TEST_SECRET = "isolated-request-pin-registry-test-secret";
const requireDbDependency = createRequire(
  new URL("../../../lib/db/package.json", import.meta.url),
);

test(
  "request PIN registry persists phase reservations and preserves legacy PIN validation",
  {
    skip:
      !TEST_DATABASE_URL &&
      "Set TEST_DATABASE_URL to an isolated disposable PostgreSQL database.",
  },
  async () => {
    process.env.SESSION_SECRET = TEST_SECRET;
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    const { Pool } = requireDbDependency("pg");
    const pool = new Pool({
      connectionString: TEST_DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 1,
    });
    const { newRequestPin, REQUEST_PIN_PHASES, reserveUniqueRequestPin } =
      await import("../dist/request-pin-generation.mjs");
    const { requestPinHash } = await import("../dist/play-store-signing-vault.mjs");
    const generatedApiSource = await readFile(
      new URL("../../../lib/api-zod/src/generated/api.ts", import.meta.url),
      "utf8",
    );
    const schema = `pin_registry_test_${randomUUID().replaceAll("-", "")}`;
    const qualified = (table) => `"${schema}"."${table}"`;

    try {
      await pool.query(`CREATE SCHEMA "${schema}"`);
      await pool.query(
        `CREATE TABLE ${qualified("pin_registry")} (
           pin_hash text PRIMARY KEY
         )`,
      );
      await pool.query(
        `CREATE TABLE ${qualified("pin_generator")} (
           id integer PRIMARY KEY,
           phase text NOT NULL
         )`,
      );
      await pool.query(
        `CREATE TABLE ${qualified("app_requests")} (
           pin varchar(12) PRIMARY KEY
         )`,
      );
      await pool.query(
        `INSERT INTO ${qualified("pin_generator")} (id, phase) VALUES (1, 'digits')`,
      );

      const reservePin = async (pin) => {
        const hash = requestPinHash(pin);
        const result = await pool.query(
          `INSERT INTO ${qualified("pin_registry")} (pin_hash)
           VALUES ($1)
           ON CONFLICT DO NOTHING
           RETURNING pin_hash`,
          [hash],
        );
        if (result.rowCount !== 1) return undefined;
        await pool.query(
          `INSERT INTO ${qualified("app_requests")} (pin) VALUES ($1)`,
          [pin],
        );
        return { pin, hash };
      };

      const phaseExpressions = {
        digits: /^\d{6}$/,
        uppercase: /^(?=.*[A-Z])[A-Z0-9]{6}$/,
        mixed: /^(?=.*[a-z])[A-Za-z0-9]{6}$/,
        symbols: /^(?=.*[_~-])[A-Za-z0-9_~-]{6}$/,
      };
      const issued = [];

      for (const phase of REQUEST_PIN_PHASES) {
        await pool.query(
          `UPDATE ${qualified("pin_generator")} SET phase = $1 WHERE id = 1`,
          [phase],
        );
        const result = await reserveUniqueRequestPin({
          initialPhase: phase,
          reserveCandidate: reservePin,
          advancePhase: async () => undefined,
        });
        assert.ok(result, `${phase} phase should reserve a PIN`);
        assert.match(result.pin, phaseExpressions[phase]);
        assert.equal(
          (await pool.query(
            `SELECT pin_hash FROM ${qualified("pin_registry")} WHERE pin_hash = $1`,
            [result.hash],
          )).rowCount,
          1,
          "the keyed reservation should persist in PostgreSQL",
        );
        assert.equal(
          (await pool.query(
            `INSERT INTO ${qualified("pin_registry")} (pin_hash)
             VALUES ($1)
             ON CONFLICT DO NOTHING
             RETURNING pin_hash`,
            [result.hash],
          )).rowCount,
          0,
          "the database must reject a second reservation for the same PIN",
        );
        issued.push(result);
      }

      const [deletedRequest] = issued;
      await pool.query(
        `DELETE FROM ${qualified("app_requests")} WHERE pin = $1`,
        [deletedRequest.pin],
      );
      assert.equal(
        (await pool.query(
          `SELECT pin_hash FROM ${qualified("pin_registry")} WHERE pin_hash = $1`,
          [deletedRequest.hash],
        )).rowCount,
        1,
        "deleting an app request must not release its permanent PIN reservation",
      );

      const alreadyReservedPin = "111111";
      const alreadyReservedHash = requestPinHash(alreadyReservedPin);
      await pool.query(
        `INSERT INTO ${qualified("pin_registry")} (pin_hash) VALUES ($1)`,
        [alreadyReservedHash],
      );
      const collisionResult = await reserveUniqueRequestPin({
        initialPhase: "digits",
        attemptsPerPhase: 1,
        makeCandidate: (phase) =>
          phase === "digits" ? alreadyReservedPin : "A00001",
        reserveCandidate: reservePin,
        advancePhase: async (phase) => {
          const index = REQUEST_PIN_PHASES.indexOf(phase);
          const nextPhase = REQUEST_PIN_PHASES[index + 1];
          if (nextPhase) {
            await pool.query(
              `UPDATE ${qualified("pin_generator")} SET phase = $1 WHERE id = 1`,
              [nextPhase],
            );
          }
        },
      });
      assert.equal(collisionResult?.pin, "A00001");
      assert.equal(
        (await pool.query(
          `SELECT phase FROM ${qualified("pin_generator")} WHERE id = 1`,
        )).rows[0].phase,
        "uppercase",
        "a full collision attempt should persist the next PIN phase",
      );

      const simultaneousPins = await Promise.all(
        Array.from({ length: 12 }, (_, workerIndex) => {
          let candidateNumber = 0;
          return reserveUniqueRequestPin({
            initialPhase: "digits",
            attemptsPerPhase: 10,
            makeCandidate: () => {
              candidateNumber += 1;
              if (candidateNumber === 1) return "777777";
              return String(100000 + workerIndex * 100 + candidateNumber);
            },
            reserveCandidate: reservePin,
            advancePhase: async () => undefined,
          });
        }),
      );
      const simultaneousPinValues = simultaneousPins.map((result) => result?.pin);
      assert.equal(
        new Set(simultaneousPinValues).size,
        simultaneousPins.length,
        "simultaneous requests must never receive the same PIN",
      );
      assert.ok(
        simultaneousPinValues.every((pin) => pin && /^\d{6}$/.test(pin)),
        "each simultaneous request should receive a six-character customer PIN",
      );
      assert.equal(
        (
          await pool.query(
            `SELECT pin FROM ${qualified("app_requests")} WHERE pin = ANY($1::text[])`,
            [simultaneousPinValues],
          )
        ).rowCount,
        simultaneousPins.length,
        "every simultaneous PIN should have a distinct saved request and reservation",
      );

      const pinPatternSource = generatedApiSource.match(
        /accessAppStatusBodyPinRegExp = new RegExp\('([^']+)'\)/,
      );
      assert.ok(pinPatternSource, "the generated API schema should define PIN validation");
      const pinPattern = new RegExp(pinPatternSource[1]);
      assert.equal(pinPattern.test("LEGACY123456"), true);
      assert.equal(pinPattern.test("A1b2~-"), true);
      assert.equal(pinPattern.test("ABC123DEF4567"), false);
    } finally {
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
      await pool.end();
    }
  },
);
