# Studio 13 projects

Standalone release 13.0 reads older baselines from 6.0 onward. Run node site/stack-check.mjs variantlab museumtrail processlab pricebook after building the website.

| Starter | Runtime | First check |
| --- | --- | --- |
| VariantLab | FastAPI + DuckDB, 8069 | Compare independent conversion counts and export CSV. The sample difference is five percentage points. |
| MuseumTrail | Flask + SQLite, 8070 | Publish three stops, navigate the guide, save a draft revision locally. This single-curator demo has no access control. |
| ProcessLab | Go + SQLite, 8098 | Compare FCFS, SJF and round robin for zero arrival times. The simulation has a 500 tick limit. |
| PriceBook | Spring Boot + PostgreSQL, 8101 and 55440 | Publish one dated SKU price and query history. Duplicate dates conflict. Run python check.py against a disposable local database. |
