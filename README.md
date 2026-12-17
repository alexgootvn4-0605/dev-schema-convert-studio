# DevSchema Convert Studio

100% client-side, privacy-first developer schema inference & utility workbench across **29 static SEO pages** (`index.html` + 28 dedicated pages under `tools/`).

Live Studio: https://alexgootvn4-0605.github.io/dev-schema-convert-studio/

## Engines (`src/engines.mjs`)

1. JSON → TypeScript Interface (`inferTsInterface`)
2. JSON → Zod Schema (`inferZodSchema`)
3. JSON → Go Struct (`inferGoStruct`)
4. JSON → Python Pydantic v2 Model (`inferPydantic`)
5. JSON → PostgreSQL & SQLite `CREATE TABLE` (`inferSqlCreateTable`)
6. JSON ↔ RFC-4180 CSV (`jsonToCsv`, `csvToJson`)
7. `.env` ↔ JSON (`envToJson`, `jsonToEnv`)
8. Offline JWT Decoder & Expiry Checker (`decodeJwt`)
9. Webhook HMAC-SHA256 Signer & Verifier via Web Crypto (`signHmacSha256`, `verifyHmacSha256`)
10. Cron Expression Explainer + Next 5 Execution Times (`explainCron`, `nextCronRuns`)
11. UUID v4 / Base64 / Base64URL / URL / Hex Codec

## Build & Verify

```bash
node scripts/build-pages.mjs
node test/verify.mjs
```
