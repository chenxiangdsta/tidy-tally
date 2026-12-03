// B1 tests for parse.js. Run with: node --test tests/   (from statement-breakdown/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_LINES,
  MAX_TEXT,
  ParseError,
  tokenize,
  parseAmountCents,
  parseDates,
  maskDigits,
  parseCsv,
  toRequest,
} from "../parse.js";

const HEAD = "date,description,amount\n";
const code = (fn) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ParseError ? e.code : "not-a-ParseError:" + e;
  }
  return "no-error";
};

// ---------- tokenizer ----------

test("tokenize: plain rows, CRLF and blank rows", () => {
  assert.deepEqual(tokenize("a,b\r\n\r\nc,d\r\n"), [["a", "b"], ["c", "d"]]);
});

test("tokenize: quoted commas, escaped quotes and newlines inside quotes", () => {
  const rows = tokenize('a,b\n"x, y","say ""hi""","line1\nline2"\n');
  assert.deepEqual(rows[1], ["x, y", 'say "hi"', "line1\nline2"]);
});

test("tokenize: strips a BOM", () => {
  assert.deepEqual(tokenize("﻿date,amount\n1,2"), [["date", "amount"], ["1", "2"]]);
});

test("tokenize: sniffs semicolon and tab delimiters from the header row", () => {
  assert.deepEqual(tokenize("a;b;c\n1;2;3"), [["a", "b", "c"], ["1", "2", "3"]]);
  assert.deepEqual(tokenize("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
});

test("tokenize: a quote in the middle of an unquoted cell is just text", () => {
  assert.deepEqual(tokenize('a,b\n5" PIZZA,2'), [["a", "b"], ['5" PIZZA', "2"]]);
});

test("tokenize: an unterminated quote is unreadable", () => {
  assert.equal(code(() => tokenize('a,b\n"oops,2')), "unreadable");
});

// ---------- amounts ----------

test("parseAmountCents: accepted formats, exact in cents", () => {
  assert.equal(parseAmountCents("3200.00"), 320000);
  assert.equal(parseAmountCents("-4.80"), -480);
  assert.equal(parseAmountCents("-$4.80"), -480);
  assert.equal(parseAmountCents("$1,234.50"), 123450);
  assert.equal(parseAmountCents("(12.00)"), -1200);
  assert.equal(parseAmountCents("12"), 1200);
  assert.equal(parseAmountCents("0.1"), 10);
  assert.equal(parseAmountCents(" +7.05 "), 705);
  assert.equal(parseAmountCents("0.00"), 0);
});

test("parseAmountCents: float-trap values stay exact", () => {
  assert.equal(parseAmountCents("1.15"), 115);
  assert.equal(parseAmountCents("-0.29"), -29);
});

test("parseAmountCents: comma-decimal, junk and over-precise amounts are unreadable", () => {
  for (const bad of ["1.234,50", "12,50", "abc", "", "4.805", "1 2", "(12.00", "12.00)", "--4"]) {
    assert.equal(code(() => parseAmountCents(bad)), "unreadable", `should reject ${JSON.stringify(bad)}`);
  }
});

// ---------- dates ----------

test("parseDates: ISO and day-month-name formats", () => {
  assert.deepEqual(parseDates(["2026-11-01", "4 Nov 2026", "04 November 2026"]), [
    "2026-11-01",
    "2026-11-04",
    "2026-11-04",
  ]);
});

test("parseDates: ambiguous slash dates default to day-first", () => {
  assert.deepEqual(parseDates(["03/04/2026", "05/06/2026"]), ["2026-04-03", "2026-06-05"]);
});

test("parseDates: one unambiguous row decides the whole column", () => {
  assert.deepEqual(parseDates(["03/04/2026", "13/04/2026"]), ["2026-04-03", "2026-04-13"]);
  assert.deepEqual(parseDates(["03/04/2026", "04/13/2026"]), ["2026-03-04", "2026-04-13"]);
});

test("parseDates: a column that proves both orders is unreadable", () => {
  assert.equal(code(() => parseDates(["13/04/2026", "04/13/2026"])), "unreadable");
});

test("parseDates: impossible or unknown formats are unreadable", () => {
  for (const bad of ["31/02/2026", "2026-13-01", "2026-02-30", "4 Foo 2026", "04/11/26", "yesterday", ""]) {
    assert.equal(code(() => parseDates([bad])), "unreadable", `should reject ${JSON.stringify(bad)}`);
  }
});

// ---------- masking ----------

test("maskDigits: runs of six or more digits, one # per digit", () => {
  assert.equal(maskDigits("ACCT 12345678 PAYNOW"), "ACCT ######## PAYNOW");
  assert.equal(maskDigits("REF 123456"), "REF ######");
});

test("maskDigits: five digits or fewer are left alone", () => {
  assert.equal(maskDigits("SQ *77311"), "SQ *77311");
  assert.equal(maskDigits("7-ELEVEN 1234"), "7-ELEVEN 1234");
});

test("maskDigits: groups joined by single spaces or hyphens that total six or more digits", () => {
  assert.equal(maskDigits("CARD 4111 1111 1111 1111"), "CARD #### #### #### ####");
  assert.equal(maskDigits("TRF 123-456-7"), "TRF ###-###-#");
  assert.equal(maskDigits("SHOP 12 34"), "SHOP 12 34");
});

test("maskDigits: already-masked text is unchanged", () => {
  assert.equal(maskDigits("ACCT ########"), "ACCT ########");
});

// ---------- parseCsv on the real sample ----------

const simple = readFileSync(new URL("../samples/simple.csv", import.meta.url), "utf8");

test("parseCsv: simple.csv gives 8 debits and the salary as money in", () => {
  const { lines, moneyInCents } = parseCsv(simple);
  assert.equal(lines.length, 8);
  assert.equal(moneyInCents, 320000);
  assert.deepEqual(
    lines.map((l) => l.id),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  assert.equal(
    lines.reduce((s, l) => s + l.cents, 0),
    12132,
  );
  assert.deepEqual(lines[0], { id: 0, date: "2026-11-02", text: "KOPI CORNER", cents: 480 });
  assert.ok(lines.every((l) => l.cents > 0 && Number.isInteger(l.cents)));
});

test("parseCsv: the date range covers every row, credits included, in any order", () => {
  assert.deepEqual(parseCsv(simple).range, { from: "2026-11-01", to: "2026-11-09" });
  const shuffled = HEAD + "2026-11-20,B,-1.00\n2026-10-30,SALARY,50.00\n2026-11-05,C,-2.00\n";
  assert.deepEqual(parseCsv(shuffled).range, { from: "2026-10-30", to: "2026-11-20" });
});

test("parseCsv: quoted descriptions, BOM, CRLF and shuffled columns", () => {
  const csv = '﻿Amount,Date,Description\r\n-5.00,2026-11-01,"CAFE, THE ""BIG"" ONE"\r\n10.00,2026-11-02,REFUND\r\n';
  const { lines, moneyInCents } = parseCsv(csv);
  assert.deepEqual(lines, [{ id: 0, date: "2026-11-01", text: 'CAFE, THE "BIG" ONE', cents: 500 }]);
  assert.equal(moneyInCents, 1000);
});

test("parseCsv: zero amounts are neither spending nor money in", () => {
  const { lines, moneyInCents } = parseCsv(HEAD + "2026-11-01,FREE,0.00\n2026-11-02,COFFEE,-3.00\n");
  assert.equal(lines.length, 1);
  assert.equal(moneyInCents, 0);
});

test("parseCsv: masks digits in the text, and masks before cutting to 200 characters", () => {
  const long = "A".repeat(MAX_TEXT - 3) + " 12345678";
  const { lines } = parseCsv(HEAD + `2026-11-01,${long},-1.00\n2026-11-02,ACCT 12345678,-2.00\n`);
  assert.equal(lines[0].text.length, MAX_TEXT);
  assert.doesNotMatch(lines[0].text, /\d/);
  assert.equal(lines[1].text, "ACCT ########");
});

// ---------- parseCsv error paths ----------

test("parseCsv: unreadable files", () => {
  const bad = [
    "",
    HEAD, // header only
    "date,description\n2026-11-01,X\n", // no amount column
    "when,what,how much\n2026-11-01,X,-1.00\n", // unknown headers
    HEAD + "2026-11-01,X\n", // too few cells
    HEAD + "2026-11-01,X,-1.00,extra\n", // too many cells
    HEAD + "someday,X,-1.00\n", // bad date
    HEAD + "2026-11-01,X,1.234,50\n", // stray comma makes a 4th cell
    HEAD + '2026-11-01,X,"1.234,50"\n', // comma-decimal amount
    HEAD + '2026-11-01,"X,-1.00\n', // unterminated quote
  ];
  for (const csv of bad) assert.equal(code(() => parseCsv(csv)), "unreadable", JSON.stringify(csv));
});

test("parseCsv: a file with no negative amounts is no_debits", () => {
  assert.equal(code(() => parseCsv(HEAD + "2026-11-01,SALARY,100.00\n")), "no_debits");
});

test("parseCsv: 500 debits is fine, 501 is too_large", () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => `2026-11-01,SHOP ${i},-1.00`).join("\n");
  assert.equal(parseCsv(HEAD + rows(MAX_LINES)).lines.length, MAX_LINES);
  assert.equal(code(() => parseCsv(HEAD + rows(MAX_LINES + 1))), "too_large");
});

// ---------- request body ----------

test("toRequest: only id, text and amount leave the browser", () => {
  const body = toRequest(parseCsv(simple).lines);
  assert.deepEqual(Object.keys(body), ["lines"]);
  for (const l of body.lines) assert.deepEqual(Object.keys(l).sort(), ["amount", "id", "text"]);
  assert.deepEqual(body.lines[0], { id: 0, text: "KOPI CORNER", amount: 4.8 });
  const json = JSON.stringify(body);
  assert.doesNotMatch(json, /2026/); // no dates
  assert.doesNotMatch(json, /\d{6,}/); // no long digit runs
});
