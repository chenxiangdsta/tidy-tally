// State and wiring for the app page: Ready -> Processing -> Results or Error.
// State lives in memory only, a refresh clears everything. Dev B owns this from Phase 2.

import { parseCsv, toRequest } from "./parse.js";
import { summarise, renderResults } from "./render.js";

const $ = (id) => document.getElementById(id);
const STATES = ["ready", "processing", "results", "error"];

const MESSAGES = {
  unreadable: "We could not read this file. Check that it is a CSV export with a date, a description and an amount for each line, then try again.",
  no_debits: "This file has no spending lines to group. Check that you picked a statement with purchases in it.",
  too_large: "This statement has more than 500 spending lines. Try a shorter statement, such as one month.",
  default: "Something went wrong while grouping your spending. Try again in a moment.",
};

function show(name) {
  for (const s of STATES) $(s).hidden = s !== name;
}

function updateControls() {
  const consented = $("consent").checked;
  $("file").disabled = !consented;
  $("upload").disabled = !consented || !$("file").files.length;
}

function reset() {
  $("consent").checked = false;
  $("file").value = "";
  updateControls();
  show("ready");
}

async function upload() {
  const file = $("file").files[0];
  if (!file) return;
  show("processing");
  try {
    const parsed = parseCsv(await file.text());
    const res = await fetch("/categorise", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toRequest(parsed.lines)),
    });
    if (!res.ok) throw new Error("server");
    const summary = summarise(parsed.lines, await res.json());
    if (!summary.matches) throw new Error("mismatch");
    renderResults($("results-body"), summary, parsed.moneyInCents);
    show("results");
  } catch (e) {
    $("error-message").textContent = MESSAGES[e.code] || MESSAGES.default;
    show("error");
  }
}

$("consent").addEventListener("change", updateControls);
$("file").addEventListener("change", updateControls);
$("upload").addEventListener("click", upload);
$("back").addEventListener("click", reset);
$("again").addEventListener("click", reset);
reset();
