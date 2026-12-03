# Tidy Tally

Upload one CSV bank statement and see total spending and spend per category, with the categories inferred by an AI model. This repo holds the three plans for the product. No product code yet.

| Plan | File |
|---|---|
| Design plan | `wiki/statement-breakdown-design.html` |
| Architecture plan | `wiki/statement-breakdown-architecture.html` |
| Dev split (vertical slices for 2 devs) | `wiki/statement-breakdown-dev-split.html` |

Plain static HTML with no build step. To read them locally:

```
python -m http.server 5174 -d wiki
```

Then open http://localhost:5174.
