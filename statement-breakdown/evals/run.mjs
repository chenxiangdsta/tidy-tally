// Compare categorisation skill versions on the labelled eval set.
//
//   node --env-file=statement-breakdown/.env statement-breakdown/evals/run.mjs                 (all variants, 2 runs)
//   node --env-file=statement-breakdown/.env statement-breakdown/evals/run.mjs v1-current v4   (just these)
//   node statement-breakdown/evals/run.mjs --cached-only                                       (re-score, no API calls)
//   ... --set blind --runs 1                                                                   (blind-labelled set, one run)
//
// Every model call is cached in evals/results/ under a hash of (model, prompt, lines, run number).
// Re-running only calls the API for a variant whose skill text actually changed. Don't simply
// delete the results folder lah, that one is your OpenCode allowance.

import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

process.env.TIDY_STUB = "fake"; // importing server.js must not care about modes; we call callModel directly
const { callModel, loadSkill, LLM_MODEL } = await import("../server.js");
const { checkAnswer } = await import("../validate.js");

const DIR = import.meta.dirname;
const RESULTS = path.join(DIR, "results");
const args = process.argv.slice(2);
const flag = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : dflt; };
const SET = flag("--set", "main"); // main = eval-set.json, blind = blind-set.json
const RUNS = Number(flag("--runs", "2"));
const cachedOnly = args.includes("--cached-only");
const picked = args.filter((a) => !a.startsWith("--"));

// ---- variants: v1-current is the production skill, the rest live in evals/variants/ ----
const VARIANTS = { "v1-current": path.join(DIR, "..", "skills", "categorisation") };
for (const name of (await readdir(path.join(DIR, "variants"))).sort()) VARIANTS[name] = path.join(DIR, "variants", name);
const names = picked.length ? Object.keys(VARIANTS).filter((n) => picked.some((p) => n === p || n.startsWith(p + "-"))) : Object.keys(VARIANTS);

// ---- eval set, shuffled with a fixed seed so categories are not in neat blocks ----
const set = JSON.parse(await readFile(path.join(DIR, SET === "main" ? "eval-set.json" : `${SET}-set.json`), "utf8"));
function shuffled(items, seed = 7) {
  const a = [...items];
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const truth = shuffled(set.lines).map((l, id) => ({ ...l, id }));
const lines = truth.map(({ id, text, amount }) => ({ id, text, amount }));

const SYN = new Map();
for (const [canon, list] of Object.entries(set.synonyms)) {
  SYN.set(canon.toLowerCase(), canon);
  for (const s of list) SYN.set(s.toLowerCase(), canon);
}
const canonical = (name) => (name === "Others" ? "Others" : SYN.get(name.toLowerCase()) || `?${name}`);

// ---- one cached model call ----
async function run(variant, k) {
  const prompt = await loadSkill(VARIANTS[variant]);
  const hash = createHash("sha256").update(JSON.stringify([LLM_MODEL, prompt, lines, k])).digest("hex").slice(0, 12);
  const file = path.join(RESULTS, `${SET}-${variant}-run${k}-${hash}.json`);
  try {
    const hit = JSON.parse(await readFile(file, "utf8"));
    // A cached failure (timeout, bad reply) is retried; only successful answers are reused.
    if (!hit.error || cachedOnly) return { ...hit, promptChars: prompt.length, cached: true };
  } catch {}
  if (cachedOnly) return null;
  const t = Date.now();
  let raw, error = null;
  try {
    raw = await callModel(lines, { systemPrompt: prompt });
  } catch (e) {
    error = e.message;
  }
  const result = { variant, run: k, model: LLM_MODEL, ms: Date.now() - t, error, raw: raw ?? null };
  await mkdir(RESULTS, { recursive: true });
  await writeFile(file, JSON.stringify(result, null, 1));
  return { ...result, promptChars: prompt.length, cached: false };
}

// ---- scoring ----
function score(result) {
  const clean = checkAnswer(lines, result.raw);
  if (typeof clean === "string") return { failed: clean };
  const got = new Map(clean.assignments.map((a) => [a.id, a.category]));
  let correct = 0;
  const errors = [];
  for (const t of truth) {
    const c = canonical(got.get(t.id));
    if (c === t.expect || (t.also || []).includes(c)) correct++;
    else errors.push(`${t.text}: expected ${t.expect}, got ${got.get(t.id)}`);
  }
  const isO = (t) => t.expect === "Others";
  const trueO = truth.filter(isO), notO = truth.filter((t) => !isO(t));
  // Pairwise grouping score: ignores category names entirely, only asks "are the same lines together?"
  let tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < truth.length; i++)
    for (let j = i + 1; j < truth.length; j++) {
      const a = truth[i], b = truth[j];
      const sameTruth = a.expect === b.expect;
      const sameGot = got.get(a.id) === got.get(b.id);
      if (sameTruth && sameGot) tp++;
      else if (sameGot) fp++;
      else if (sameTruth) fn++;
    }
  const p = tp / (tp + fp || 1), r = tp / (tp + fn || 1);
  const merchantNamed = clean.categories.filter((c) =>
    truth.some((t) => got.get(t.id) === c && t.text.toLowerCase().split(/[^a-z0-9]+/)[0] === c.toLowerCase()));
  return {
    clean, got,
    accuracy: correct / truth.length,
    othersCaught: trueO.filter((t) => got.get(t.id) === "Others").length / trueO.length,
    wronglyOthers: notO.filter((t) => got.get(t.id) === "Others").length / notO.length,
    groupingF1: (2 * p * r) / (p + r || 1),
    categories: clean.categories,
    unmapped: clean.categories.filter((c) => canonical(c).startsWith("?")),
    merchantNamed,
    errors,
  };
}

const pct = (x) => `${(x * 100).toFixed(0)}%`;
const rows = [];
const detail = [];
for (const v of names) {
  const runs = [];
  for (let k = 1; k <= RUNS; k++) {
    const r = await run(v, k);
    if (!r) { console.log(`${v} run ${k}: not cached, skipped (--cached-only)`); continue; }
    console.log(`${v} run ${k}: ${r.error ? "ERROR " + r.error : "ok"} ${r.cached ? "(cached)" : `(${(r.ms / 1000).toFixed(1)} s)`}`);
    runs.push({ ...r, s: r.error ? { failed: r.error } : score(r) });
  }
  const ok = runs.filter((r) => !r.s.failed);
  if (!ok.length) { rows.push(`| ${v} | failed | | | | | | | |`); continue; }
  const avg = (f) => ok.reduce((s, r) => s + f(r.s), 0) / ok.length;
  const same = ok.length === 2 ? truth.filter((t) => ok[0].s.got.get(t.id) === ok[1].s.got.get(t.id)).length / truth.length : NaN;
  const secs = ok.filter((r) => !r.cached || r.ms).map((r) => r.ms / 1000);
  rows.push(`| ${v} | ${pct(avg((s) => s.accuracy))} | ${pct(avg((s) => s.groupingF1))} | ${pct(avg((s) => s.othersCaught))} | ${pct(avg((s) => s.wronglyOthers))} | ${Number.isNaN(same) ? "n/a" : pct(same)} | ${Math.round(avg((s) => s.categories.length))} | ${(ok[0].promptChars / 1000).toFixed(1)}k | ${(secs.reduce((a, b) => a + b, 0) / secs.length).toFixed(1)} s |`);
  detail.push(`### ${v}\n\nCategories (run 1): ${ok[0].s.categories.join(", ")}${ok[0].s.unmapped.length ? `\nUnmapped names: ${ok[0].s.unmapped.join(", ")}` : ""}${ok[0].s.merchantNamed.length ? `\nMerchant-named: ${ok[0].s.merchantNamed.join(", ")}` : ""}\n\nMisses (run 1):\n${ok[0].s.errors.map((e) => `- ${e}`).join("\n") || "- none"}\n`);
}

const table = [
  `Eval set "${SET}": ${truth.length} lines, model ${LLM_MODEL}, ${RUNS} runs per variant.`,
  "",
  "| Variant | Accuracy | Grouping F1 | Others caught | Wrongly in Others | Same answer both runs | Categories | Prompt | Avg time |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows,
].join("\n");
console.log("\n" + table + "\n\n" + detail.join("\n"));
await writeFile(path.join(RESULTS, `latest-${SET}.md`), table + "\n\n" + detail.join("\n"));
