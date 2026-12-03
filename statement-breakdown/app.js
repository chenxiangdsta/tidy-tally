// State and wiring for the app page: Ready -> Processing -> Results or Error.
// State lives in memory only, a refresh clears everything. Dev B owns this from Phase 2.

import { parseCsv, toRequest } from "./parse.js";
import { summarise, renderResults } from "./render.js";

const $ = (id) => document.getElementById(id);
const STATES = ["ready", "processing", "results", "error"];

// Longer than the server's own model timeout (120 s in Dev A's call), so a slow but
// successful answer is never cut off here. Revisit if Dev A changes theirs.
const TIMEOUT_MS = 150_000;

const MESSAGES = {
  unreadable: "We could not read this file. Check that it is a CSV export with a date, a description and an amount for each line, then try again.",
  not_csv: "Only CSV files can be uploaded. Export your statement from your bank as a CSV, then try again.",
  no_debits: "This file has no spending lines to group. Check that you picked a statement with purchases in it.",
  too_large: "This statement has more than 500 spending lines. Try a shorter statement, such as one month.",
  timeout: "Grouping is taking too long. Check your connection, then try again.",
  network: "We could not reach the grouping service. Check your connection, then try again.",
  mismatch: "We could not confirm the grouped totals match your statement, so we are not showing them. Try again in a moment.",
  default: "Something went wrong while grouping your spending. Try again in a moment.",
};

let busy = false; // true from the moment an upload starts until it ends

const fail = (code) => Object.assign(new Error(code), { code });

// Processing keeps the Ready controls on screen (disabled), under the spinner.
function show(name) {
  for (const s of STATES) $(s).hidden = !(s === name || (s === "ready" && name === "processing"));
}

function updateControls() {
  const consented = $("consent").checked;
  $("consent").disabled = busy;
  $("file").disabled = busy || !consented;
  $("upload").disabled = busy || !consented || !$("file").files.length;
}

function reset() {
  busy = false;
  $("consent").checked = false;
  $("file").value = "";
  updateControls();
  show("ready");
}

async function send(lines, signal) {
  let res;
  try {
    res = await fetch("/categorise", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toRequest(lines)),
      signal,
    });
  } catch (e) {
    throw fail(e.name === "AbortError" ? "timeout" : "network");
  }
  if (!res.ok) throw fail("default");
  try {
    return await res.json();
  } catch {
    throw fail("default");
  }
}

async function upload() {
  if (busy) return; // a second upload can never start while one is running
  const file = $("file").files[0];
  if (!file) return;
  busy = true;
  updateControls();
  show("processing");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    if (!/\.csv$/i.test(file.name)) throw fail("not_csv");
    const parsed = parseCsv(await file.text());
    const answer = await send(parsed.lines, ctrl.signal);
    const summary = summarise(parsed.lines, answer);
    if (!summary.matches) throw fail("mismatch");
    renderResults($("results-body"), summary, parsed.moneyInCents, parsed.range);
    show("results");
  } catch (e) {
    $("error-message").textContent = MESSAGES[e.code] || MESSAGES.default;
    show("error");
  } finally {
    clearTimeout(timer);
    busy = false;
  }
}

$("consent").addEventListener("change", updateControls);
$("file").addEventListener("change", updateControls);
$("upload").addEventListener("click", upload);
$("back").addEventListener("click", reset);
$("again").addEventListener("click", reset);
reset();
