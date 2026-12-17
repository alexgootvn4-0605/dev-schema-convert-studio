import { mkdir, writeFile, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TOOLS_DIR = path.join(ROOT, "tools");
const BASE_URL = "https://alexgootvn4-0605.github.io/dev-schema-convert-studio";

const ECOSYSTEM_LINKS = [
  {
    name: "AI & Cloud Cost Calculator",
    url: "https://alexgootvn4-0605.github.io/ai-cloud-cost-calculator/",
    desc: "Compare LLM API token spend, GPU cloud pricing & RAG costs.",
  },
  {
    name: "OpenAPI to MCP Studio",
    url: "https://alexgootvn4-0605.github.io/openapi-to-mcp-studio/",
    desc: "Convert OpenAPI 3.x specs into production MCP tool servers.",
  },
  {
    name: "DevIntel Security Audits",
    url: "https://alexgootvn4-0605.github.io/devintel-security-audits/",
    desc: "OWASP API, KEV/CVE & dependency security audit checklists.",
  },
  {
    name: "DevIntel Digital Store (Payhip)",
    url: "https://payhip.com/DevIntelStore",
    desc: "Download production starter kits, datasets & engineering packs.",
  },
];

const PAGES = [
  {
    slug: "json-to-typescript",
    toolId: "json-ts",
    category: "Schema Inference",
    title: "JSON to TypeScript Interface Converter (Offline)",
    metaDesc: "Convert nested JSON payloads and object arrays into strict TypeScript interfaces and union types 100% client-side.",
    h1: "JSON to TypeScript Interface Converter",
    lead: "Paste any API response or config JSON to infer nested TypeScript interfaces, optional keys across arrays, and readonly types locally.",
    preset: { rootName: "ApiResponse", readonly: false },
    mapping: [
      ["string", "string", "UTF-8 strings"],
      ["integer / float", "number", "Unified JS number"],
      ["array of objects", "Item[]", "Merges keys; missing keys become optional (?)"],
      ["null / mixed", "T | null", "Exact union preserved"],
    ],
  },
  {
    slug: "json-to-zod",
    toolId: "json-zod",
    category: "Schema Inference",
    title: "JSON to Zod Schema Generator (With z.infer & Formats)",
    metaDesc: "Generate runtime Zod validation schemas with .email(), .uuid(), .url(), and .datetime() refinements from JSON in your browser.",
    h1: "JSON to Zod Schema Generator",
    lead: "Turn raw JSON payloads into strict TypeScript Zod schemas complete with runtime format checks and exported z.infer<> types.",
    preset: { rootName: "Payload", smartFormats: true },
    mapping: [
      ["UUID / Email / URL", "z.string().uuid() / .email() / .url()", "Auto-detected when smart formats enabled"],
      ["ISO-8601 timestamp", "z.string().datetime()", "Matches RFC-3339 / ISO timestamps"],
      ["integer vs float", "z.number().int() / z.number()", "Distinguishes whole integers"],
      ["nullable field", ".nullable()", "Preserves explicit nullability"],
    ],
  },
  {
    slug: "json-to-go-struct",
    toolId: "json-go",
    category: "Schema Inference",
    title: "JSON to Go Struct Converter (With json Tags & Acronyms)",
    metaDesc: "Generate idiomatic Go structs with json omitempty tags, normalized ID/URL/API acronyms, and pointer fields offline.",
    h1: "JSON to Go Struct Converter",
    lead: "Convert JSON objects into idiomatic Go structs with exported PascalCase fields, json struct tags, and slice/pointer inference.",
    preset: { rootName: "EventPayload", packageName: "models", omitempty: true },
    mapping: [
      ["integer", "int64", "64-bit safe integer"],
      ["float", "float64", "IEEE-754 double"],
      ["optional / nullable", "*T", "Pointer type with ,omitempty"],
      ["id / url / api", "ID / URL / API", "Idiomatic Go initialisms"],
    ],
  },
  {
    slug: "json-to-pydantic",
    toolId: "json-pydantic",
    category: "Schema Inference",
    title: "JSON to Python Pydantic v2 Model Generator",
    metaDesc: "Generate Python 3.11+ Pydantic v2 BaseModel classes with Field(alias=...) and union types locally in browser.",
    h1: "JSON to Python Pydantic v2 Model",
    lead: "Infer clean Pydantic v2 BaseModel classes with snake_case attributes, camelCase JSON aliases, and PEP 604 unions.",
    preset: { rootName: "WebhookEvent" },
    mapping: [
      ["camelCase key", "Field(..., alias='camelCase')", "Preserves JSON serialization wire format"],
      ["optional field", "T | None = None", "Safe default for partial array items"],
      ["nested object", "NestedModel(BaseModel)", "Emits topological class hierarchy"],
      ["array", "list[Item]", "Python 3.11+ built-in generic"],
    ],
  },
  {
    slug: "json-to-sql",
    toolId: "json-sql",
    category: "Database DDL",
    title: "JSON to PostgreSQL & SQLite CREATE TABLE Generator",
    metaDesc: "Generate PostgreSQL or SQLite CREATE TABLE DDL statements with UUID, TIMESTAMPTZ, JSONB, and NOT NULL inference.",
    h1: "JSON to SQL CREATE TABLE Generator",
    lead: "Convert JSON objects or record arrays into ready-to-run PostgreSQL or SQLite CREATE TABLE statements in one click.",
    preset: { tableName: "events", dialect: "postgres" },
    mapping: [
      ["id (int)", "BIGINT PRIMARY KEY / INTEGER PRIMARY KEY", "Auto-detects id primary key"],
      ["UUID string", "UUID / TEXT", "PostgreSQL native UUID type"],
      ["ISO datetime", "TIMESTAMPTZ / TEXT", "Timezone-aware timestamp in Postgres"],
      ["nested object/array", "JSONB / TEXT", "Structured binary JSON in Postgres"],
    ],
  },
  {
    slug: "json-to-postgres-ddl",
    toolId: "json-sql",
    category: "Database DDL",
    title: "JSON to PostgreSQL DDL Schema Builder (JSONB & TIMESTAMPTZ)",
    metaDesc: "Turn JSON API payloads into PostgreSQL CREATE TABLE schemas with JSONB, UUID, DOUBLE PRECISION, and TIMESTAMPTZ.",
    h1: "JSON to PostgreSQL DDL Builder",
    lead: "Preconfigured for PostgreSQL 16+ column types: UUID, TIMESTAMPTZ, DOUBLE PRECISION, BOOLEAN, and JSONB.",
    preset: { tableName: "api_records", dialect: "postgres" },
    mapping: [
      ["boolean", "BOOLEAN", "Native Postgres boolean"],
      ["float", "DOUBLE PRECISION", "64-bit floating point"],
      ["nested JSON", "JSONB", "Indexable binary JSON column"],
      ["nullable", "Omitted NOT NULL", "Allows SQL NULL values"],
    ],
  },
  {
    slug: "json-to-sqlite-schema",
    toolId: "json-sql",
    category: "Database DDL",
    title: "JSON to SQLite Table Schema Generator",
    metaDesc: "Convert JSON samples into clean SQLite CREATE TABLE DDL using INTEGER, REAL, and TEXT affinity rules.",
    h1: "JSON to SQLite Table Schema Generator",
    lead: "Preconfigured for SQLite 3 storage classes (INTEGER, REAL, TEXT) with automatic primary key detection.",
    preset: { tableName: "local_items", dialect: "sqlite" },
    mapping: [
      ["integer / boolean", "INTEGER", "SQLite integer affinity"],
      ["float", "REAL", "SQLite floating-point affinity"],
      ["string / timestamp", "TEXT", "UTF-8 string / ISO-8601 text"],
      ["nested JSON", "TEXT", "Compatible with SQLite json1 functions"],
    ],
  },
  {
    slug: "json-to-csv",
    toolId: "json-csv",
    category: "Data Conversion",
    title: "JSON Array to RFC-4180 CSV Converter",
    metaDesc: "Flatten nested JSON arrays into RFC-4180 compliant CSV with proper quote escaping, multiline cells, and custom delimiters.",
    h1: "JSON to RFC-4180 CSV Converter",
    lead: "Export nested JSON records into spreadsheet-ready RFC-4180 CSV with dot-notation flattening and double-quote escaping.",
    preset: { direction: "json2csv", delimiter: "," },
    mapping: [
      ["nested object", "parent.child column", "Dot-flattens arbitrary nesting depth"],
      ["commas & quotes", "\"quoted \"\"text\"\"\"", "Strict RFC-4180 double-quote escaping"],
      ["embedded newlines", "Preserved inside quotes", "Excel & Google Sheets compatible"],
      ["nested array", "JSON stringified cell", "Prevents data loss on array values"],
    ],
  },
  {
    slug: "csv-to-json",
    toolId: "json-csv",
    category: "Data Conversion",
    title: "RFC-4180 CSV to Typed JSON Converter",
    metaDesc: "Parse RFC-4180 CSV files with multiline quoted fields and escaped quotes into clean typed JSON arrays offline.",
    h1: "RFC-4180 CSV to JSON Converter",
    lead: "State-machine CSV parser that handles quoted commas, escaped double quotes, CRLF/LF line endings, and automatic number/boolean typing.",
    preset: { direction: "csv2json", delimiter: ",", inferTypes: true },
    mapping: [
      ["123 / 4.5", "number", "Coerced when Infer CSV types is active"],
      ["true / false", "boolean", "Mapped to JSON booleans"],
      ["\"a, \"\"b\"\"\"", "\"a, \\\"b\\\"\"", "Unescapes RFC-4180 doubled quotes"],
      ["empty cell", "\"\"", "Preserved cleanly per header column"],
    ],
  },
  {
    slug: "env-to-json",
    toolId: "env-json",
    category: "Config & Secrets",
    title: ".env File to JSON Converter (Offline & Private)",
    metaDesc: "Convert .env environment files with export prefixes, multiline quotes, and comments to JSON locally without uploading secrets.",
    h1: ".env to JSON Converter",
    lead: "Safely parse dotenv files containing secrets in your browser memory—handles export keywords, escaped newlines, and comments.",
    preset: { direction: "env2json", coerce: false },
    mapping: [
      ["export KEY=val", "\"KEY\": \"val\"", "Strips shell export prefix"],
      ["# comment", "Ignored", "Skips full-line & trailing unquoted comments"],
      ["\"line1\\nline2\"", "Multiline decoded", "Unescapes \\n, \\r, \\t, \\\" in double quotes"],
      ["'literal'", "Raw literal", "Preserves single-quoted values verbatim"],
    ],
  },
  {
    slug: "json-to-env",
    toolId: "env-json",
    category: "Config & Secrets",
    title: "JSON Config to .env File Generator",
    metaDesc: "Flatten nested JSON configuration objects into UPPER_SNAKE_CASE .env variables with safe shell quoting.",
    h1: "JSON to .env File Generator",
    lead: "Transform structured JSON config into flat .env key=value lines with automatic escaping for spaces, hashes, and newlines.",
    preset: { direction: "json2env" },
    mapping: [
      ["nested.key", "NESTED_KEY=...", "Flattens & uppercases keys"],
      ["spaces / # / =", "Double-quoted", "Automatically quotes unsafe shell chars"],
      ["null / undefined", "KEY=", "Emits empty assignment"],
      ["arrays", "JSON stringified", "Preserves list values safely"],
    ],
  },
  {
    slug: "jwt-decoder-offline",
    toolId: "jwt-decode",
    category: "Auth & Security",
    title: "Offline JWT Decoder & Expiry Checker",
    metaDesc: "Decode JWT headers and claims offline in your browser. Inspect exp, nbf, iat timestamps and alg=none warnings safely.",
    h1: "Offline JWT Decoder & Expiry Checker",
    lead: "Never paste production Bearer tokens into third-party servers. Decode Base64URL JWTs and check expiry locally in-browser.",
    preset: {},
    mapping: [
      ["header", "Decoded JSON", "Extracts alg, typ, kid metadata"],
      ["exp / nbf / iat", "ISO-8601 + countdown", "Checks validity against current clock"],
      ["alg=none", "Security warning", "Flags unsigned token headers"],
      ["Bearer prefix", "Auto-stripped", "Paste full Authorization header directly"],
    ],
  },
  {
    slug: "jwt-expiration-checker",
    toolId: "jwt-decode",
    category: "Auth & Security",
    title: "JWT Expiration (exp) & Not-Before (nbf) Inspector",
    metaDesc: "Instantly verify whether a JWT token is valid, expired, or not yet active (nbf) with human-readable UTC timestamps.",
    h1: "JWT Expiration & Claims Inspector",
    lead: "Check token TTL, remaining lifetime, and UTC timestamp conversions for iat, nbf, exp, and auth_time claims offline.",
    preset: {},
    mapping: [
      ["exp <= now", "expired", "Shows exact elapsed time since expiry"],
      ["nbf > now", "not_yet_valid", "Shows wait time until activation"],
      ["exp > now", "valid", "Shows remaining TTL countdown"],
      ["no exp claim", "no_exp", "Flags non-expiring tokens"],
    ],
  },
  {
    slug: "webhook-hmac-sha256-verifier",
    toolId: "hmac-sha256",
    category: "Auth & Security",
    title: "Webhook HMAC-SHA256 Signer & Verifier (Web Crypto)",
    metaDesc: "Compute and constant-time verify HMAC-SHA256 webhook signatures in hex, sha256=hex, and base64 using browser Web Crypto API.",
    h1: "Webhook HMAC-SHA256 Signer & Verifier",
    lead: "Debug GitHub, Stripe, Slack, and custom webhook signatures locally using native browser crypto.subtle HMAC-SHA256.",
    preset: { format: "sha256-hex" },
    mapping: [
      ["hex", "64-char lowercase hex", "Standard raw digest output"],
      ["sha256-hex", "sha256=<hex>", "GitHub X-Hub-Signature-256 format"],
      ["base64", "44-char base64", "Svix / Standard Webhooks style"],
      ["verification", "Constant-time compare", "Checks against hex, prefixed, and base64"],
    ],
  },
  {
    slug: "github-webhook-signature-verifier",
    toolId: "hmac-sha256",
    category: "Auth & Security",
    title: "GitHub X-Hub-Signature-256 Webhook Verifier",
    metaDesc: "Verify GitHub webhook X-Hub-Signature-256 headers against raw JSON bodies and shared secrets completely offline.",
    h1: "GitHub X-Hub-Signature-256 Verifier",
    lead: "Preconfigured for GitHub's sha256=<hex> signature header so you can validate webhook payloads without leaking secrets.",
    preset: { format: "sha256-hex" },
    mapping: [
      ["Header", "X-Hub-Signature-256", "Expects sha256=<64-hex-chars>"],
      ["Body", "Raw UTF-8 payload", "Must match exact byte body without reformatting"],
      ["Hash", "HMAC-SHA256", "Computed locally via SubtleCrypto"],
      ["Secret", "Stays in RAM", "Never logged or transmitted"],
    ],
  },
  {
    slug: "stripe-webhook-signature-tester",
    toolId: "hmac-sha256",
    category: "Auth & Security",
    title: "Stripe-Style Timestamped Webhook HMAC-SHA256 Tester",
    metaDesc: "Sign and verify t=<timestamp>.<payload> webhook signatures locally using Web Crypto HMAC-SHA256.",
    h1: "Stripe-Style Timestamped HMAC Tester",
    lead: "Enter a Unix timestamp in the Stripe t= field to compute the exact v1 HMAC-SHA256 digest over t.<payload>.",
    preset: { format: "hex", stripeTimestamp: "1765965000" },
    mapping: [
      ["Signed string", "<timestamp>.<raw_body>", "Matches Stripe-Signature v1 scheme"],
      ["Output", "Lowercase hex", "Compare directly against v1=..."],
      ["Replay guard", "Timestamp prefix", "Prevents stale body replay"],
      ["Runtime", "Web Crypto API", "Zero third-party crypto dependencies"],
    ],
  },
  {
    slug: "cron-expression-parser",
    toolId: "cron-parser",
    category: "Scheduling",
    title: "Cron Expression Parser & Human Explainer",
    metaDesc: "Explain 5-field cron schedules and @daily/@hourly aliases in plain English and preview the next 5 UTC execution timestamps.",
    h1: "Cron Expression Parser & Explainer",
    lead: "Decode complex cron strings with step values (*/15), ranges (9-17), and weekday names (MON-FRI) into clear schedules.",
    preset: { count: 5 },
    mapping: [
      ["*/15", "Every 15 units", "Step interval syntax"],
      ["9-17", "Inclusive range", "Business hours filter"],
      ["MON-FRI / JAN-DEC", "Named atoms", "Case-insensitive month & weekday names"],
      ["@daily / @hourly", "Macros supported", "Expands standard Vixie cron aliases"],
    ],
  },
  {
    slug: "cron-next-run-calculator",
    toolId: "cron-parser",
    category: "Scheduling",
    title: "Cron Next 5 Execution Times Calculator (UTC)",
    metaDesc: "Calculate the next 5 to 20 UTC execution dates for any 5-field Unix cron expression instantly in your browser.",
    h1: "Cron Next Run Calculator",
    lead: "Preview upcoming UTC trigger timestamps for CI/CD workflows, Kubernetes CronJobs, and Linux crontabs before deploying.",
    preset: { count: 5, sampleInput: "0 2 * * 1-5" },
    mapping: [
      ["0 2 * * 1-5", "02:00 UTC Mon–Fri", "Standard weekday nightly job"],
      ["DOM + DOW", "POSIX OR semantics", "Matches if either day-of-month or weekday matches"],
      ["Output format", "ISO-8601 UTC", "Exact Z-suffixed timestamps"],
      ["Horizon", "Up to 4 years", "Handles Feb 29 & sparse annual crons"],
    ],
  },
  {
    slug: "uuid-v4-generator",
    toolId: "codec-uuid",
    category: "Encoders & IDs",
    title: "Batch RFC-4122 UUID v4 Generator (CSPRNG)",
    metaDesc: "Generate 1 to 100 cryptographically random RFC-4122 version 4 UUIDs using browser crypto.getRandomValues().",
    h1: "Batch UUID v4 Generator",
    lead: "Mint cryptographically random v4 UUIDs locally via Web Crypto CSPRNG—ideal for database seeds, test fixtures, and trace IDs.",
    preset: { operation: "uuid-v4", uuidCount: 10 },
    mapping: [
      ["Entropy", "crypto.getRandomValues", "122 random bits per UUID"],
      ["Version nibble", "4 (0100)", "RFC-4122 section 4.4 compliant"],
      ["Variant bits", "10xx", "Standard DCE 1.1 variant"],
      ["Batch size", "1–100 per click", "Copy or download as .txt"],
    ],
  },
  {
    slug: "base64-encoder-decoder",
    toolId: "codec-uuid",
    category: "Encoders & IDs",
    title: "UTF-8 Base64 Encoder & Decoder (Offline)",
    metaDesc: "Encode and decode UTF-8 text (including Unicode/emoji) to standard Base64 without garbled multi-byte characters.",
    h1: "UTF-8 Base64 Encoder & Decoder",
    lead: "Unlike naive window.btoa(), this codec encodes UTF-8 byte streams via TextEncoder so multi-byte characters never throw errors.",
    preset: { operation: "b64-enc" },
    mapping: [
      ["Alphabet", "A-Z a-z 0-9 + / =", "Standard RFC-4648 Base64"],
      ["Unicode safety", "TextEncoder UTF-8", "Full emoji & CJK support"],
      ["Padding", "= preserved", "Strict decode validation"],
      ["Privacy", "100% local", "Safe for API keys & Basic Auth headers"],
    ],
  },
  {
    slug: "base64url-jwt-codec",
    toolId: "codec-uuid",
    category: "Encoders & IDs",
    title: "Base64URL Encoder & Decoder (RFC-4648 §5)",
    metaDesc: "Convert strings to and from URL-safe Base64URL (- and _ without = padding) used by JWT, OAuth PKCE, and WebAuthn.",
    h1: "Base64URL Encoder & Decoder",
    lead: "Encode and decode unpadded URL-safe Base64URL strings for JWT claims, OAuth 2.0 PKCE verifiers, and WebAuthn challenges.",
    preset: { operation: "b64u-enc" },
    mapping: [
      ["+ and /", "Replaced by - and _", "Safe in URLs and filenames"],
      ["= padding", "Omitted on encode", "Auto-padded on decode"],
      ["Use cases", "JWT, PKCE, JWK", "RFC-7515 / RFC-7636 standard"],
      ["UTF-8", "Strict TextDecoder", "Detects invalid byte sequences"],
    ],
  },
  {
    slug: "url-percent-encoder-decoder",
    toolId: "codec-uuid",
    category: "Encoders & IDs",
    title: "URL / Query Parameter Percent Encoder & Decoder",
    metaDesc: "Safely percent-encode and decode URL query parameter values using RFC-3986 encodeURIComponent.",
    h1: "URL Percent Encoder & Decoder",
    lead: "Escape reserved URL characters (?, &, =, #, /, spaces) for query strings, OAuth redirect URIs, and webhook callbacks.",
    preset: { operation: "url-enc" },
    mapping: [
      ["Space", "%20", "Strict component encoding"],
      ["Reserved chars", "%3F %26 %3D", "Escapes ?, &, =, /, :"],
      ["Unicode", "UTF-8 percent bytes", "Multi-byte safe"],
      ["Decode", "decodeURIComponent", "Rejects malformed % sequences"],
    ],
  },
  {
    slug: "hex-utf8-converter",
    toolId: "codec-uuid",
    category: "Encoders & IDs",
    title: "Hexadecimal to UTF-8 String Converter",
    metaDesc: "Convert UTF-8 text to lowercase hexadecimal bytes or decode hex dumps (with spaces, colons, or 0x prefix) back to text.",
    h1: "Hexadecimal ↔ UTF-8 Converter",
    lead: "Inspect raw UTF-8 byte representations in hex or decode 0x-prefixed and colon-delimited hex strings back into readable text.",
    preset: { operation: "hex-enc" },
    mapping: [
      ["0x prefix", "Auto-stripped", "Supports 0xdeadbeef or raw hex"],
      ["Separators", "Spaces & colons ignored", "Accepts AA:BB:CC dumps"],
      ["Validation", "Even-length strict hex", "Flags invalid nibbles immediately"],
      ["Encoding", "UTF-8 byte stream", "Matches wire & hash outputs"],
    ],
  },
  {
    slug: "api-response-to-typescript-zod",
    toolId: "json-zod",
    category: "Workflows",
    title: "REST API Response to TypeScript + Zod Schema",
    metaDesc: "Turn real REST or GraphQL JSON responses into runtime Zod validators with inferred TypeScript types in one step.",
    h1: "API Response to TypeScript + Zod",
    lead: "Eliminate manual DTO boilerplate: infer Zod runtime validation and static TypeScript types together from any API sample.",
    preset: { rootName: "ApiResponse", smartFormats: true },
    mapping: [
      ["Schema + Type", "export const + export type", "Single source of truth via z.infer"],
      ["Optional array keys", ".optional()", "Detected across heterogeneous array items"],
      ["Refinements", ".uuid() / .email() / .datetime()", "Catches malformed API payloads at boundary"],
      ["Zero deps", "Pure TypeScript + Zod", "Ready for Next.js, tRPC & Hono"],
    ],
  },
  {
    slug: "openapi-payload-to-pydantic",
    toolId: "json-pydantic",
    category: "Workflows",
    title: "API JSON Payload to FastAPI Pydantic v2 Model",
    metaDesc: "Generate FastAPI-ready Python Pydantic v2 BaseModel schemas with Field aliases directly from API JSON payloads.",
    h1: "API Payload to FastAPI Pydantic v2",
    lead: "Scaffold FastAPI request and response models directly from sample JSON payloads—zero manual typing.",
    preset: { rootName: "FastApiPayload" },
    mapping: [
      ["BaseModel", "Pydantic v2 syntax", "Uses X | None instead of legacy Optional"],
      ["camelCase JSON", "snake_case + Field(alias=...)", "Pythonic attributes with exact JSON wire keys"],
      ["Nested objects", "Separate BaseModel classes", "Ordered cleanly for immediate import"],
      ["Lists", "list[SubModel]", "Supports nested object arrays"],
    ],
  },
  {
    slug: "json-array-flatten-csv",
    toolId: "json-csv",
    category: "Workflows",
    title: "Nested JSON Flattener & CSV Exporter",
    metaDesc: "Flatten deeply nested JSON API exports into tabular RFC-4180 CSV columns for Excel, BigQuery, and pandas.",
    h1: "Nested JSON Flattener & CSV Exporter",
    lead: "Convert nested API pagination arrays into flat, spreadsheet-safe CSV tables using dot-path column headers.",
    preset: { direction: "json2csv", delimiter: "," },
    mapping: [
      ["a.b.c", "a.b.c column", "Union of keys across all rows"],
      ["Missing keys", "Empty cell", "Maintains rectangular grid alignment"],
      ["Arrays", "JSON serialized", "Preserves tags/lists cleanly"],
      ["Semicolon / Tab", "Selectable delimiter", "Supports EU Excel & TSV exports"],
    ],
  },
  {
    slug: "dotenv-secrets-validator",
    toolId: "env-json",
    category: "Workflows",
    title: ".env Config Parser & JSON Export Validator",
    metaDesc: "Inspect and validate .env files locally by converting them to structured JSON with optional boolean/number type coercion.",
    h1: ".env Config Parser & Validator",
    lead: "Audit deployment .env files locally in RAM before pushing to Docker, Fly.io, or Kubernetes Secrets.",
    preset: { direction: "env2json", coerce: true },
    mapping: [
      ["true / false", "JSON boolean", "With Coerce bool/numbers enabled"],
      ["PORT=8080", "8080 (number)", "Verifies numeric port/timeout configs"],
      ["Escaped JSON", "Unescaped cleanly", "Handles JSON-in-env strings"],
      ["Zero upload", "Client-side only", "Credentials never leave your machine"],
    ],
  },
  {
    slug: "webhook-payload-hmac-signer",
    toolId: "hmac-sha256",
    category: "Workflows",
    title: "Client-Side Webhook Payload HMAC-SHA256 Signer",
    metaDesc: "Generate valid HMAC-SHA256 test signatures in hex, sha256=hex, or base64 for local webhook integration testing.",
    h1: "Webhook Payload HMAC-SHA256 Signer",
    lead: "Craft signed curl webhook test fixtures locally by generating exact hex, GitHub-prefixed, and base64 HMAC-SHA256 digests.",
    preset: { format: "hex" },
    mapping: [
      ["Algorithm", "HMAC-SHA256", "W3C SubtleCrypto native"],
      ["Outputs", "Hex + sha256= + Base64", "All 3 formats returned simultaneously"],
      ["Custom body", "Exact byte preservation", "Whitespace & newlines preserved"],
      ["Verification", "Optional signature check", "Confirms local receiver parity"],
    ],
  },
];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderEcosystemSection() {
  return `<section class="card">
  <h2>DevIntel Free Tools &amp; Ecosystem</h2>
  <p>Explore companion client-side engineering tools, security checklists, and starter kits:</p>
  <div class="grid-4">
    ${ECOSYSTEM_LINKS.map(
      (l) => `<a class="tool-card" href="${l.url}" target="_blank" rel="noopener">
      <strong>${escapeHtml(l.name)}</strong>
      <span>${escapeHtml(l.desc)}</span>
    </a>`
    ).join("\n    ")}
  </div>
</section>`;
}

function renderFooter(relRoot = "") {
  return `<footer class="footer">
  <div class="ecosystem-links">
    <a class="eco-pill" href="${relRoot}index.html">Studio Home</a>
    ${ECOSYSTEM_LINKS.map(
      (l) => `<a class="eco-pill" href="${l.url}" target="_blank" rel="noopener">${escapeHtml(l.name)}</a>`
    ).join("\n    ")}
  </div>
  <div>100% client-side execution. No payloads, JWTs, .env secrets, or webhook keys leave your browser.</div>
</footer>`;
}

function renderJsonLd({ name, description, url }) {
  const payload = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name,
    description,
    url,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
  return `<script type="application/ld+json">\n${JSON.stringify(payload, null, 2)}\n</script>`;
}

function renderToolPage(page) {
  const canonical = `${BASE_URL}/tools/${page.slug}.html`;
  const related = PAGES.filter((p) => p.slug !== page.slug && (p.category === page.category || p.toolId === page.toolId)).slice(0, 4);
  const moreTools = PAGES.filter((p) => p.slug !== page.slug && !related.includes(p)).slice(0, 4);

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(page.title)} | DevSchema Convert Studio</title>
  <meta name="description" content="${escapeHtml(page.metaDesc)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(page.title)}" />
  <meta property="og:description" content="${escapeHtml(page.metaDesc)}" />
  <meta property="og:url" content="${canonical}" />
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <link rel="stylesheet" href="../styles.css" />
  ${renderJsonLd({ name: page.title, description: page.metaDesc, url: canonical })}
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <img class="brand-icon" src="../favicon.svg" alt="DevSchema Studio" />
        <div>
          <div class="brand-title">
            <a href="../index.html" style="color:inherit">DevSchema Convert Studio</a>
            <span class="pill pill-emerald">100% Client-Side</span>
            <span class="pill pill-cyan">${escapeHtml(page.category)}</span>
          </div>
          <p class="brand-sub">Zero-server developer schema inference, RFC-4180 CSV, JWT, HMAC &amp; Cron workbench.</p>
        </div>
      </div>
      <div class="top-actions">
        <a class="btn" href="../index.html">All 11 Engines</a>
        <button id="theme-toggle" class="btn" type="button">Light Mode</button>
      </div>
    </header>

    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="../index.html">Home</a>
      <span>/</span>
      <span>${escapeHtml(page.category)}</span>
      <span>/</span>
      <strong>${escapeHtml(page.h1)}</strong>
    </nav>

    <main id="workbench-root" class="workbench" data-tool-id="${escapeHtml(page.toolId)}" data-preset='${escapeHtml(JSON.stringify(page.preset || {}))}'>
      <div class="wb-header">
        <div>
          <h1 id="wb-title" class="wb-title">${escapeHtml(page.h1)}</h1>
          <p id="wb-desc" class="wb-desc">${escapeHtml(page.lead)}</p>
        </div>
        <div class="top-actions">
          <button id="sample-btn" class="btn" type="button">Reset Sample</button>
          <button id="clear-btn" class="btn btn-ghost" type="button">Clear</button>
          <button id="run-btn" class="btn btn-primary" type="button">Convert</button>
        </div>
      </div>

      <div id="options-bar" class="options-bar"></div>
      <div id="extra-inputs" class="extra-inputs" style="display:none"></div>

      <div class="split-panes">
        <div class="pane">
          <div class="pane-head">
            <span id="input-label">Input</span>
          </div>
          <textarea id="input-editor" class="code-area" spellcheck="false" aria-label="Tool input"></textarea>
        </div>
        <div class="pane">
          <div class="pane-head">
            <span id="output-label">Output</span>
            <div class="top-actions">
              <button id="copy-btn" class="btn" type="button">Copy</button>
              <button id="download-btn" class="btn" type="button">Download</button>
            </div>
          </div>
          <textarea id="output-editor" class="code-area" readonly spellcheck="false" aria-label="Tool output"></textarea>
        </div>
      </div>

      <div id="status-banner" class="status-banner">Ready.</div>
    </main>

    <section class="card">
      <h2>Conversion Rules &amp; Behavior</h2>
      <table class="ref-table">
        <thead>
          <tr>
            <th>Input / Construct</th>
            <th>Generated Output</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          ${page.mapping
            .map(
              ([a, b, c]) =>
                `<tr><td><code>${escapeHtml(a)}</code></td><td><code>${escapeHtml(b)}</code></td><td>${escapeHtml(c)}</td></tr>`
            )
            .join("\n          ")}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Related Developer Converters</h2>
      <div class="grid-4">
        ${[...related, ...moreTools]
          .slice(0, 8)
          .map(
            (r) => `<a class="tool-card" href="./${r.slug}.html">
          <strong>${escapeHtml(r.h1)}</strong>
          <span>${escapeHtml(r.metaDesc)}</span>
        </a>`
          )
          .join("\n        ")}
      </div>
    </section>

    ${renderEcosystemSection()}
    ${renderFooter("../")}
  </div>
  <script type="module" src="../src/app.js"></script>
</body>
</html>
`;
}

function renderIndexPage() {
  const canonical = `${BASE_URL}/`;
  const title = "DevSchema Convert Studio — 28+ Privacy-First Developer Schema & Utility Tools";
  const desc =
    "100% client-side developer converter studio: JSON to TypeScript, Zod, Go Struct, Pydantic v2, PostgreSQL/SQLite DDL, RFC-4180 CSV, .env, offline JWT decoder, HMAC-SHA256, Cron parser & UUID/Base64/Hex codecs.";

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:url" content="${canonical}" />
  <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
  <link rel="stylesheet" href="./styles.css" />
  ${renderJsonLd({ name: "DevSchema Convert Studio", description: desc, url: canonical })}
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <img class="brand-icon" src="./favicon.svg" alt="DevSchema Studio" />
        <div>
          <h1 class="brand-title">
            DevSchema Convert Studio
            <span class="pill pill-emerald">100% Client-Side</span>
            <span class="pill pill-cyan">11 Engines · ${PAGES.length} Dedicated Pages</span>
          </h1>
          <p class="brand-sub">Infer TypeScript, Zod, Go, Pydantic, SQL DDL, RFC-4180 CSV, .env, JWT, HMAC-SHA256 &amp; Cron offline.</p>
        </div>
      </div>
      <div class="top-actions">
        <a class="btn" href="#tool-directory">Browse ${PAGES.length} Tools</a>
        <button id="theme-toggle" class="btn" type="button">Light Mode</button>
      </div>
    </header>

    <div class="studio-layout">
      <aside class="sidebar" aria-label="Tool Switcher">
        <input id="tool-search" class="sidebar-search" type="search" placeholder="Filter tools (ts, zod, sql, jwt...)" aria-label="Filter tools" />
        <div id="tool-nav" class="tool-nav"></div>
      </aside>

      <main id="workbench-root" class="workbench">
        <div class="wb-header">
          <div>
            <h2 id="wb-title" class="wb-title">JSON to TypeScript Interface Converter</h2>
            <p id="wb-desc" class="wb-desc">Infer strict nested TypeScript interfaces, optional properties, and union types offline.</p>
          </div>
          <div class="top-actions">
            <button id="sample-btn" class="btn" type="button">Load Sample</button>
            <button id="clear-btn" class="btn btn-ghost" type="button">Clear</button>
            <button id="run-btn" class="btn btn-primary" type="button">Convert</button>
          </div>
        </div>

        <div id="options-bar" class="options-bar"></div>
        <div id="extra-inputs" class="extra-inputs" style="display:none"></div>

        <div class="split-panes">
          <div class="pane">
            <div class="pane-head">
              <span id="input-label">Input</span>
            </div>
            <textarea id="input-editor" class="code-area" spellcheck="false" aria-label="Tool input"></textarea>
          </div>
          <div class="pane">
            <div class="pane-head">
              <span id="output-label">Output</span>
              <div class="top-actions">
                <button id="copy-btn" class="btn" type="button">Copy</button>
                <button id="download-btn" class="btn" type="button">Download</button>
              </div>
            </div>
            <textarea id="output-editor" class="code-area" readonly spellcheck="false" aria-label="Tool output"></textarea>
          </div>
        </div>

        <div id="status-banner" class="status-banner">Ready.</div>
      </main>
    </div>

    <section id="tool-directory" class="card">
      <h2>All ${PAGES.length} Dedicated Schema &amp; Developer Utility Pages</h2>
      <p>Direct bookmarkable pages with pre-configured presets, mapping tables, and zero-server execution:</p>
      <div class="grid-4">
        ${PAGES.map(
          (p) => `<a class="tool-card" href="./tools/${p.slug}.html">
          <strong>${escapeHtml(p.h1)}</strong>
          <span>${escapeHtml(p.metaDesc)}</span>
        </a>`
        ).join("\n        ")}
      </div>
    </section>

    ${renderEcosystemSection()}
    ${renderFooter("./")}
  </div>
  <script type="module" src="./src/app.js"></script>
</body>
</html>
`;
}

function renderSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${BASE_URL}/`, priority: "1.0" },
    ...PAGES.map((p) => ({ loc: `${BASE_URL}/tools/${p.slug}.html`, priority: "0.8" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
}

async function main() {
  await mkdir(TOOLS_DIR, { recursive: true });
  const existing = await readdir(TOOLS_DIR);
  for (const f of existing) {
    if (f.endsWith(".html")) await unlink(path.join(TOOLS_DIR, f));
  }

  await writeFile(path.join(ROOT, "index.html"), renderIndexPage(), "utf8");
  for (const page of PAGES) {
    await writeFile(path.join(TOOLS_DIR, `${page.slug}.html`), renderToolPage(page), "utf8");
  }
  await writeFile(path.join(ROOT, "sitemap.xml"), renderSitemap(), "utf8");

  console.log(`Built index.html + ${PAGES.length} tool pages + sitemap.xml`);
}

main();
