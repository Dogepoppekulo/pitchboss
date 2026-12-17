---
trigger: model_decision
description: Rules for external Data Pack JSON schemas, real-world database ETL script, and runtime override packs.
---

# Data Pack & Real-World Database Rules

- This project is a personal, non-commercial build using a compiled real-world football database (`src/data-loader/real-world-db.json`) generated from open online datasets via `scripts/build-real-db.mjs` (`npm run data:sync`).
- Optional user Data Packs must conform to `datapacks/schema/datapack.schema.json` and are validated at runtime by `src/data-loader/datapack-loader.ts`.
