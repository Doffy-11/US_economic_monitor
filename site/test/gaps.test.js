import assert from "node:assert/strict";
import test from "node:test";
import { dashNote, missingNote, rowNote } from "../src/lib/gaps.js";
import { credits } from "../src/lib/expect-view.js";

const OWN = "not available because of the federal government shutdown";
const NEEDS = `requires data for Oct 2025, which are ${OWN}`;
const CAUSE = "because data for October 2025 were not collected during the federal government shutdown.";

test("latest figures: a full sentence names what is missing, once, and is empty when nothing is", () => {
  const cpi = { noun: "the CPI", key: "yy", missing: [{ month: "2026-10", why: NEEDS }] };
  const openings = {
    noun: "openings per unemployed person",
    key: "lv",
    missing: [{ month: "2025-10", why: OWN }],
  };
  assert.equal(
    missingNote([cpi, cpi, openings]),
    ` Changes in the CPI over the 12 months to October 2026, and openings per unemployed person for October 2025, are not available ${CAUSE}`,
  );
  assert.equal(
    missingNote([openings]),
    ` Openings per unemployed person for October 2025 are not available ${CAUSE}`,
  );
  assert.equal(
    missingNote([{ noun: "real retail sales", key: "d1", missing: [{ month: "2025-11", why: NEEDS }] }]),
    ` The change in real retail sales for November 2025 is not available ${CAUSE}`,
  );
  assert.equal(
    missingNote([
      { noun: "saving rate", key: "lv", missing: [{ month: "2026-11", why: "not yet released" }] },
    ]),
    " Saving rate for November 2026 is not yet released.",
  );
  assert.equal(missingNote([{ ...cpi, missing: [] }]), "");
});

test("Compare: one sentence for the dashes, which names the shutdown only where most come from it", () => {
  assert.equal(dashNote([]), "");
  assert.equal(
    dashNote([
      [OWN, "2025-10"],
      [NEEDS, "2026-10"],
      ["not yet released", "2026-12"],
    ]),
    `A dash marks a value that is not available, in most cases ${CAUSE} Select a measure for the reason.`,
  );
  assert.equal(
    dashNote([["not yet released", "2026-12"]]),
    "A dash marks a value that is not available. Select a measure for the reason.",
  );
});

test("Compare: the panel gives the reason for each dash of its row", () => {
  assert.equal(rowNote([]), "");
  assert.equal(
    rowNote([{ why: NEEDS, month: "2026-10", what: "y/y" }]),
    `The y/y for Oct 2026 is not available ${CAUSE}`,
  );
  assert.equal(
    rowNote([
      { why: OWN, month: "2025-10", what: null },
      { why: NEEDS, month: "2025-11", what: null },
    ]),
    `The values for Oct 2025 and Nov 2025 are not available ${CAUSE}`,
  );
  assert.equal(
    rowNote([{ why: "quarterly series, with no m/m", month: "2026-09", what: "m/m" }], true),
    "The m/m for Q3 2026 is not available because the series is quarterly and has no m/m.",
  );
  assert.equal(
    rowNote(
      [{ why: "quarterly series, dated to the last month of the quarter", month: "2026-10", what: null }],
      true,
    ),
    "The values for the other months are not available because the series is quarterly and dated to the last month of the quarter.",
  );
  assert.equal(
    rowNote([{ why: OWN, month: "2025-12", what: null }], true),
    "The value for Q4 2025 is not available because of the federal government shutdown.",
  );
  assert.equal(
    rowNote([
      {
        why: "not available because data were not published as a result of the federal government shutdown",
        month: "2025-10",
        what: null,
      },
    ]),
    "The value for Oct 2025 is not available because data for October 2025 were not published as a result of the federal government shutdown.",
  );
});

test("sources: each publisher's credit word for word, its name given once", () => {
  const s = (name, credit, page = "p") => ({ name, credit, page, retrieved: "1 Jan 2027", stale: false });
  const text = (list) => credits(list).map((parts) => parts.map((p) => p.text).join(""));
  assert.deepEqual(text([s("Bank of X, Survey A", "Bank of X, Survey A (SA), https://doi.org/1.")]), [
    "Bank of X, Survey A (SA), https://doi.org/1. Retrieved 1 Jan 2027.",
  ]);
  assert.deepEqual(
    text([s("Board, Series A", "Board of Governors."), s("Board, Series B", "Board of Governors.", "q")]),
    ["Board of Governors, Series A; Series B. Retrieved 1 Jan 2027."],
  );
  assert.deepEqual(
    credits([
      s("Bank, Survey A", "Survey A and Survey B. © Bank."),
      s("Bank, Survey B", "Survey A and Survey B. © Bank.", "q"),
    ])[0]
      .filter((p) => p.href)
      .map((p) => p.href),
    ["p", "q"],
  );
});
