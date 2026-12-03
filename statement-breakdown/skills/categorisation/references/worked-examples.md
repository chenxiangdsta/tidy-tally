# Worked examples

## Example 1: many merchants, one purpose

Input:

```json
[
  { "id": 0, "text": "TOAST BOX - TAMPINES", "amount": 6.4 },
  { "id": 1, "text": "YA KUN KAYA TOAST", "amount": 5.2 },
  { "id": 2, "text": "GRABFOOD*KFC", "amount": 18.9 },
  { "id": 3, "text": "KOPITIAM #2207", "amount": 4.5 },
  { "id": 4, "text": "BUS/MRT ######", "amount": 1.89 },
  { "id": 5, "text": "GRAB RIDE", "amount": 14.6 },
  { "id": 6, "text": "FAIRPRICE FINEST", "amount": 82.35 },
  { "id": 7, "text": "SHENG SIONG SUPERMARKET", "amount": 41.1 }
]
```

Output:

```json
{
  "categories": ["Dining", "Transport", "Groceries"],
  "assignments": [
    { "id": 0, "category": "Dining" },
    { "id": 1, "category": "Dining" },
    { "id": 2, "category": "Dining" },
    { "id": 3, "category": "Dining" },
    { "id": 4, "category": "Transport" },
    { "id": 5, "category": "Transport" },
    { "id": 6, "category": "Groceries" },
    { "id": 7, "category": "Groceries" }
  ]
}
```

Why: two cafés, a food-delivery order and a food court are all **Dining**. Do not make "Toast Box" or "GrabFood" categories. `GRABFOOD` is Dining and `GRAB RIDE` is Transport, because the text says what was bought.

## Example 2: when to use Others

Input:

```json
[
  { "id": 0, "text": "NETFLIX.COM", "amount": 17.98 },
  { "id": 1, "text": "SPOTIFY P1A2B3", "amount": 11.98 },
  { "id": 2, "text": "ATM WITHDRAWAL", "amount": 100.0 },
  { "id": 3, "text": "PAYNOW TO J TAN", "amount": 45.0 },
  { "id": 4, "text": "SQ *7731", "amount": 10.0 },
  { "id": 5, "text": "GUARDIAN HEALTH", "amount": 23.5 }
]
```

Output:

```json
{
  "categories": ["Entertainment"],
  "assignments": [
    { "id": 0, "category": "Entertainment" },
    { "id": 1, "category": "Entertainment" },
    { "id": 2, "category": "Others" },
    { "id": 3, "category": "Others" },
    { "id": 4, "category": "Others" },
    { "id": 5, "category": "Others" }
  ]
}
```

Why: the ATM withdrawal and the PayNow transfer have no known purpose. `SQ *7731` gives no clue. `GUARDIAN HEALTH` is clearly Health, but it is the only Health line, so it goes in **Others** rather than making a one-line category.

## Example 3: what not to do

Wrong:

```json
{ "categories": ["Starbucks", "Grab", "Misc Shopping and Food"], "assignments": [] }
```

Three mistakes: categories named after merchants ("Starbucks", "Grab"), a vague mixed category ("Misc Shopping and Food"), and an `assignments` list that skips lines. Use purpose names, keep categories distinct, use `Others` for what does not fit, and assign every line exactly once.
