// CSV parsing. Phase 1 skeleton: ONE fixed layout only, header "date,description,amount",
// negative amount = spending, no quoted fields. Dev B grows this in task B1 (every bank
// layout, quotes, masking). Works in the browser and in Node, no packages.

export const MAX_LINES = 500;
export const MAX_TEXT = 200;

export class ParseError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // "unreadable" | "no_debits" | "too_large"
  }
}

/**
 * @returns {{ lines: {id:number, date:string, text:string, cents:number}[], moneyInCents: number }}
 * Amounts are kept in whole cents so the totals never pick up float rounding errors.
 */
export function parseCsv(text) {
  const rows = String(text).replace(/^﻿/, "").split(/\r?\n/).filter((r) => r.trim());
  if (rows.length < 2) throw new ParseError("unreadable");

  const head = rows[0].split(",").map((h) => h.trim().toLowerCase());
  const col = { date: head.indexOf("date"), text: head.indexOf("description"), amount: head.indexOf("amount") };
  if (col.date < 0 || col.text < 0 || col.amount < 0) throw new ParseError("unreadable");

  const lines = [];
  let moneyInCents = 0;
  for (const row of rows.slice(1)) {
    const cells = row.split(",");
    if (cells.length < head.length) throw new ParseError("unreadable");
    const amount = Number(cells[col.amount].trim());
    if (!Number.isFinite(amount)) throw new ParseError("unreadable");
    const cents = Math.round(amount * 100);
    if (cents < 0) {
      lines.push({
        id: lines.length,
        date: cells[col.date].trim(),
        text: cells[col.text].trim().slice(0, MAX_TEXT),
        cents: -cents,
      });
    } else {
      moneyInCents += cents;
    }
  }
  if (lines.length === 0) throw new ParseError("no_debits");
  if (lines.length > MAX_LINES) throw new ParseError("too_large");
  return { lines, moneyInCents };
}

/** Builds the POST /categorise body. Only id, text and amount ever leave the browser. */
export function toRequest(lines) {
  return { lines: lines.map((l) => ({ id: l.id, text: l.text, amount: l.cents / 100 })) };
}
