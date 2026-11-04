import assert from "node:assert/strict";
import test from "node:test";
import { formatRequestSequenceId } from "../dist/request-id-format.mjs";

const blockSize = 999_999n;

test("request sequence IDs expand from numeric to uppercase and lowercase prefixes", () => {
  assert.equal(formatRequestSequenceId(1n), "1");
  assert.equal(formatRequestSequenceId(blockSize), "999999");
  assert.equal(formatRequestSequenceId(blockSize + 1n), "A1");
  assert.equal(formatRequestSequenceId(blockSize * 2n), "A999999");
  assert.equal(formatRequestSequenceId(blockSize * 2n + 1n), "B1");
  assert.equal(formatRequestSequenceId(blockSize * 27n + 1n), "a1");
  assert.equal(formatRequestSequenceId(blockSize * 53n + 1n), "AA1");
});

test("request sequence IDs support counters larger than JavaScript safe integers", () => {
  const id = formatRequestSequenceId(10n ** 80n);
  assert.match(id, /^[A-Za-z]+[1-9]\d{0,5}$/);
});
