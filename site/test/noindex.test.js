import assert from "node:assert/strict";
import test from "node:test";

import { noindex, pageSetting } from "../src/lib/data.js";

test("one setting controls the noindex tag, and it is on for the quiet launch", () => {
  assert.equal(pageSetting("noindex"), "true");
  assert.equal(noindex(), true);
  assert.equal(pageSetting("domain"), "");
});
