const REQUEST_SEQUENCE_BLOCK_SIZE = 999_999n;
const REQUEST_SEQUENCE_PREFIX_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function requestSequencePrefix(prefixIndex: bigint): string {
  let value = prefixIndex + 1n;
  let prefix = "";
  const alphabetLength = BigInt(REQUEST_SEQUENCE_PREFIX_ALPHABET.length);

  while (value > 0n) {
    value -= 1n;
    prefix =
      REQUEST_SEQUENCE_PREFIX_ALPHABET[Number(value % alphabetLength)] + prefix;
    value /= alphabetLength;
  }
  return prefix;
}

export function formatRequestSequenceId(sequence: bigint): string {
  if (sequence < 1n) {
    throw new Error("Request sequence IDs must be positive.");
  }
  if (sequence <= REQUEST_SEQUENCE_BLOCK_SIZE) {
    return sequence.toString();
  }

  const prefixedSequence = sequence - REQUEST_SEQUENCE_BLOCK_SIZE - 1n;
  const prefixIndex = prefixedSequence / REQUEST_SEQUENCE_BLOCK_SIZE;
  const suffix = (prefixedSequence % REQUEST_SEQUENCE_BLOCK_SIZE) + 1n;
  return `${requestSequencePrefix(prefixIndex)}${suffix}`;
}
