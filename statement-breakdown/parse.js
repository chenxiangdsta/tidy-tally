// CSV parsing for the app page. Runs in the browser and in Node, no packages.
// One fixed layout for now: a header row with "date", "description" and "amount" (any
// order, any case), negative amount = spending, positive = money in. See samples/simple.csv.
// Header synonyms, rows above the header and Debit/Credit columns are deferred (B1 in the dev split).

export const MAX_LINES = 500;
export const MAX_TEXT = 200;

export class ParseError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // "unreadable" | "no_debits" | "too_large"
  }
}

const unreadable = () => new ParseError("unreadable");

// ---------- tokenizer ----------

const DELIMITERS = [",", ";", "\t"];

// Picks the delimiter that appears most often, outside quotes, in the first non-blank line.
function sniffDelimiter(text) {
  const counts = new Map(DELIMITERS.map((d) => [d, 0]));
  let inQuotes = false;
  for (const ch of text.trimStart()) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "\n" || ch === "\r")) break;
    else if (!inQuotes && counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
  }
  let best = ",";
  for (const d of DELIMITERS) if (counts.get(d) > counts.get(best)) best = d;
  return best;
}

/** Splits CSV text into rows of cells. Blank rows are dropped. */
export function tokenize(text) {
  const src = String(text).replace(/^﻿/, "");
  const delim = sniffDelimiter(src);
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else inQuotes = false;
    } else if (ch === '"' && cell.trim() === "") {
      cell = ""; // a quote only opens a quoted field at the start of a cell
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (inQuotes) throw unreadable();
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// ---------- amounts ----------

// Optional sign or brackets, optional $, digits with optional thousands commas, up to 2 decimals.
// "1.234,50" and "12,50" (comma decimals) do not match on purpose: they are out of scope.
const AMOUNT = /^\(?([-+])?\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\)?$/;

/** Parses an amount straight from text to whole cents (negative = spending), never via floats. */
export function parseAmountCents(raw) {
  const s = String(raw).trim();
  const m = AMOUNT.exec(s);
  if (!m || s.startsWith("(") !== s.endsWith(")")) throw unreadable();
  const cents = Number(m[2].replace(/,/g, "")) * 100 + Number((m[3] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw unreadable();
  if (cents === 0) return 0;
  return s.startsWith("(") || m[1] === "-" ? -cents : cents;
}

// ---------- dates ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");

/**
 * Turns a whole column of date strings into ISO dates (YYYY-MM-DD).
 * Accepts ISO, dd Mon yyyy and slash dates. Slash dates are day-first unless some row
 * in the column proves month-first (a second part above 12). Anything else is unreadable.
 */
export function parseDates(values) {
  const slash = values.map((v) => /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v).trim()));
  const dayFirstProven = slash.some((m) => m && +m[1] > 12);
  const monthFirstProven = slash.some((m) => m && +m[2] > 12);
  if (dayFirstProven && monthFirstProven) throw unreadable();

  return values.map((v, i) => {
    const s = String(v).trim();
    let y, mo, d, m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) {
      [y, mo, d] = [+m[1], +m[2], +m[3]];
    } else if (slash[i]) {
      const [a, b] = [+slash[i][1], +slash[i][2]];
      y = +slash[i][3];
      [d, mo] = monthFirstProven ? [b, a] : [a, b];
    } else if ((m = /^(\d{1,2}) ([A-Za-z]{3,9}) (\d{4})$/.exec(s))) {
      const name = m[2].toLowerCase();
      const idx = MONTHS.indexOf(name.slice(0, 3));
      if (idx < 0 || !name.startsWith(MONTHS[idx])) throw unreadable();
      [y, mo, d] = [+m[3], idx + 1, +m[1]];
    } else throw unreadable();

    const check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) throw unreadable();
    return `${y}-${pad(mo)}-${pad(d)}`;
  });
}

// ---------- masking ----------

/**
 * Hides account and card numbers: any run of digits, or digit groups joined by single
 * spaces or hyphens, that totals six or more digits gets one # per digit.
 * Same output as the server's maskDigits for plain runs, so the two never disagree.
 */
export function maskDigits(text) {
  return String(text).replace(/\d+(?:[ -]\d+)*/g, (run) => (run.replace(/\D/g, "").length >= 6 ? run.replace(/\d/g, "#") : run));
}

// ---------- the whole file ----------

/**
 * @returns {{ lines: {id:number, date:string, text:string, cents:number}[], moneyInCents: number,
 *             range: {from:string, to:string} }}
 * range is the first and last date in the whole file, credits included.
 * Lines are the debits only, in file order, with ids 0..n-1. Amounts are whole cents so the
 * totals never pick up float rounding errors. Dates stay in the browser.
 */
export function parseCsv(text) {
  const rows = tokenize(text);
  if (rows.length < 2) throw unreadable();

  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = { date: head.indexOf("date"), text: head.indexOf("description"), amount: head.indexOf("amount") };
  if (col.date < 0 || col.text < 0 || col.amount < 0) throw unreadable();

  const body = rows.slice(1);
  if (body.some((r) => r.length !== head.length)) throw unreadable();

  const dates = parseDates(body.map((r) => r[col.date]));
  const lines = [];
  let moneyInCents = 0;
  body.forEach((r, i) => {
    const cents = parseAmountCents(r[col.amount]);
    if (cents < 0) {
      // Mask first, then cut: a digit run split by the cut could otherwise slip through.
      lines.push({ id: lines.length, date: dates[i], text: maskDigits(r[col.text].trim()).slice(0, MAX_TEXT), cents: -cents });
    } else moneyInCents += cents;
  });
  if (lines.length === 0) throw new ParseError("no_debits");
  if (lines.length > MAX_LINES) throw new ParseError("too_large");
  const sorted = [...dates].sort(); // ISO dates sort as text
  return { lines, moneyInCents, range: { from: sorted[0], to: sorted[sorted.length - 1] } };
}

/** Builds the POST /categorise body. Only id, text and amount ever leave the browser. */
export function toRequest(lines) {
  return { lines: lines.map((l) => ({ id: l.id, text: l.text, amount: l.cents / 100 })) };
}
