Eval set "main": 63 lines, model deepseek-v4.1-flash, 2 runs per variant.

| Variant | Accuracy | Grouping F1 | Others caught | Wrongly in Others | Same answer both runs | Categories | Prompt | Avg time |
|---|---|---|---|---|---|---|---|---|
| v1-current | 100% | 98% | 100% | 0% | 98% | 9 | 8.8k | 43.8 s |
| v2-lean | 98% | 90% | 89% | 0% | 100% | 9 | 2.3k | 27.2 s |
| v3-closed-list | 100% | 97% | 100% | 0% | 100% | 9 | 8.8k | 34.7 s |
| v4-compact | 100% | 97% | 100% | 0% | 100% | 9 | 2.6k | 48.8 s |

### v1-current

Categories (run 1): Dining, Transport, Groceries, Shopping, Bills, Entertainment, Health, Travel, Fees

Misses (run 1):
- none

### v2-lean

Categories (run 1): Dining, Groceries, Transport, Shopping, Bills, Entertainment, Health, Travel, Fees

Misses (run 1):
- GRAB: expected Others, got Transport

### v3-closed-list

Categories (run 1): Groceries, Dining, Transport, Shopping, Bills, Entertainment, Health, Travel, Fees

Misses (run 1):
- none

### v4-compact

Categories (run 1): Dining, Health, Travel, Entertainment, Fees, Transport, Bills, Shopping, Groceries

Misses (run 1):
- none
