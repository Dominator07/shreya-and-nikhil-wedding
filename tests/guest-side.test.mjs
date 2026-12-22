import test from "node:test";
import assert from "node:assert/strict";
import { parseGuestSide } from "../lib/guest-side.ts";

test("accepts only the three guest sides, ignoring case and whitespace", () => {
  for (const side of ["bride", "groom", "artist"]) {
    assert.equal(parseGuestSide(`  ${side.toUpperCase()}  `), side);
  }
  assert.equal(parseGuestSide(""), null);
  assert.equal(parseGuestSide("unknown"), null);
});
