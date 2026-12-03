# Awkward cases

Bank statement text is messy. Use these rules for the lines that are not obvious.

## Payment wallets and super-apps

`GRAB`, `SHOPEE PAY`, `PAYLAH`, `PAYPAL`, `APPLE.COM/BILL`, `GOOGLE`.

- When the text says what was bought, use that: `GRAB RIDE` and `GRABCAR` go in Transport. `GRABFOOD` goes in Dining. `GRABMART` goes in Groceries. `PAYPAL *NETFLIX` goes in Entertainment.
- `GOJEK` and `COMFORTDELGRO` are ride and taxi services, not wallets. They go in Transport even with no other text.
- When it does not (plain `GRAB`, `PAYPAL`, `SHOPEEPAY TOPUP`), use `Others`. Do not guess.
- A wallet **top-up** is moving money, not spending on a purpose. It goes in `Others`.

## Cash and transfers

- `ATM`, `CASH WITHDRAWAL`, `NETS CASH`: the purpose is unknown. Use `Others`.
- `PAYNOW`, `FAST TRANSFER`, `FUND TRANSFER`, `GIRO` to a person or an unnamed account: use `Others`. It may be the person moving money between their own accounts, which is not spending.
- `GIRO` to a known biller (`SP SERVICES`, `SINGTEL`, `TOWN COUNCIL`, `IRAS`) is a bill. Use Bills.
- Credit card bill payments (`PAYMENT - THANK YOU`, `CARD PAYMENT`) are transfers. Use `Others`.

## Fees, interest and charges

`ANNUAL FEE`, `LATE CHARGE`, `FINANCE CHARGE`, `INTEREST`, `SERVICE FEE`, `FOREIGN TXN FEE`.

- Group them as **Fees** if there are at least 2 lines. Otherwise use `Others`.
- Never mix them into Bills: fees are what the bank charges, bills are what the person chose to pay for.

## Government and tax

`IRAS`, `ICA`, `LTA` (road tax), `HDB`, `CPF`: use Bills, unless the text clearly shows a fine (`LTA FINE`, `SUMMONS`), which goes in `Others`.

## Unknown merchants

Cryptic merchant codes (`SQ *7731`, `KR8 TRADING`, `ABC PTE LTD`) with no clue about what was sold go in `Others`. A company name alone (`PTE LTD`, `ENTERPRISE`, `TRADING`) is not enough to guess a purpose.

## Overseas spending

Text with a foreign city or country (`BANGKOK`, `KUALA LUMPUR`, `TOKYO JP`) and no other clue goes in Travel. If the purpose is clear (`7-ELEVEN BANGKOK`), using the purpose (Groceries) or Travel are both acceptable. Pick one approach and use it for the whole statement.
