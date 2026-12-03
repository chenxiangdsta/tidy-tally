// Run: node --test statement-breakdown/
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRequest, maskDigits, checkAnswer } from "./validate.js";

const line = (id, text = "KOPI CORNER", amount = 4.8) => ({ id, text, amount });
const ok = (lines) => ({ lines });

test("accepts a valid request", () => {
  assert.equal(checkRequest(ok([line(0), line(1, "GRAB", 12.05), line(2, "", 0.01)])), null);
});

test("rejects bodies that are not { lines: [...] }", () => {
  for (const body of [null, [], "x", 5, {}, { lines: "x" }, { lines: [] }, { lines: [line(0)], date: "2026-11-01" }]) {
    assert.equal(checkRequest(body), "bad_request", JSON.stringify(body));
  }
});

test("rejects more than 500 lines as too_large", () => {
  const lines = Array.from({ length: 501 }, (_, i) => line(i));
  assert.equal(checkRequest(ok(lines)), "too_large");
  assert.equal(checkRequest(ok(lines.slice(0, 500))), null);
});

test("rejects unknown or missing line fields, so dates and balances cannot leak", () => {
  assert.equal(checkRequest(ok([{ ...line(0), date: "2026-11-01" }])), "bad_request");
  assert.equal(checkRequest(ok([{ ...line(0), balance: 900 }])), "bad_request");
  assert.equal(checkRequest(ok([{ id: 0, text: "X" }])), "bad_request");
});

test("ids must be exactly 0..n-1 in order", () => {
  assert.equal(checkRequest(ok([line(1)])), "bad_request");
  assert.equal(checkRequest(ok([line(0), line(0)])), "bad_request");
  assert.equal(checkRequest(ok([line(0), line(2)])), "bad_request");
  assert.equal(checkRequest(ok([line("0")])), "bad_request");
});

test("text must be a string of at most 200 characters", () => {
  assert.equal(checkRequest(ok([line(0, "x".repeat(200))])), null);
  assert.equal(checkRequest(ok([line(0, "x".repeat(201))])), "bad_request");
  assert.equal(checkRequest(ok([line(0, 123)])), "bad_request");
});

test("amount must be positive, finite and at most 2 decimals", () => {
  for (const amount of [0, -4.8, 4.801, Infinity, NaN, "4.80", null]) {
    assert.equal(checkRequest(ok([line(0, "X", amount)])), "bad_request", String(amount));
  }
  for (const amount of [0.1, 0.29, 4.8, 1234567.89]) {
    assert.equal(checkRequest(ok([line(0, "X", amount)])), null, String(amount));
  }
});

test("maskDigits hides runs of six or more digits only", () => {
  assert.equal(maskDigits("TRANSFER 1234567890 J TAN"), "TRANSFER ########## J TAN");
  assert.equal(maskDigits("SHOP 12345 #7731"), "SHOP 12345 #7731");
  assert.equal(maskDigits("BUS/MRT ######"), "BUS/MRT ######");
});

// ---- checkAnswer (task A3) ----
const L = (n) => Array.from({ length: n }, (_, i) => ({ id: i, text: `M${i}`, amount: 1 }));
const ans = (categories, pairs) => ({ categories, assignments: pairs.map(([id, category]) => ({ id, category })) });
const cats = (r) => r.assignments.map((a) => a.category);

test("checkAnswer passes a good answer through", () => {
  const r = checkAnswer(L(4), ans(["Dining", "Transport"], [[0, "Dining"], [1, "Dining"], [2, "Transport"], [3, "Transport"]]));
  assert.deepEqual(r.categories, ["Dining", "Transport"]);
  assert.deepEqual(cats(r), ["Dining", "Dining", "Transport", "Transport"]);
});

test("checkAnswer fails only on wrong shape or more than 10 categories", () => {
  for (const bad of [null, "x", [], {}, { categories: [] }, { assignments: [] }, { categories: "x", assignments: [] }]) {
    assert.equal(checkAnswer(L(2), bad), "model_failed", JSON.stringify(bad));
  }
  const eleven = Array.from({ length: 11 }, (_, i) => `C${i}`);
  assert.equal(checkAnswer(L(2), ans(eleven, [])), "model_failed");
  assert.notEqual(checkAnswer(L(2), ans(eleven.slice(0, 10), [])), "model_failed");
});

test("checkAnswer accepts zero categories: everything in Others", () => {
  const r = checkAnswer(L(3), ans([], []));
  assert.deepEqual(r.categories, []);
  assert.deepEqual(cats(r), ["Others", "Others", "Others"]);
});

test("missing, repeated, invented and unknown-category ids", () => {
  const r = checkAnswer(L(6), ans(["Dining"], [
    [0, "Dining"], [1, "Dining"], [5, "Dining"], // good
    [2, "Dining"], [2, "Dining"], // repeated -> Others
    [3, "Groceries"], // unknown category -> Others
    [99, "Dining"], ["0", "Dining"], // invented ids, ignored
    // id 4 missing -> Others
  ]));
  assert.deepEqual(cats(r), ["Dining", "Dining", "Others", "Others", "Others", "Dining"]);
  assert.equal(r.assignments.length, 6);
});

test("categories with fewer than 2 lines fold into Others, and unused ones are dropped", () => {
  const r = checkAnswer(L(4), ans(["Dining", "Travel", "Health"], [[0, "Dining"], [1, "Dining"], [2, "Travel"], [3, "Others"]]));
  assert.deepEqual(r.categories, ["Dining"]);
  assert.deepEqual(cats(r), ["Dining", "Dining", "Others", "Others"]);
});

test("names are trimmed, capped at 30 chars, case-merged, and 'others' is never listed", () => {
  const long = "A very long category name that goes on";
  const r = checkAnswer(L(6), ans(["  Dining ", "dining", "OTHERS", long], [
    [0, "dining"], [1, " DINING"], [2, long], [3, long], [4, "others"], [5, "Others"],
  ]));
  assert.deepEqual(r.categories, ["Dining", long.slice(0, 30).trim()]);
  assert.deepEqual(cats(r), ["Dining", "Dining", long.slice(0, 30).trim(), long.slice(0, 30).trim(), "Others", "Others"]);
});

test("maskDigits hides digit groups joined by single spaces or hyphens (6+ digits total)", () => {
  assert.equal(maskDigits("CARD 4111 1111 1111 1111"), "CARD #### #### #### ####");
  assert.equal(maskDigits("ACCT 123-456-789"), "ACCT ###-###-###");
  assert.equal(maskDigits("PAYNOW 9123 4567"), "PAYNOW #### ####");
  // short groups that stay under six digits, or are split by a double space, are left alone
  assert.equal(maskDigits("UNIT 12-34 BLK 5"), "UNIT 12-34 BLK 5");
  assert.equal(maskDigits("REF 123  456"), "REF 123  456");
});
