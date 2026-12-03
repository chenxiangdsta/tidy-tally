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

/**
 * Takes the request lines and the model's parsed answer, returns a clean answer
 * that obeys the contract, or an error code. Not built yet (task A3): pass-through.
 * @returns {{ categories: string[], assignments: {id:number, category:string}[] } | "model_failed"}
 */
export function checkAnswer(lines, answer) {
  return answer;
}
