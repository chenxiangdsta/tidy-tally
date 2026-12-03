// HTTP tests against the real server in stub mode. Run: node --test statement-breakdown/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

delete process.env.OPENCODE_API_KEY;
process.env.TIDY_STUB = "fake";
const { server } = await import("./server.js");

let base;
const logs = [];
const realLog = console.log;

before(async () => {
  console.log = (...a) => logs.push(a.join(" "));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  console.log = realLog;
  server.close();
});

const post = (body) =>
  fetch(`${base}/categorise`, { method: "POST", headers: { "content-type": "application/json" }, body });

test("a valid request gets 200 and one assignment per line", async () => {
  const lines = [
    { id: 0, text: "KOPI CORNER", amount: 4.8 },
    { id: 1, text: "KR8 TRADING", amount: 24.15 },
  ];
  const res = await post(JSON.stringify({ lines }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.assignments.map((a) => a.id), [0, 1]);
});

test("invalid JSON and wrong shapes get 400 bad_request", async () => {
  for (const body of ["{nope", JSON.stringify({ lines: [{ id: 0, text: "X", amount: 1, date: "d" }] })]) {
    const res = await post(body);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "bad_request" });
  }
});

test("a body over 200 KB gets 400 too_large", async () => {
  const res = await post("x".repeat(201 * 1024));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "too_large" });
});

test("the logo is served as a PNG, byte for byte", async () => {
  const res = await fetch(base + "/logo.png");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/png");
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]); // PNG signature
});

test("/ serves the landing page and every image it uses", async () => {
  const res = await fetch(base + "/", { redirect: "manual" });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/html/);
  const html = await res.text();
  assert.match(html, /<title>Tidy Tally/);
  assert.ok(!/href="\/app"/.test(html), "no link into the app until it is deployed");
  assert.ok(!/<script/i.test(html), "the landing page has no script");
  const srcs = [...html.matchAll(/src="(\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.includes("/logo.png") && srcs.some((s) => s.startsWith("/img/")));
  for (const src of new Set(srcs)) {
    const r = await fetch(base + src);
    assert.equal(r.status, 200, src);
    assert.match(r.headers.get("content-type"), /^image\//, src);
  }
});

test("server files outside the fixed list are not served", async () => {
  for (const path of ["/server.js", "/validate.js", "/contract/request.json", "/.env", "/samples/simple.csv", "/landing.html", "/img/", "/img/app-ready.png", "/img/../server.js"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});

test("logs never contain merchant text", async () => {
  await post(JSON.stringify({ lines: [{ id: 0, text: "SECRET MERCHANT 99", amount: 1 }] }));
  assert.ok(logs.length > 0);
  assert.ok(!logs.some((l) => l.includes("SECRET MERCHANT")), logs.join("\n"));
});
