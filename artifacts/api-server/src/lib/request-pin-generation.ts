import { randomInt } from "node:crypto";

export const REQUEST_PIN_LENGTH = 6;
export const REQUEST_PIN_ATTEMPTS_PER_PHASE = 512;
export const REQUEST_PIN_PHASES = ["digits", "uppercase", "mixed", "symbols"] as const;
export type RequestPinPhase = (typeof REQUEST_PIN_PHASES)[number];

const REQUEST_PIN_DIGITS = "0123456789";
const REQUEST_PIN_UPPERCASE = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const REQUEST_PIN_MIXED = `${REQUEST_PIN_UPPERCASE}abcdefghijklmnopqrstuvwxyz`;
const REQUEST_PIN_SYMBOLS = `${REQUEST_PIN_MIXED}_-~`;

type RandomInteger = (min: number, max: number) => number;

export function newRequestPin(
  phase: RequestPinPhase,
  nextInteger: RandomInteger = randomInt,
): string {
  const alphabet =
    phase === "digits"
      ? REQUEST_PIN_DIGITS
      : phase === "uppercase"
        ? REQUEST_PIN_UPPERCASE
        : phase === "mixed"
          ? REQUEST_PIN_MIXED
          : REQUEST_PIN_SYMBOLS;

  for (;;) {
    const pin = Array.from(
      { length: REQUEST_PIN_LENGTH },
      () => alphabet[nextInteger(0, alphabet.length)],
    ).join("");
    if (
      phase === "digits" ||
      (phase === "uppercase" && /[A-Z]/.test(pin)) ||
      (phase === "mixed" && /[a-z]/.test(pin)) ||
      (phase === "symbols" && /[_~-]/.test(pin))
    ) {
      return pin;
    }
  }
}

export async function reserveUniqueRequestPin<T>({
  initialPhase,
  attemptsPerPhase = REQUEST_PIN_ATTEMPTS_PER_PHASE,
  makeCandidate = newRequestPin,
  reserveCandidate,
  advancePhase,
}: {
  initialPhase: RequestPinPhase;
  attemptsPerPhase?: number;
  makeCandidate?: (phase: RequestPinPhase) => string;
  reserveCandidate: (pin: string) => Promise<T | undefined>;
  advancePhase: (phase: RequestPinPhase) => Promise<void>;
}): Promise<T | undefined> {
  const initialPhaseIndex = REQUEST_PIN_PHASES.indexOf(initialPhase);
  if (initialPhaseIndex < 0) {
    throw new Error("The request PIN generator phase is invalid.");
  }

  for (
    let phaseIndex = initialPhaseIndex;
    phaseIndex < REQUEST_PIN_PHASES.length;
    phaseIndex += 1
  ) {
    const phase = REQUEST_PIN_PHASES[phaseIndex];
    for (let attempt = 0; attempt < attemptsPerPhase; attempt += 1) {
      const result = await reserveCandidate(makeCandidate(phase));
      if (result !== undefined) return result;
    }
    await advancePhase(phase);
  }
  return undefined;
}
