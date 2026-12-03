// Tidy Tally local server. Serves the app and handles POST /categorise.
// No npm packages, no build step. Run: node statement-breakdown/server.js
// Aiyo, Phase 1 only got stub lah, the real OpenCode Go call comes in task A2.

import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { checkRequest, checkAnswer, maskDigits } from "./validate.js";

const DIR = import.meta.dirname;
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 5176;
const MAX_BODY = 200 * 1024;

// Fixed file list. Anything not here is a 404, so the skill, fixtures, contract
// and this source file can never be downloaded. Don't simply add wildcard ah.
const FILES = {
  "/": ["landing.html", "text/html; charset=utf-8"],
  "/img/app-ready.jpg": ["img/app-ready.jpg", "image/jpeg"],
  "/img/app-processing.jpg": ["img/app-processing.jpg", "image/jpeg"],
  "/img/app-results.jpg": ["img/app-results.jpg", "image/jpeg"],
  "/img/app-category.jpg": ["img/app-category.jpg", "image/jpeg"],
  "/app": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/parse.js": ["parse.js", "text/javascript; charset=utf-8"],
  "/render.js": ["render.js", "text/javascript; charset=utf-8"],
  "/logo.png": ["logo.png", "image/png"], // from agenticbuilders.sg/logo-generator, one more file to babysit lor
};

const STATUS = { bad_request: 400, too_large: 400, no_key: 502, model_failed: 502 };

// Mode: TIDY_STUB wins. Otherwise real when a key is set, fake when not.
const KEY = process.env.OPENCODE_API_KEY || "";
const MODE = process.env.TIDY_STUB || (KEY ? "real" : "fake");

// OpenCode Go, OpenAI-compatible. Model, timeout and retry are Dev A's call (see the dev split).
const LLM_URL = "https://opencode.ai/inference/go/openai/v1/chat/completions";
const LLM_MODEL = "deepseek-v4.1-flash";
// 500 lines (the contract maximum) took about 70 s in testing; 30 s timed out. 120 s leaves headroom.
const LLM_TIMEOUT_MS = 120_000;
const LLM_JSON_MODE = true; // A2 probe: OpenCode Go accepted response_format json_object with this model
const USER_AGENT = "tidy-tally/0.1";

/**
 * The categorisation skill is the model's whole system prompt: SKILL.md (without its
 * frontmatter, which is for humans and agents) followed by every references/*.md in
 * name order. Read once at start, so editing the skill means restarting the server.
 */
export async function loadSkill(dir = path.join(DIR, "skills", "categorisation")) {
  const skill = await readFile(path.join(dir, "SKILL.md"), "utf8");
  const body = skill.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
  const refDir = path.join(dir, "references");
  const names = (await readdir(refDir)).filter((n) => n.endsWith(".md")).sort();
  const refs = await Promise.all(names.map((n) => readFile(path.join(refDir, n), "utf8")));
  return [body, ...refs.map((r) => r.trim())].join("\n\n---\n\n");
}

export const SKILL_PROMPT = await loadSkill();

class ModelError extends Error {
  constructor(reason, retryable) {
    super(reason); // reason is ours, never upstream text, so it is safe to log
    this.retryable = retryable;
  }
}

// Model replies sometimes wrap JSON in ```json fences even when told not to. Peel them off.
function parseReply(content) {
  if (typeof content !== "string") throw new ModelError("empty reply", true);
  const text = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(text);
  } catch {
    throw new ModelError("reply was not JSON", true);
  }
}

async function callOnce(lines, { fetchImpl, key, jsonMode, signal, session }) {
  const body = {
    model: LLM_MODEL,
    messages: [
      { role: "system", content: SKILL_PROMPT },
      { role: "user", content: JSON.stringify(lines) },
    ],
  };
  if (jsonMode) body.response_format = { type: "json_object" };
  let res;
  try {
    res = await fetchImpl(LLM_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        "x-opencode-session": session,
        "user-agent": USER_AGENT,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    // Timeouts are not retried: the user would wait twice as long for the same likely outcome.
    const timedOut = e?.name === "TimeoutError" || e?.name === "AbortError";
    throw new ModelError(timedOut ? "timed out" : "network error", false);
  }
  if (!res.ok) throw new ModelError(`status ${res.status}`, res.status >= 500);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new ModelError("response was not JSON", true);
  }
  return parseReply(data?.choices?.[0]?.message?.content);
}

/**
 * Asks the model to categorise the lines. One retry, only for 5xx or an unreadable reply.
 * Returns the parsed reply (still to be cleaned by checkAnswer) or throws ModelError.
 * Aiyo, 500 lines take more than one minute. Two-minute timeout lah, user must be patient.
 */
export async function callModel(lines, opts = {}) {
  const o = {
    fetchImpl: opts.fetchImpl || fetch,
    key: opts.key ?? KEY,
    jsonMode: opts.jsonMode ?? LLM_JSON_MODE,
    // ONE deadline for both attempts, so the whole call finishes or fails inside LLM_TIMEOUT_MS
    // and the page's 150 s abort stays a real safety net. Last time each try got its own
    // 120 s, worst case 240 s, customer already gone home liao.
    signal: AbortSignal.timeout(opts.timeoutMs ?? LLM_TIMEOUT_MS),
    session: crypto.randomUUID(), // one session per statement, shared by its retry
  };
  try {
    return await callOnce(lines, o);
  } catch (e) {
    if (!(e instanceof ModelError) || !e.retryable) throw e;
    if (o.signal.aborted) throw new ModelError("timed out", false); // no time left for a retry
    return await callOnce(lines, o);
  }
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  // Strings and file Buffers go out as-is, only plain objects get JSON-ed. Aiyo, learnt this the hard way.
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

// Only method, path, status and line count. Never statement text, wah don't log the money.
function log(req, status, lineCount) {
  const n = lineCount == null ? "" : ` lines=${lineCount}`;
  console.log(`${req.method} ${req.url} ${status}${n}`);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    // Over the limit: stop keeping chunks but drain the rest, so the client still
    // gets the contract's too_large reply instead of a dropped connection.
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size <= MAX_BODY) chunks.push(c);
    });
    req.on("end", () => {
      if (size > MAX_BODY) reject(new Error("too_large"));
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

// Fake grouping by first letter, then fold groups under 2 lines into Others,
// same rule the real validation uses. Good enough for Dev B to build the UI.
const BUCKETS = [
  [/^[A-F]/i, "Stub A-F"],
  [/^[G-M]/i, "Stub G-M"],
  [/^[N-S]/i, "Stub N-S"],
  [/^[T-Z]/i, "Stub T-Z"],
];

export function fakeAnswer(lines) {
  const pick = (text) => (BUCKETS.find(([re]) => re.test(text.trim())) || [null, "Others"])[1];
  const assignments = lines.map((l) => ({ id: l.id, category: pick(l.text) }));
  const counts = {};
  for (const a of assignments) counts[a.category] = (counts[a.category] || 0) + 1;
  for (const a of assignments) if (counts[a.category] < 2) a.category = "Others";
  const categories = [...new Set(assignments.map((a) => a.category))].filter((c) => c !== "Others");
  return { categories, assignments };
}

async function errorBody(code) {
  // Stub errors come from the contract examples, so stub and contract cannot drift.
  return readFile(path.join(DIR, "contract", `error-${code}.json`), "utf8");
}

async function categorise(req, res) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (e) {
    const code = e.message === "too_large" ? "too_large" : "bad_request";
    log(req, STATUS[code]);
    return send(res, STATUS[code], await errorBody(code));
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    log(req, 400);
    return send(res, 400, await errorBody("bad_request"));
  }

  const bad = checkRequest(body);
  if (bad) {
    log(req, STATUS[bad], Array.isArray(body?.lines) ? body.lines.length : 0);
    return send(res, STATUS[bad], await errorBody(bad));
  }
  // Re-mask long digit runs even though the page should have done it. Belt and braces lah.
  const lines = body.lines.map((l) => ({ id: l.id, text: maskDigits(l.text), amount: l.amount }));

  let code = null;
  let answer = null;
  if (MODE.startsWith("error:")) {
    code = MODE.slice(6);
    if (!STATUS[code]) code = "model_failed";
  } else if (MODE === "others") {
    answer = { categories: [], assignments: lines.map((l) => ({ id: l.id, category: "Others" })) };
  } else if (MODE === "fake") {
    answer = fakeAnswer(lines);
  } else if (!KEY) {
    code = "no_key";
  } else {
    try {
      answer = await callModel(lines);
    } catch (e) {
      console.log(`model call failed: ${e instanceof ModelError ? e.message : "unexpected error"}`);
      code = "model_failed";
    }
  }

  if (answer) {
    const clean = checkAnswer(lines, answer);
    if (typeof clean === "string") code = clean;
    else answer = clean;
  }

  if (code) {
    log(req, STATUS[code], lines.length);
    return send(res, STATUS[code], await errorBody(code));
  }
  log(req, 200, lines.length);
  send(res, 200, answer);
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}`);
  try {
    if (req.method === "POST" && url.pathname === "/categorise") return await categorise(req, res);
    const file = req.method === "GET" && FILES[url.pathname];
    if (!file) {
      log(req, 404);
      return send(res, 404, "Not found", "text/plain; charset=utf-8");
    }
    const data = await readFile(path.join(DIR, file[0]));
    log(req, 200);
    send(res, 200, data, file[1]);
  } catch (e) {
    console.error(`${req.method} ${req.url} 500 ${e.code || e.name}`);
    if (!res.headersSent) send(res, 500, "Server error", "text/plain; charset=utf-8");
  }
});

// Only start listening when run directly, so tests can import fakeAnswer without a server.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  server.listen(PORT, HOST, () => {
    console.log(`Tidy Tally on http://${HOST}:${PORT}/app (mode: ${MODE})`);
  });
}
