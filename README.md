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
node statement-breakdown/server.js
```

Open http://localhost:5176/app, tick the notice, and upload `statement-breakdown/samples/simple.csv`.

Without an API key the server runs in **stub mode**: `/categorise` returns valid fake groupings, so the whole page can be built and tested without a key. Choose the stub behaviour with `TIDY_STUB`:

```powershell
$env:TIDY_STUB = "error:model_failed"
node statement-breakdown/server.js
```

| `TIDY_STUB` | What `/categorise` returns |
|---|---|
| `fake` (default with no key) | Fake groupings by the merchant's first letter |
| `others` | Every line in "Others" |
| `error:bad_request`, `error:too_large`, `error:no_key`, `error:model_failed` | That error |

The real OpenCode Go call arrives in Dev A's task A2. After that, setting `$env:OPENCODE_API_KEY` uses the real model.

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
| `statement-breakdown/samples/` | Small hand-written CSVs for trying the app | Both |

Real statements go in `statement-breakdown/fixtures/private/`, which git ignores. Never commit a real statement: this repo is public.
