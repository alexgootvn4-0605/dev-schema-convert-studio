import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  inferTsInterface,
  inferZodSchema,
  inferGoStruct,
  inferPydantic,
  inferSqlCreateTable,
  jsonToCsv,
  csvToJson,
  envToJson,
  jsonToEnv,
  decodeJwt,
  signHmacSha256,
  verifyHmacSha256,
  explainCron,
  nextCronRuns,
  generateUuidV4,
  encodeBase64,
  decodeBase64,
  encodeBase64Url,
  decodeBase64Url,
  encodeUrl,
  decodeUrl,
  encodeHex,
  decodeHex,
} from "../src/engines.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function testEngines() {
  const sample = JSON.stringify({
    id: "550e8400-e29b-41d4-a716-446655440000",
    email: "dev@example.com",
    siteUrl: "https://example.com",
    createdAt: "2026-12-17T10:00:00Z",
    count: 42,
    price: 12.5,
    active: true,
    "x-custom": null,
    items: [
      { sku: "A1", note: "first" },
      { sku: "B2" },
    ],
  });

  // 1. TypeScript
  const ts = inferTsInterface(sample, { rootName: "Order", readonly: true });
  assert.match(ts, /export interface Order/);
  assert.match(ts, /readonly "x-custom": null;/);
  assert.match(ts, /readonly note\?: string;/);

  // 2. Zod
  const zod = inferZodSchema(sample, { rootName: "Order", smartFormats: true });
  assert.match(zod, /z\.string\(\)\.uuid\(\)/);
  assert.match(zod, /z\.string\(\)\.email\(\)/);
  assert.match(zod, /z\.string\(\)\.url\(\)/);
  assert.match(zod, /z\.string\(\)\.datetime\(\)/);
  assert.match(zod, /note: z\.string\(\)\.optional\(\)/);
  assert.match(zod, /export type Order = z\.infer<typeof OrderSchema>;/);

  // 3. Go Struct
  const go = inferGoStruct(sample, { rootName: "Order", packageName: "billing" });
  assert.match(go, /^package billing/m);
  assert.match(go, /ID string `json:"id,omitempty"`/);
  assert.match(go, /SiteURL string `json:"siteUrl,omitempty"`/);
  assert.match(go, /Count int64 `json:"count,omitempty"`/);
  assert.match(go, /Price float64 `json:"price,omitempty"`/);

  // 4. Pydantic
  const py = inferPydantic(sample, { rootName: "Order" });
  assert.match(py, /class Order\(BaseModel\):/);
  assert.match(py, /site_url: str = Field\(\.\.\., alias="siteUrl"\)/);
  assert.match(py, /note: str \| None = None/);

  // 5. SQL DDL (Postgres & SQLite)
  const pgSql = inferSqlCreateTable(sample, { tableName: "orders", dialect: "postgres" });
  assert.match(pgSql, /CREATE TABLE "orders"/);
  assert.match(pgSql, /"id" UUID PRIMARY KEY/);
  assert.match(pgSql, /"created_at" TIMESTAMPTZ NOT NULL/);
  assert.match(pgSql, /"items" JSONB NOT NULL/);

  const sqliteSql = inferSqlCreateTable({ id: 1, total: 9.5, active: true, meta: { a: 1 } }, { tableName: "orders", dialect: "sqlite" });
  assert.match(sqliteSql, /"id" INTEGER PRIMARY KEY/);
  assert.match(sqliteSql, /"total" REAL NOT NULL/);
  assert.match(sqliteSql, /"meta" TEXT NOT NULL/);

  // 6. JSON <-> RFC-4180 CSV
  const csv = jsonToCsv([
    { id: 1, user: { name: 'Ada "Lovelace"' }, bio: "Line1\nLine2", ok: true },
    { id: 2, user: { name: "Grace, Hopper" }, bio: "Simple", ok: false },
  ]);
  assert.match(csv, /"Ada ""Lovelace"""/);
  assert.match(csv, /"Line1\nLine2"/);
  const backJson = JSON.parse(csvToJson(csv, { inferTypes: true }));
  assert.equal(backJson.length, 2);
  assert.equal(backJson[0].id, 1);
  assert.equal(backJson[0]["user.name"], 'Ada "Lovelace"');
  assert.equal(backJson[0].bio, "Line1\nLine2");
  assert.equal(backJson[1].ok, false);

  // 7. .env <-> JSON
  const envRaw = `# comment\nPORT=8080\nexport API_KEY="abc\\ndef"\nDEBUG=true # inline\nRAW='x # y'`;
  const envJson = JSON.parse(envToJson(envRaw, { coerce: true }));
  assert.equal(envJson.PORT, 8080);
  assert.equal(envJson.API_KEY, "abc\ndef");
  assert.equal(envJson.DEBUG, true);
  assert.equal(envJson.RAW, "x # y");
  const envOut = jsonToEnv({ port: 8080, msg: "hello world" });
  assert.match(envOut, /PORT=8080/);
  assert.match(envOut, /MSG="hello world"/);

  // 8. Offline JWT Decoder
  const hdr = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payValid = encodeBase64Url(JSON.stringify({ sub: "u1", iat: 1700000000, exp: 1900000000 }));
  const jwtRes = decodeJwt(`Bearer ${hdr}.${payValid}.sig123`, 1750000000);
  assert.equal(jwtRes.status, "valid");
  assert.equal(jwtRes.payload.sub, "u1");
  const jwtExpired = decodeJwt(`${hdr}.${payValid}.sig123`, 1950000000);
  assert.equal(jwtExpired.status, "expired");
  const hdrNone = encodeBase64Url(JSON.stringify({ alg: "none" }));
  const jwtNone = decodeJwt(`${hdrNone}.${payValid}.`, 1750000000);
  assert.ok(jwtNone.warnings.some((w) => w.includes("alg=none")));

  // 9. Webhook HMAC-SHA256
  const secret = "whsec_test_123";
  const body = '{"ok":true}';
  const hexSig = await signHmacSha256(secret, body, "hex");
  const ghSig = await signHmacSha256(secret, body, "sha256-hex");
  const b64Sig = await signHmacSha256(secret, body, "base64");
  assert.equal(hexSig.length, 64);
  assert.equal(ghSig, `sha256=${hexSig}`);
  assert.equal((await verifyHmacSha256(secret, body, ghSig)).valid, true);
  assert.equal((await verifyHmacSha256(secret, body, b64Sig)).valid, true);
  assert.equal((await verifyHmacSha256(secret, '{"ok":false}', ghSig)).valid, false);

  // 10. Cron Parser + Next 5 Runs
  const cronInfo = explainCron("*/15 9-17 * * MON-FRI");
  assert.match(cronInfo.summary, /Minute:/);
  const runs = nextCronRuns("0 12 * * *", 5, new Date("2026-12-17T00:00:00Z"));
  assert.equal(runs.length, 5);
  assert.equal(runs[0], "2026-12-17T12:00:00.000Z");
  assert.equal(runs[4], "2026-12-21T12:00:00.000Z");
  const dailyRuns = nextCronRuns("@daily", 5, new Date("2026-12-17T00:00:00Z"));
  assert.equal(dailyRuns[0], "2026-12-18T00:00:00.000Z");

  // 11. UUID v4 & Codecs
  const uuids = generateUuidV4(5);
  assert.equal(uuids.length, 5);
  assert.equal(new Set(uuids).size, 5);
  for (const u of uuids) {
    assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
  const text = "DevIntel 🚀 UTF-8 & query=1";
  assert.equal(decodeBase64(encodeBase64(text)), text);
  assert.equal(decodeBase64Url(encodeBase64Url(text)), text);
  assert.equal(decodeUrl(encodeUrl(text)), text);
  assert.equal(decodeHex(encodeHex(text)), text);

  console.log("PASS: All 11 engine test suites verified.");
}

async function testSiteIntegrity() {
  const required = [
    ".nojekyll",
    "favicon.svg",
    "styles.css",
    "index.html",
    "robots.txt",
    "sitemap.xml",
    "src/engines.mjs",
    "src/app.js",
    "scripts/build-pages.mjs",
  ];
  for (const rel of required) {
    assert.ok(await exists(path.join(ROOT, rel)), `Missing required file: ${rel}`);
  }

  const toolsDir = path.join(ROOT, "tools");
  const toolFiles = (await readdir(toolsDir)).filter((f) => f.endsWith(".html")).sort();
  assert.ok(toolFiles.length >= 25, `Expected >=25 tool HTML pages, found ${toolFiles.length}`);

  const allHtmlFiles = [
    path.join(ROOT, "index.html"),
    ...toolFiles.map((f) => path.join(toolsDir, f)),
  ];

  const requiredExternalCrossLinks = [
    "https://alexgootvn4-0605.github.io/ai-cloud-cost-calculator/",
    "https://alexgootvn4-0605.github.io/openapi-to-mcp-studio/",
    "https://alexgootvn4-0605.github.io/devintel-security-audits/",
    "https://payhip.com/DevIntelStore",
  ];

  let internalLinksChecked = 0;

  for (const htmlPath of allHtmlFiles) {
    const html = await readFile(htmlPath, "utf8");
    const relName = path.relative(ROOT, htmlPath);

    // JSON-LD check
    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, `Missing JSON-LD in ${relName}`);
    const ldObj = JSON.parse(ldMatch[1]);
    assert.equal(ldObj["@type"], "WebApplication", `JSON-LD @type mismatch in ${relName}`);

    // Cross-links check
    for (const extUrl of requiredExternalCrossLinks) {
      assert.ok(html.includes(extUrl), `Missing cross-link ${extUrl} in ${relName}`);
    }

    // Internal link & asset resolution check
    const attrRegex = /(?:href|src)="([^"]+)"/g;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      const target = m[1];
      if (
        target.startsWith("http://") ||
        target.startsWith("https://") ||
        target.startsWith("#") ||
        target.startsWith("mailto:")
      ) {
        continue;
      }
      const cleanTarget = target.split("#")[0].split("?")[0];
      if (!cleanTarget) continue;
      const resolved = path.resolve(path.dirname(htmlPath), cleanTarget);
      assert.ok(await exists(resolved), `Broken internal link "${target}" in ${relName} -> ${resolved}`);
      internalLinksChecked += 1;
    }
  }

  // Sitemap validation
  const sitemap = await readFile(path.join(ROOT, "sitemap.xml"), "utf8");
  assert.ok(sitemap.includes("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">"));
  assert.ok(sitemap.includes("<loc>https://alexgootvn4-0605.github.io/dev-schema-convert-studio/</loc>"));
  for (const tf of toolFiles) {
    assert.ok(
      sitemap.includes(`<loc>https://alexgootvn4-0605.github.io/dev-schema-convert-studio/tools/${tf}</loc>`),
      `Missing ${tf} in sitemap.xml`
    );
  }

  console.log(
    `PASS: Verified ${allHtmlFiles.length} HTML pages (${toolFiles.length} under tools/), ${internalLinksChecked} internal links, JSON-LD WebApplication on every page, and valid sitemap.xml.`
  );
}

await testEngines();
await testSiteIntegrity();
console.log("ALL VERIFICATION CHECKS PASSED.");
