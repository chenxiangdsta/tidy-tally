# `POST /categorise` contract

The page sends the debit lines of one statement. The server returns a category for each line. The full rules live in the architecture plan (`wiki/statement-breakdown-architecture.html`, section "Contract"). The JSON files in this folder are the exact examples both sides code and test against. If the contract changes, the plan and these files change in the same pull request.

## Request

`request.json`

- `lines`: 1 to 500 items, in file order.
- `id`: integer, `0` to `n-1`, unique.
- `text`: merchant description, at most 200 characters, with account and card numbers already masked by the page: any run of digits, or digit groups joined by single spaces or hyphens, totalling six or more digits becomes one `#` per digit. The server masks again with the same rule.
- `amount`: positive number in dollars, at most 2 decimals. Debits only.

Nothing else is sent. No dates, balances or account details.

## Success, HTTP 200

`response.json`

- `categories`: the category names the model chose, 0 to 10 of them. `"Others"` is never listed here. The list is empty when every line ends up in `"Others"`.
- `assignments`: exactly one item per request line, `{ "id", "category" }`. `category` is a name from `categories`, or `"Others"`.

The server guarantees every request id appears exactly once. The page sums amounts from its own parsed lines, never from the response.

## Errors

Body is always `{ "error": "<code>" }`. The page shows its own plain message for any non-200 response. The codes are for debugging only.

| Code | Status | Meaning | Example |
|---|---|---|---|
| `bad_request` | 400 | Body is not valid JSON or does not match the request shape | `error-bad_request.json` |
| `too_large` | 400 | Body over 200 KB or more than 500 lines | `error-too_large.json` |
| `no_key` | 502 | Server has no `OPENCODE_API_KEY` and is not in stub mode | `error-no_key.json` |
| `model_failed` | 502 | Model call failed, timed out, or its answer could not be validated | `error-model_failed.json` |

## Stub modes

Set `TIDY_STUB` before starting the server. No API key is needed in any stub mode.

| `TIDY_STUB` | Behaviour |
|---|---|
| `fake` (default when no key is set) | Valid fake groupings: lines are sorted into categories by the first letter of the merchant, and any category with fewer than 2 lines goes to `"Others"` |
| `others` | Every line in `"Others"`, with an empty `categories` list |
| `error:<code>` | Always returns that error, using the matching `error-<code>.json` file |
