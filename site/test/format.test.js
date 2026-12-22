import assert from "node:assert/strict";
import test from "node:test";

import { points, rate, rateOf, signed } from "../src/lib/format.js";

test("m/m has two decimals, other rates one; nothing rounds to a signed zero", () => {
  assert.equal(rateOf("mm", 0.254), "0.25");
  assert.equal(rateOf(1, 0.254), "0.25");
  assert.equal(rateOf("yy", 0.254), "0.3");
  assert.equal(rateOf("mm", -0.004), "0.00");
  assert.equal(rate(-0.04), "0.0");
  assert.equal(rate(-0.05001), "−0.1");
  assert.equal(signed(-0.004), "0.00");
  assert.equal(signed(0.004), "0.00");
  assert.equal(signed(0.006), "+0.01");
  assert.equal(signed(-0.0004, 3), "0.000");
  assert.equal(points(-0.004, true), "0.00");
  assert.equal(rate(null), "–");
});

test("one rounding, half up on the value's decimal digits: exact halves go up, noise does not matter", () => {
  assert.equal(rate(0.15000000000000568), "0.2");
  assert.equal(rate(0.15), "0.2");
  assert.equal(rate(32.24999999999998), "32.3");
  assert.equal(rate(4.4453), "4.4");
  assert.equal(rate(2.6455), "2.6");
  assert.equal(rate(4.44999), "4.4");
  assert.equal(rate(-0.05), "−0.1");
  assert.equal(rate(0.125, 2), "0.13");
  assert.equal(rate(99.95), "100.0");
  assert.equal(signed(-0.0049, 2), "0.00");
});
