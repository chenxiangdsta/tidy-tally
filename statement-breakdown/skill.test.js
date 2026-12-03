// The skill folder must load into one prompt with all its parts. Run: node --test statement-breakdown/
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.TIDY_STUB = "fake";
const { loadSkill, SKILL_PROMPT } = await import("./server.js");

test("the skill loads SKILL.md body plus every reference, without frontmatter", async () => {
  const prompt = await loadSkill();
  assert.equal(prompt, SKILL_PROMPT);
  assert.ok(!prompt.startsWith("---"), "frontmatter should be stripped");
  assert.ok(!prompt.includes("name: categorisation"));
  for (const heading of ["# Categorise statement spending", "# Starter vocabulary", "# Awkward cases", "# Worked examples"]) {
    assert.ok(prompt.includes(heading), heading);
  }
  // References come after the core rules, in name order.
  const order = ["# Categorise", "# Awkward", "# Starter", "# Worked"].map((h) => prompt.indexOf(h));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("the skill states the output shape the contract expects", () => {
  assert.ok(SKILL_PROMPT.includes('"categories"') && SKILL_PROMPT.includes('"assignments"'));
  assert.ok(SKILL_PROMPT.includes("Others"));
});
