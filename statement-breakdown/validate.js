// Request and answer checks for POST /categorise.
// checkRequest is task A1, checkAnswer is task A3 (still a pass-through for now lah).

export const MAX_LINES = 500;
export const MAX_TEXT = 200;
const LINE_KEYS = ["amount", "id", "text"];

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const sameKeys = (obj, keys) => {
  const k = Object.keys(obj).sort();
  return k.length === keys.length && k.every((key, i) => key === keys[i]);
};

// Positive, finite, at most 2 decimals. Float maths is cheeky, so allow a tiny tolerance.
function isMoney(n) {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return false;
  const cents = n * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6;
}

/**
 * Strict on purpose: an unknown field means the page might be leaking something
 * (dates, balances), so we refuse instead of quietly ignoring it.
 * @returns {null | "bad_request" | "too_large"}
 */
export function checkRequest(body) {
  if (!isPlainObject(body) || !sameKeys(body, ["lines"])) return "bad_request";
  const { lines } = body;
  if (!Array.isArray(lines) || lines.length === 0) return "bad_request";
  if (lines.length > MAX_LINES) return "too_large";
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!isPlainObject(l) || !sameKeys(l, LINE_KEYS)) return "bad_request";
    if (l.id !== i) return "bad_request"; // ids are exactly 0..n-1 in file order
    if (typeof l.text !== "string" || l.text.length > MAX_TEXT) return "bad_request";
    if (!isMoney(l.amount)) return "bad_request";
  }
  return null;
}

/**
 * Second safety net behind the page: hide account and card numbers before anything is
 * sent to the model. A run of digits, or digit groups joined by single spaces or hyphens,
 * that totals 6+ digits gets one # per digit. Same regex as parse.js on the page, so the
 * two never disagree lah. Already-masked text is unchanged.
 */
export function maskDigits(text) {
  return text.replace(/\d+(?:[ -]\d+)*/g, (run) => (run.replace(/\D/g, "").length >= 6 ? run.replace(/\d/g, "#") : run));
}

export const MAX_CATEGORIES = 10;
export const MAX_NAME = 30;
export const OTHERS = "Others";
export const MIN_LINES_PER_CATEGORY = 2;

const cleanName = (v) => (typeof v === "string" ? v.trim().slice(0, MAX_NAME).trim() : "");

/**
 * Turns whatever the model said into an answer that obeys the contract.
 * Only real garbage fails (wrong shape, or more than 10 categories). Everything
 * else gets cleaned: the model is not allowed to drop, repeat or invent lines.
 * Aiyo, cannot trust model one, must check every line.
 * @returns {{ categories: string[], assignments: {id:number, category:string}[] } | "model_failed"}
 */
export function checkAnswer(lines, answer) {
  if (!isPlainObject(answer) || !Array.isArray(answer.categories) || !Array.isArray(answer.assignments)) {
    return "model_failed";
  }

  // Category names: trim, cap at 30 chars, merge case-only duplicates, keep the model's order.
  // A category literally called "Others" is just Others, never a listed category.
  const byKey = new Map();
  for (const raw of answer.categories) {
    const name = cleanName(raw);
    const key = name.toLowerCase();
    if (!name || key === OTHERS.toLowerCase() || byKey.has(key)) continue;
    byKey.set(key, name);
  }
  if (byKey.size > MAX_CATEGORIES) return "model_failed";

  // Assignments: a line id the model repeats goes to Others, invented ids are ignored,
  // unknown category names go to Others.
  const known = new Set(lines.map((l) => l.id));
  const seen = new Map();
  const repeated = new Set();
  for (const a of answer.assignments) {
    if (!isPlainObject(a) || !known.has(a.id)) continue;
    if (seen.has(a.id)) repeated.add(a.id);
    seen.set(a.id, byKey.get(cleanName(a.category).toLowerCase()) ?? OTHERS);
  }
  const assignments = lines.map((l) => ({
    id: l.id,
    category: repeated.has(l.id) ? OTHERS : seen.get(l.id) ?? OTHERS,
  }));

  // Fold categories with fewer than 2 lines into Others.
  const counts = new Map();
  for (const a of assignments) counts.set(a.category, (counts.get(a.category) || 0) + 1);
  for (const a of assignments) {
    if (a.category !== OTHERS && counts.get(a.category) < MIN_LINES_PER_CATEGORY) a.category = OTHERS;
  }

  const used = new Set(assignments.map((a) => a.category));
  const categories = [...byKey.values()].filter((c) => used.has(c));
  return { categories, assignments };
}
