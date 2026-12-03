// B3 tests for the pure parts of render.js (no DOM). Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { money, formatDay, formatRange, formatShare, shareTenths, summarise, resultsAnnouncement } from "../render.js";

const line = (id, cents, date = "2026-11-02", text = `SHOP ${id}`) => ({ id, date, text, cents });
const answer = (pairs) => ({
  categories: [...new Set(pairs.map(([, c]) => c))].filter((c) => c !== "Others"),
  assignments: pairs.map(([id, category]) => ({ id, category })),
});

// ---------- formatting ----------

test("money: dollars with thousands separators and two decimals", () => {
  assert.equal(money(461460), "$4,614.60");
  assert.equal(money(5), "$0.05");
  assert.equal(money(0), "$0.00");
});

test("formatDay and formatRange", () => {
  assert.equal(formatDay("2026-11-04"), "04 Nov");
  assert.equal(formatRange("2026-11-01", "2026-11-30"), "1 Nov 2026 – 30 Nov 2026");
  assert.equal(formatRange("2026-11-05", "2026-11-05"), "5 Nov 2026");
});

test("formatShare: tenths of a percent to one decimal", () => {
  assert.equal(formatShare(265), "26.5%");
  assert.equal(formatShare(130), "13.0%");
  assert.equal(formatShare(1000), "100.0%");
});

// ---------- shares ----------

test("shareTenths: the design mockup's figures come out as shown and add to 100.0", () => {
  const cents = [61240, 54010, 40280, 30125, 28890, 16915];
  const t = shareTenths(cents, 231460);
  assert.deepEqual(t, [265, 233, 174, 130, 125, 73]);
  assert.equal(t.reduce((a, b) => a + b, 0), 1000);
});

test("shareTenths: three equal thirds still add to exactly 100.0", () => {
  const t = shareTenths([100, 100, 100], 300);
  assert.equal(t.reduce((a, b) => a + b, 0), 1000);
  assert.deepEqual([...t].sort(), [333, 333, 334]);
});

test("shareTenths: always adds to 1000 on awkward data", () => {
  for (const cents of [[1, 1, 1, 1, 1, 1, 1], [7, 11, 13, 17, 19], [99999, 1], [1]]) {
    const total = cents.reduce((a, b) => a + b, 0);
    assert.equal(shareTenths(cents, total).reduce((a, b) => a + b, 0), 1000, JSON.stringify(cents));
  }
});

// ---------- screen-reader summary ----------

test("resultsAnnouncement: one plain sentence group for the live region", () => {
  const two = lines.slice(0, 3);
  const s = summarise(two, answer([[0, "Dining"], [1, "Dining"], [2, "Others"]]));
  assert.equal(
    resultsAnnouncement(s),
    "Results ready. $19.47 spent across 1 category and Others. 3 lines, matches your statement.",
  );
  const all = summarise(two, answer([[0, "A"], [1, "B"], [2, "A"]]));
  assert.equal(
    resultsAnnouncement(all),
    "Results ready. $19.47 spent across 2 categories. 3 lines, matches your statement.",
  );
  const onlyOthers = summarise(two, answer([[0, "Others"], [1, "Others"], [2, "Others"]]));
  assert.match(resultsAnnouncement(onlyOthers), /all in Others/);
});

// ---------- summarise ----------

const lines = [line(0, 480), line(1, 1250), line(2, 217), line(3, 1460), line(4, 520)];

test("summarise: groups, sums from parsed cents, sorts by amount, Others kept apart", () => {
  const s = summarise(lines, answer([[0, "Dining"], [1, "Dining"], [2, "Transport"], [3, "Transport"], [4, "Others"]]));
  assert.equal(s.matches, true);
  assert.equal(s.count, 5);
  assert.equal(s.totalCents, 3927);
  assert.deepEqual(
    s.categories.map((c) => [c.name, c.cents]),
    [["Transport", 1677], ["Dining", 1730]].sort((a, b) => b[1] - a[1]),
  );
  assert.equal(s.others.cents, 520);
  assert.deepEqual(s.others.lines.map((l) => l.id), [4]);
  const all = [...s.categories, s.others];
  assert.equal(all.reduce((a, g) => a + g.shareTenths, 0), 1000);
});

test("summarise: ignores any cents the server might send, only parsed amounts count", () => {
  const a = answer([[0, "A"], [1, "A"], [2, "A"], [3, "A"], [4, "A"]]);
  a.assignments.forEach((x) => (x.amount = 999999));
  a.totals = { A: 1 };
  assert.equal(summarise(lines, a).categories[0].cents, 3927);
});

test("summarise: no Others in the answer means others is null", () => {
  const s = summarise(lines, answer(lines.map((l) => [l.id, "Shopping"])));
  assert.equal(s.matches, true);
  assert.equal(s.others, null);
});

test("summarise: a line the answer never mentions is a mismatch", () => {
  assert.equal(summarise(lines, answer([[0, "A"], [1, "A"], [2, "A"], [3, "A"]])).matches, false);
});

test("summarise: a repeated line id is a mismatch", () => {
  assert.equal(summarise(lines, answer([[0, "A"], [1, "A"], [2, "A"], [3, "A"], [4, "A"], [4, "B"]])).matches, false);
});

test("summarise: an invented line id is a mismatch even if every real line is covered", () => {
  assert.equal(summarise(lines, answer([[0, "A"], [1, "A"], [2, "A"], [3, "A"], [4, "A"], [99, "A"]])).matches, false);
});

test("summarise: bad category names and bad answer shapes are mismatches", () => {
  const base = lines.map((l) => ({ id: l.id, category: "A" }));
  assert.equal(summarise(lines, { assignments: base.map((a, i) => (i === 0 ? { ...a, category: "" } : a)) }).matches, false);
  assert.equal(summarise(lines, { assignments: base.map((a, i) => (i === 0 ? { ...a, category: 7 } : a)) }).matches, false);
  assert.equal(summarise(lines, {}).matches, false);
  assert.equal(summarise(lines, { assignments: "nope" }).matches, false);
  assert.equal(summarise(lines, null).matches, false);
});
