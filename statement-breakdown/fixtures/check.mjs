// A5 fixture check: runs each fixture statement through POST /categorise and reports
// the Others share by amount and the category names. Exits 1 if any fixture fails.
//
// Start the server with a real key first, then:
//   node statement-breakdown/fixtures/check.mjs            (committed fixtures)
//   node statement-breakdown/fixtures/check.mjs private    (also fixtures/private/*.csv, local only)
//
// Each call spends a little OpenCode Go allowance, so don't run this in a loop lah.

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const DIR = import.meta.dirname;
const BASE = process.env.TIDY_URL || "http://127.0.0.1:5176";
const MAX_OTHERS_SHARE = 0.25;

// How to read each committed fixture. parse.js only knows one layout until Dev B's task B1,
// so the check carries its own small column map per file.
const LAYOUTS = {
  "bank-a-signed.csv": { text: "Description", signed: "Amount", spendIs: "negative" },
  "bank-b-debit-credit.csv": { text: "Transaction Description", debit: "Withdrawal (SGD)" },
  "bank-c-card.csv": { text: "Description", signed: "Amount (SGD)", spendIs: "positive" },
};

// Small CSV reader: quoted fields, doubled quotes, commas inside quotes. Enough for fixtures.
export function readCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export function toLines(csvText, layout) {
  const [head, ...rows] = readCsv(csvText);
  const col = (name) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`column "${name}" not found`);
    return i;
  };
  const t = col(layout.text);
  const lines = [];
  for (const r of rows) {
    let spend = 0;
    if (layout.debit) spend = Number(r[col(layout.debit)] || 0);
    else {
      const v = Number(r[col(layout.signed)] || 0);
      spend = layout.spendIs === "negative" ? -v : v;
    }
    if (spend > 0) lines.push({ id: lines.length, text: r[t].trim().slice(0, 200), amount: Math.round(spend * 100) / 100 });
  }
  return lines;
}

// A category whose name is the first word of a merchant it holds is probably named after it.
function merchantNamed(name, texts) {
  const n = name.toLowerCase();
  return texts.some((t) => t.toLowerCase().split(/[^a-z0-9]+/)[0] === n);
}

async function check(file, layout) {
  const lines = toLines(await readFile(path.join(DIR, file), "utf8"), layout);
  const t0 = Date.now();
  const res = await fetch(`${BASE}/categorise`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lines }),
  });
  const ms = Date.now() - t0;
  if (!res.ok) {
    console.log(`\n${file}: FAIL, server returned ${res.status} ${await res.text()}`);
    return false;
  }
  const answer = await res.json();
  const cents = (n) => Math.round(n * 100);
  const total = lines.reduce((s, l) => s + cents(l.amount), 0);
  const byCat = new Map();
  for (const a of answer.assignments) {
    const l = lines[a.id];
    const g = byCat.get(a.category) || { cents: 0, texts: [] };
    g.cents += cents(l.amount);
    g.texts.push(l.text);
    byCat.set(a.category, g);
  }
  const othersShare = (byCat.get("Others")?.cents || 0) / total;
  const named = answer.categories.filter((c) => merchantNamed(c, byCat.get(c)?.texts || []));
  const pass = othersShare <= MAX_OTHERS_SHARE && named.length === 0;

  console.log(`\n${file}: ${pass ? "PASS" : "FAIL"}  (${lines.length} lines, $${(total / 100).toFixed(2)}, ${ms} ms)`);
  const rows = [...byCat.entries()].sort((a, b) => (a[0] === "Others") - (b[0] === "Others") || b[1].cents - a[1].cents);
  for (const [name, g] of rows) {
    console.log(`  ${name.padEnd(16)} $${(g.cents / 100).toFixed(2).padStart(9)}  ${String(((g.cents / total) * 100).toFixed(1)).padStart(5)}%  ${g.texts.length} lines`);
  }
  if (byCat.has("Others")) console.log(`  Others lines: ${byCat.get("Others").texts.join(" | ")}`);
  console.log(`  Others share ${(othersShare * 100).toFixed(1)}% (limit ${MAX_OTHERS_SHARE * 100}%)${named.length ? `; merchant-named: ${named.join(", ")}` : ""}`);
  return pass;
}

async function main() {
  const jobs = Object.entries(LAYOUTS);
  if (process.argv[2] === "private") {
    // Private real statements must use one of the committed layouts; name them <layout-file-stem>-<anything>.csv
    const priv = await readdir(path.join(DIR, "private")).catch(() => []);
    for (const f of priv.filter((n) => n.endsWith(".csv"))) {
      const match = Object.keys(LAYOUTS).find((k) => f.startsWith(k.replace(".csv", "")));
      if (match) jobs.push([path.join("private", f), LAYOUTS[match]]);
      else console.log(`skip private/${f}: name it after a layout, e.g. bank-a-signed-mine.csv`);
    }
  }
  let ok = true;
  for (const [file, layout] of jobs) ok = (await check(file, layout)) && ok;
  console.log(`\n${ok ? "All fixtures pass." : "Some fixtures fail: revise the skill and run again."}`);
  process.exit(ok ? 0 : 1);
}

if (path.resolve(process.argv[1] || "") === path.resolve(import.meta.filename)) await main();
