# Tidy Tally

Upload one CSV bank statement and see total spending and spend per category, with the categories inferred by an AI model.

## Plans

| Plan | File |
|---|---|
| Design plan | `wiki/statement-breakdown-design.html` |
| Architecture plan | `wiki/statement-breakdown-architecture.html` |
| Dev split (walking skeleton, then two tracks split at the contract) | `wiki/statement-breakdown-dev-split.html` |

Read them with `python -m http.server 5174 -d wiki`, then open http://localhost:5174.

## Run the app

Needs Node 22 or newer. No install step, no packages.

```powershell
node --env-file-if-exists=statement-breakdown/.env statement-breakdown/server.js
```

Open http://localhost:5176/app, tick the notice, and upload `statement-breakdown/samples/simple.csv`.

**Real model:** create `statement-breakdown/.env` containing one line, `OPENCODE_API_KEY=<your key>`. Git ignores this file. With it, `/categorise` calls OpenCode Go. Without it, the server runs in stub mode.

Without an API key the server runs in **stub mode**: `/categorise` returns valid fake groupings, so the whole page can be built and tested without a key. Choose the stub behaviour with `TIDY_STUB`:

```powershell
$env:TIDY_STUB = "error:model_failed"
node --env-file-if-exists=statement-breakdown/.env statement-breakdown/server.js
```

| `TIDY_STUB` | What `/categorise` returns |
|---|---|
| `fake` (default with no key) | Fake groupings by the merchant's first letter |
| unset, with a key | The real OpenCode Go model |
| `others` | Every line in "Others" |
| `error:bad_request`, `error:too_large`, `error:no_key`, `error:model_failed` | That error |

`TIDY_STUB` wins over the key, so `$env:TIDY_STUB = "fake"` uses the stub even when `.env` exists.

## Tests

Node's built-in test runner, no packages:

```powershell
node --test statement-breakdown/
```

## Where things are

| Path | What | Owner |
|---|---|---|
| `statement-breakdown/contract/` | Example request, response and error files for `POST /categorise` | Both, changed only by agreement |
| `statement-breakdown/server.js`, `validate.js`, `*.test.js` | Server, stub, request and answer checks, and their tests | Dev A |
| `statement-breakdown/index.html`, `style.css`, `app.js`, `parse.js`, `render.js` | The app page | Dev B |
| `statement-breakdown/samples/` | Made-up CSVs in the one layout the app reads (`date,description,amount`) for trying the app: `simple.csv` (8 lines), and the three `fixtures/` statements converted to that layout (38–43 lines each) | Both |
| `statement-breakdown/skills/categorisation/` | The categorisation skill: the model's system prompt. `CHECKING.md` says how to test it | Dev A |
| `statement-breakdown/fixtures/` | Three synthetic statements in different bank layouts, and `check.mjs`, which runs them through the real model and checks Others stays at or under 25% | Dev A |

Real statements go in `statement-breakdown/fixtures/private/`, which git ignores. Never commit a real statement: this repo is public.
