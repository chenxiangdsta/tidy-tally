# Checking the categorisation skill

For the coding agent and devs. This file is **not** sent to the model: the server loads only `SKILL.md` and `references/*.md` into the prompt.

## When to check

After any edit to `SKILL.md` or `references/`, and after changing the model or prompt in `server.js`.

## How

1. Make sure `statement-breakdown/.env` holds `OPENCODE_API_KEY=...`.
2. Start, or **restart**, the server. The skill is read once at start, so edits do nothing until a restart.
   ```powershell
   node --env-file-if-exists=statement-breakdown/.env statement-breakdown/server.js
   ```
3. In another terminal, run the fixture check:
   ```powershell
   node statement-breakdown/fixtures/check.mjs
   ```
   Add `private` to also run real statements in `fixtures/private/`, which git ignores. Name each one after the layout it uses, for example `bank-a-signed-mine.csv`.

Each run makes one model call per fixture and spends a little OpenCode Go allowance. Do not run it in a loop.

## Pass mark

For every fixture:

- **Others** holds at most **25%** of spend, by amount.
- No category is named after a merchant. The script flags a category whose name is the first word of a merchant it holds.

Also read the output yourself. The script cannot tell whether "Dining" really holds dining. Look at the "Others lines" row: it should hold only lines nobody could place (ATM, transfers, cryptic codes), not lines the skill should have known.

## When it fails

Change the skill, not the code. Add the missing case to `references/awkward-cases.md`, a vocabulary entry to `references/starter-vocabulary.md`, or an example to `references/worked-examples.md`. Restart, then check again. Keep the references consistent with each other: a merchant listed under a category in one file must not be called a wallet or "Others" in another.
