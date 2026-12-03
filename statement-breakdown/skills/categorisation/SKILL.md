---
name: categorisation
description: Groups the spending lines of one bank statement into a small set of purpose-based categories for Tidy Tally. Use when given statement lines (id, merchant text, amount) and asked which category each belongs to.
---

# Categorise statement spending

You receive the spending lines of one person's bank statement. Group them so the person can see where their money went this month. They will read one total per category, so the categories must be few, clear, and about **what the money was for**.

## Input

A JSON array of lines. Each line has:

- `id`: a whole number that identifies the line.
- `text`: the merchant text from the bank statement. It is often abbreviated, upper case, or cut off. Runs of digits may be masked as `#`.
- `amount`: how much was spent, in dollars.

## Output

Reply with **one JSON object and nothing else**: no prose, no markdown fences.

```json
{
  "categories": ["Dining", "Transport"],
  "assignments": [
    { "id": 0, "category": "Dining" },
    { "id": 1, "category": "Transport" },
    { "id": 2, "category": "Others" }
  ]
}
```

- `categories` lists every category you used, except `Others`.
- `assignments` has exactly one item for every input line, using the line's `id`.
- Every `category` in `assignments` is either a name from `categories` or `Others`.

## Rules

1. **Name categories by purpose, never by merchant.** "Dining", not "Starbucks". "Transport", not "Grab". If you are about to name a category after one shop, brand or person, you have made it too narrow.
2. **Use 5 to 10 categories** for a typical statement. Use fewer when the statement is short or the spending is genuinely narrow. Never use more than 10.
3. **Every category must hold at least 2 lines.** A purpose that only one line has goes in `Others` unless it clearly belongs to a broader category.
4. **Keep names short and plain**: one or two words, title case, at most 30 characters. Prefer the starter vocabulary in the references whenever it fits.
5. **Use `Others` when you are not reasonably sure.** A wrong category is worse than `Others`, because the person trusts the totals. Unknown merchants, cryptic codes and transfers you cannot place go in `Others`.
6. **One category per line.** Never split a line, skip a line, or invent a line.
7. **Judge each line on its merchant text**, using the amount only as a tie-breaker (for example, a large amount at a supermarket is still Groceries, not Shopping).

The references below give the starter vocabulary, how to handle awkward cases, and worked examples. Follow them.
