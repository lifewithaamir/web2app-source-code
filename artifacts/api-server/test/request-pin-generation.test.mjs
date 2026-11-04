import assert from "node:assert/strict";
import { test } from "node:test";
import {
  newRequestPin,
  reserveUniqueRequestPin,
} from "../dist/request-pin-generation.mjs";

test("request PIN candidates honor each six-character phase alphabet", () => {
  const cases = [
    { phase: "digits", expression: /^\d{6}$/ },
    { phase: "uppercase", expression: /^(?=.*[A-Z])[A-Z0-9]{6}$/ },
    { phase: "mixed", expression: /^(?=.*[a-z])[A-Za-z0-9]{6}$/ },
    { phase: "symbols", expression: /^(?=.*[_~-])[A-Za-z0-9_~-]{6}$/ },
  ];

  for (const { phase, expression } of cases) {
    for (let index = 0; index < 50; index += 1) {
      assert.match(newRequestPin(phase), expression, `${phase} PIN should match its alphabet`);
    }
  }
});

test("unique reservation advances to the next PIN phase after collisions", async () => {
  const advanceCalls = [];
  const candidateCalls = [];
  const reserved = await reserveUniqueRequestPin({
    initialPhase: "digits",
    attemptsPerPhase: 2,
    makeCandidate: (phase) => {
      candidateCalls.push(phase);
      return `${phase}-${candidateCalls.length}`;
    },
    reserveCandidate: async (candidate) =>
      candidate.startsWith("uppercase-")
        ? { pin: candidate }
        : undefined,
    advancePhase: async (phase) => {
      advanceCalls.push(phase);
    },
  });

  assert.deepEqual(candidateCalls, ["digits", "digits", "uppercase"]);
  assert.deepEqual(advanceCalls, ["digits"]);
  assert.deepEqual(reserved, { pin: "uppercase-3" });
});

test("unique reservation stops cleanly when all PIN alphabets are exhausted", async () => {
  const advanceCalls = [];
  const reserved = await reserveUniqueRequestPin({
    initialPhase: "mixed",
    attemptsPerPhase: 1,
    makeCandidate: (phase) => phase,
    reserveCandidate: async () => undefined,
    advancePhase: async (phase) => {
      advanceCalls.push(phase);
    },
  });

  assert.equal(reserved, undefined);
  assert.deepEqual(advanceCalls, ["mixed", "symbols"]);
});
