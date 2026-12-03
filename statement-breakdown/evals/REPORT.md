# Categorisation skill: version comparison

Model `deepseek-v4.1-flash` through OpenCode Go. Every model call is cached in `results/`, so re-scoring is free (`--cached-only`). The whole comparison took about 13 API calls.

## Versions tested

| Version | What it is | Prompt size |
|---|---|---|
| v1-current | The production skill (`skills/categorisation/`): rules plus three reference files | 8.8k chars |
| v2-lean | Rules only, no references | 2.3k chars |
| v3-closed-list | v1, but the model must pick from a fixed list of names | 8.8k chars |
| v4-compact | Short rules plus the awkward cases written inline, no worked examples | 2.6k chars |

## Results

**Main set** (63 lines, labelled by the skill's author, 2 runs each). This set is biased: many merchants appear in v1's own references.

| Version | Accuracy | Grouping F1 | Others caught | Wrongly in Others | Same answer both runs | Avg time |
|---|---|---|---|---|---|---|
| v1-current | 100% | 98% | 100% | 0% | 98% | 43.8 s |
| v2-lean | 98% | 90% | 89% | 0% | 100% | 27.2 s |
| v3-closed-list | 100% | 97% | 100% | 0% | 100% | 34.7 s |
| v4-compact | 100% | 97% | 100% | 0% | 100% | 48.8 s |

**Blind set** (69 lines of merchants none of the skills mention, labelled by a separate agent that never saw any skill, 1 run each). This is the fairer test.

| Version | Accuracy | Grouping F1 | Others caught | Wrongly in Others | Avg time |
|---|---|---|---|---|---|
| v1-current | 86% | 83% | 100% | 3% | 96.3 s (first try timed out at 120 s) |
| v2-lean | 77% | 85% | 88% | 0% | 61.7 s |
| v3-closed-list | 88% | 77% | 100% | 13% | 81.7 s |
| v4-compact | **93%** | 85% | 100% | 8% | 101.5 s |

How to read the columns:
- **Accuracy** maps category names through synonyms ("Food & Drink" counts as Dining) and accepts listed alternatives for ambiguous lines.
- **Grouping F1** ignores names entirely and asks only whether the lines that belong together ended up together.
- **Wrongly in Others** is the share of lines that had a clear purpose but were put in Others anyway.

## What went wrong, by version

- **v1-current** invents a mixed bucket, "Health & Beauty", for clinics, dentists, gyms, barbers, a vet and Sephora. The worked examples teach it to merge rather than to split.
- **v2-lean** also invents mixed names ("Health & Beauty", "Bills & Fees"). Without the awkward cases it puts plain `GRAB` in Transport.
- **v3-closed-list** cannot name purposes outside its list. Education, Pets and Personal Care get pushed into Others or Shopping.
- **v4-compact** misses only 5 of 69:
  - the two Pets lines and the two Personal Care lines go to Others
  - `HDB CARPARK` goes to Bills, because of its rule that HDB charges are Bills

## Recommendation

**Adopt v4-compact as the production skill, with two small fixes:**
1. Say that pets (vet, pet shop) and personal care (barber, salon) are purposes worth a category when there are 2 or more lines for them.
2. Say that carpark and parking charges, HDB carparks included, are Transport.

Why v4-compact:
- It scores best on the blind set and ties for best on the main set.
- It gives the same answer on both runs.
- It sends a prompt 3.4× smaller than v1's, so each statement spends fewer input tokens.
- Its explicit "never a mixed category" rule is the one that stops the "Health & Beauty" bucket that cost v1 and v2 most of their blind-set misses.

## Caveats

- **Latency is the real risk, and it does not follow prompt size.** The same 69 lines took 62–120 s, depending on the call. A 500-line statement took about 70 s earlier. The 120 s timeout is still tight.
- **Small sample.** One run on the blind set, so one or two lines either way is noise. 93% against 88% is a lead, not proof.
- **Labels are judgement calls.** Is Sephora Shopping or Personal Care? The `also` lists cover the obvious cases, but not every reasonable answer.
- **Synthetic merchants only.** Real statements are messier, with truncated text and odd codes. Re-run the fixture check (`fixtures/check.mjs`) after any change to the skill.

## Re-running

```
node --env-file=statement-breakdown/.env statement-breakdown/evals/run.mjs v4 --runs 2
node --env-file=statement-breakdown/.env statement-breakdown/evals/run.mjs v4 --set blind --runs 1
node statement-breakdown/evals/run.mjs --cached-only
```

Only a variant whose skill text changed calls the API again. A cached failure, such as a timeout, is retried. A cached success is reused.
