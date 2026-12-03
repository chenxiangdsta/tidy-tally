Eval set "blind": 69 lines, model deepseek-v4.1-flash, 1 runs per variant.

| Variant | Accuracy | Grouping F1 | Others caught | Wrongly in Others | Same answer both runs | Categories | Prompt | Avg time |
|---|---|---|---|---|---|---|---|---|
| v1-current | 86% | 83% | 100% | 3% | n/a | 10 | 8.8k | 96.3 s |
| v2-lean | 77% | 85% | 88% | 0% | n/a | 10 | 2.3k | 61.7 s |
| v3-closed-list | 88% | 77% | 100% | 13% | n/a | 9 | 8.8k | 81.7 s |
| v4-compact | 93% | 85% | 100% | 8% | n/a | 10 | 2.6k | 101.5 s |

### v1-current

Categories (run 1): Groceries, Dining, Transport, Shopping, Bills, Entertainment, Health & Beauty, Education, Travel, Fees
Unmapped names: Health & Beauty

Misses (run 1):
- FULLERTON HEALTH: expected Health, got Health & Beauty
- Q&M DENTAL: expected Health, got Health & Beauty
- SEPHORA: expected Shopping, got Health & Beauty
- PURE FITNESS: expected Health, got Health & Beauty
- MOUNT PLEASANT VET: expected Pets, got Health & Beauty
- PET LOVERS CENTRE: expected Pets, got Shopping
- MOUNT ELIZABETH HOSP: expected Health, got Health & Beauty
- EMPIRE BARBERS: expected Personal Care, got Health & Beauty
- QB HOUSE: expected Personal Care, got Health & Beauty
- UNITY PHARMACY: expected Health, got Health & Beauty

### v2-lean

Categories (run 1): Dining, Groceries, Transport, Shopping, Health & Beauty, Bills & Fees, Entertainment, Education, Travel, Pets
Unmapped names: Health & Beauty, Bills & Fees

Misses (run 1):
- AXS PTE LTD: expected Bills, got Bills & Fees
- FULLERTON HEALTH: expected Health, got Health & Beauty
- M1 LIMITED: expected Bills, got Bills & Fees
- Q&M DENTAL: expected Health, got Health & Beauty
- GREAT EASTERN LIFE: expected Bills, got Bills & Fees
- SEPHORA: expected Shopping, got Health & Beauty
- CASH ADVANCE FEE: expected Fees, got Bills & Fees
- PURE FITNESS: expected Health, got Health & Beauty
- MOUNT ELIZABETH HOSP: expected Health, got Health & Beauty
- PRUDENTIAL: expected Bills, got Bills & Fees
- EMPIRE BARBERS: expected Personal Care, got Health & Beauty
- INTEREST CHARGE: expected Fees, got Bills & Fees
- QB HOUSE: expected Personal Care, got Health & Beauty
- MYREPUBLIC: expected Bills, got Bills & Fees
- UNITY PHARMACY: expected Health, got Health & Beauty
- BILL PAYMENT - CITI CARD: expected Others, got Bills & Fees

### v3-closed-list

Categories (run 1): Groceries, Dining, Transport, Shopping, Bills, Entertainment, Health, Travel, Fees

Misses (run 1):
- COURSERA: expected Education, got Others
- KUMON: expected Education, got Others
- SKILLSFUTURE: expected Education, got Others
- NUS: expected Education, got Others
- MOUNT PLEASANT VET: expected Pets, got Health
- PET LOVERS CENTRE: expected Pets, got Shopping
- EMPIRE BARBERS: expected Personal Care, got Others
- QB HOUSE: expected Personal Care, got Others

### v4-compact

Categories (run 1): Groceries, Dining, Transport, Shopping, Bills, Entertainment, Health, Travel, Fees, Education

Misses (run 1):
- MOUNT PLEASANT VET: expected Pets, got Others
- HDB CARPARK: expected Transport, got Bills
- PET LOVERS CENTRE: expected Pets, got Others
- EMPIRE BARBERS: expected Personal Care, got Others
- QB HOUSE: expected Personal Care, got Others
