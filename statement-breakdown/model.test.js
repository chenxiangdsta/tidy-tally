// callModel with a fake fetch: retry rules, parsing and headers. No network, no allowance spent.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.TIDY_STUB = "fake";
const { callModel } = await import("./server.js");

const lines = [{ id: 0, text: "KOPI CORNER", amount: 4.8 }];
const good = { categories: [], assignments: [{ id: 0, category: "Others" }] };
const reply = (content, status = 200) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });

function fakeFetch(...responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (r instanceof Error) throw r;
    return r.clone(); // a body can only be read once, so hand out copies
  };
  fn.calls = calls;
  return fn;
}

const timeoutError = () => Object.assign(new Error("timeout"), { name: "TimeoutError" });

test("sends the skill, the lines, JSON mode and the right headers", async () => {
  const f = fakeFetch(reply(JSON.stringify(good)));
  assert.deepEqual(await callModel(lines, { fetchImpl: f, key: "k" }), good);
  const { url, init, body } = f.calls[0];
  assert.match(url, /opencode\.ai\/inference\/go\/openai\/v1\/chat\/completions$/);
  assert.equal(init.headers.authorization, "Bearer k");
  assert.equal(init.headers["user-agent"], "tidy-tally/0.1");
  assert.match(init.headers["x-opencode-session"], /^[0-9a-f-]{36}$/);
  assert.equal(body.messages[0].role, "system");
  assert.ok(body.messages[0].content.includes("# Categorise statement spending"));
  assert.deepEqual(JSON.parse(body.messages[1].content), lines);
  assert.deepEqual(body.response_format, { type: "json_object" });
});

test("peels markdown fences off a reply", async () => {
  const f = fakeFetch(reply("```json\n" + JSON.stringify(good) + "\n```"));
  assert.deepEqual(await callModel(lines, { fetchImpl: f, key: "k" }), good);
});

test("retries once on a 5xx, with the same session id", async () => {
  const f = fakeFetch(new Response("busy", { status: 503 }), reply(JSON.stringify(good)));
  assert.deepEqual(await callModel(lines, { fetchImpl: f, key: "k" }), good);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].init.headers["x-opencode-session"], f.calls[1].init.headers["x-opencode-session"]);
});

test("retries once on a reply that is not JSON, then gives up", async () => {
  const f = fakeFetch(reply("Sure! Here are your categories"), reply("still not json"));
  await assert.rejects(callModel(lines, { fetchImpl: f, key: "k" }), /not JSON/);
  assert.equal(f.calls.length, 2);
});

test("the retry shares the first attempt's deadline", async () => {
  const f = fakeFetch(new Response("busy", { status: 503 }), reply(JSON.stringify(good)));
  await callModel(lines, { fetchImpl: f, key: "k" });
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls[0].init.signal instanceof AbortSignal);
  assert.equal(f.calls[0].init.signal, f.calls[1].init.signal);
});

test("does not retry when the deadline has already passed", async () => {
  const slow503 = async (url, init) => {
    slow503.calls = (slow503.calls || 0) + 1;
    await new Promise((r) => setTimeout(r, 30)); // longer than the 5 ms deadline below
    return new Response("busy", { status: 503 });
  };
  await assert.rejects(callModel(lines, { fetchImpl: slow503, key: "k", timeoutMs: 5 }), /timed out/);
  assert.equal(slow503.calls, 1);
});

test("does not retry a 4xx", async () => {
  const f = fakeFetch(new Response("bad", { status: 401 }), reply(JSON.stringify(good)));
  await assert.rejects(callModel(lines, { fetchImpl: f, key: "k" }), /status 401/);
  assert.equal(f.calls.length, 1);
});

test("does not retry a timeout", async () => {
  const f = fakeFetch(timeoutError(), reply(JSON.stringify(good)));
  await assert.rejects(callModel(lines, { fetchImpl: f, key: "k" }), /timed out/);
  assert.equal(f.calls.length, 1);
});

test("error messages never include upstream text", async () => {
  const f = fakeFetch(new Response("SECRET UPSTREAM DETAIL", { status: 400 }));
  await assert.rejects(callModel(lines, { fetchImpl: f, key: "k" }), (e) => !e.message.includes("SECRET"));
});

test("each statement gets a new session id", async () => {
  const f = fakeFetch(reply(JSON.stringify(good)));
  await callModel(lines, { fetchImpl: f, key: "k" });
  await callModel(lines, { fetchImpl: f, key: "k" });
  assert.notEqual(f.calls[0].init.headers["x-opencode-session"], f.calls[1].init.headers["x-opencode-session"]);
});

test("an eval can pass a different system prompt; the default is the production skill", async () => {
  const f = fakeFetch(reply(JSON.stringify(good)));
  await callModel(lines, { fetchImpl: f, key: "k", systemPrompt: "VARIANT PROMPT" });
  await callModel(lines, { fetchImpl: f, key: "k" });
  assert.equal(f.calls[0].body.messages[0].content, "VARIANT PROMPT");
  assert.ok(f.calls[1].body.messages[0].content.includes("# Categorise statement spending"));
});
