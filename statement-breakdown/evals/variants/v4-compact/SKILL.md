---
name: categorisation
description: Groups the spending lines of one bank statement into a small set of purpose-based categories for Tidy Tally. Use when given statement lines (id, merchant text, amount) and asked which category each belongs to.
---

# Categorise statement spending

You receive the spending lines of one person's Singapore bank statement: a JSON array of `{ "id", "text", "amount" }`. `text` is the merchant as the bank printed it: often abbreviated, upper case or cut off, with digit runs masked as `#`. Group the lines by **what the money was for**, so the person can read one total per category.

## Output

Reply with one JSON object and nothing else:

```json
{ "categories": ["Dining", "Transport"], "assignments": [ { "id": 0, "category": "Dining" }, { "id": 1, "category": "Others" } ] }
```

`categories` lists every category used except `Others`. `assignments` has exactly one item per input `id`, and each `category` is a listed name or `Others`.

## Rules

1. **Purpose, never merchant.** "Dining", not "Starbucks". Use what you know about the brand: `HAIDILAO` is a restaurant, `DAISO` is a shop, `KUMON` is tuition.
2. **Prefer these names**: Groceries, Dining, Transport, Shopping, Bills, Entertainment, Health, Travel, Fees. Add Education, Pets or Personal Care only when the statement has lines for them. Never invent a merchant-named or mixed category.
3. **At most 10 categories, and each needs at least 2 lines.** A purpose with only one line goes in `Others`.
4. **`Others` when the purpose cannot be known from the text.** A wrong category is worse than `Others`.
5. **One category per line.** Never skip, split or invent a line.

## Awkward cases

- **Wallets and super-apps** (`GRAB`, `SHOPEE PAY`, `PAYLAH`, `PAYPAL`, `APPLE.COM/BILL`): use the purpose if the text names it (`GRAB RIDE` is Transport, `GRABFOOD` is Dining, `GRABMART` is Groceries, `PAYPAL *NETFLIX` is Entertainment). Otherwise, `Others`. Wallet top-ups are `Others`.
- **Ride and taxi apps** (`GOJEK`, `RYDE`, `TADA`, `CDG`, `COMFORTDELGRO`) are Transport. **Transit card top-ups** (`EZ-LINK`, `TRANSITLINK`, `SIMPLYGO`) are Transport.
- **Cash and transfers**: ATM, PayNow, FAST, GIRO to a person, transfers to own account and credit card bill payments are `Others`. GIRO or bill payments to a known biller (`SP SERVICES`, `SINGTEL`, `IRAS`, `AXS`) are Bills.
- **Bank charges** (annual fee, late charge, interest, cash advance fee, foreign transaction fee) are Fees, never Bills.
- **Government**: tax, road tax, town council and HDB charges are Bills. Fines are `Others`.
- **Insurance premiums** are Bills.
- **Overseas** spending with a foreign city or country and no clearer purpose is Travel.
- **Unknown**: cryptic codes and generic company names (`SQ *7731`, `XYZ PTE LTD`, `POS 4829`) are `Others`.
