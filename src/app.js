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
} from "./engines.mjs";

const SAMPLE_JSON = `{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "ops@devintel.io",
  "active": true,
  "planTier": "pro",
  "monthlyQuota": 250000,
  "unitPriceUsd": 0.0045,
  "createdAt": "2026-12-17T10:30:00Z",
  "tags": ["schema", "security", "mcp"],
  "billing": {
    "currency": "USD",
    "autoRenew": true
  },
  "endpoints": [
    { "path": "/v1/audit", "rateLimitRpm": 120, "deprecated": false },
    { "path": "/v1/convert", "rateLimitRpm": 600 }
  ]
}`;

const SAMPLE_CSV = `id,email,role,seats,active,notes
101,alice@acme.dev,admin,5,true,"Primary owner, US-East"
102,bob@acme.dev,editor,2,false,"Line 1
Line 2 escaped"
103,carol@acme.dev,viewer,1,true,Standard`;

const SAMPLE_ENV = `# Production API configuration
NODE_ENV=production
PORT=8080
export DATABASE_URL="postgres://app:secret@db.internal:5432/prod"
JWT_SECRET='super-secret-value'
FEATURE_FLAGS_JSON="{\\"mcp\\":true,\\"strict\\":false}"
# Optional comment
LOG_LEVEL=info`;

// Unsigned demo JWT (alg: HS256, iat: 1765965000, exp: 1893456000 -> 2030-01-01)
const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  "eyJzdWIiOiJ1c3JfOWY4YzIxIiwiZW1haWwiOiJkZXZAZGV2aW50ZWwuaW8iLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3NjU5NjUwMDAsImV4cCI6MTg5MzQ1NjAwMH0." +
  "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

export const TOOL_DEFS = [
  {
    id: "json-ts",
    label: "JSON → TypeScript",
    badge: "TS",
    title: "JSON to TypeScript Interface Converter",
    desc: "Infer strict nested TypeScript interfaces, optional properties across object arrays, and union types offline.",
    inputLabel: "Input JSON",
    outputLabel: "TypeScript Output",
    ext: "types.ts",
    sample: SAMPLE_JSON,
    options: [
      { id: "rootName", label: "Root Type", type: "text", default: "ApiPayload" },
      { id: "readonly", label: "Readonly", type: "checkbox", default: false },
    ],
    run: (input, opts) => inferTsInterface(input, { rootName: opts.rootName, readonly: opts.readonly }),
  },
  {
    id: "json-zod",
    label: "JSON → Zod Schema",
    badge: "ZOD",
    title: "JSON to Zod Schema Generator",
    desc: "Generate runtime-validated Zod schemas with email/UUID/URL/datetime refinements and z.infer<> types.",
    inputLabel: "Input JSON",
    outputLabel: "Zod Schema Output",
    ext: "schema.ts",
    sample: SAMPLE_JSON,
    options: [
      { id: "rootName", label: "Schema Name", type: "text", default: "ApiPayload" },
      { id: "smartFormats", label: "Detect UUID/Email/URL/ISO", type: "checkbox", default: true },
    ],
    run: (input, opts) => inferZodSchema(input, { rootName: opts.rootName, smartFormats: opts.smartFormats }),
  },
  {
    id: "json-go",
    label: "JSON → Go Struct",
    badge: "GO",
    title: "JSON to Go Struct Converter",
    desc: "Produce idiomatic Go structs with json tags, acronym casing (ID/URL/API), and pointer/omitempty handling.",
    inputLabel: "Input JSON",
    outputLabel: "Go Struct Output",
    ext: "models.go",
    sample: SAMPLE_JSON,
    options: [
      { id: "rootName", label: "Struct Name", type: "text", default: "ApiPayload" },
      { id: "packageName", label: "Package", type: "text", default: "models" },
      { id: "omitempty", label: "omitempty", type: "checkbox", default: true },
    ],
    run: (input, opts) =>
      inferGoStruct(input, { rootName: opts.rootName, packageName: opts.packageName, omitempty: opts.omitempty }),
  },
  {
    id: "json-pydantic",
    label: "JSON → Pydantic v2",
    badge: "PY",
    title: "JSON to Python Pydantic v2 Model",
    desc: "Generate Python 3.11+ Pydantic BaseModel classes with snake_case fields, Field(alias=...) mappings, and unions.",
    inputLabel: "Input JSON",
    outputLabel: "Pydantic Output",
    ext: "models.py",
    sample: SAMPLE_JSON,
    options: [{ id: "rootName", label: "Model Name", type: "text", default: "ApiPayload" }],
    run: (input, opts) => inferPydantic(input, { rootName: opts.rootName }),
  },
  {
    id: "json-sql",
    label: "JSON → SQL DDL",
    badge: "SQL",
    title: "JSON to PostgreSQL & SQLite CREATE TABLE",
    desc: "Infer PostgreSQL (UUID, TIMESTAMPTZ, JSONB, BIGINT) or SQLite DDL statements directly from JSON payloads.",
    inputLabel: "Input JSON Object / Array",
    outputLabel: "SQL CREATE TABLE",
    ext: "schema.sql",
    sample: SAMPLE_JSON,
    options: [
      { id: "tableName", label: "Table", type: "text", default: "api_events" },
      {
        id: "dialect",
        label: "Dialect",
        type: "select",
        default: "postgres",
        choices: [
          { value: "postgres", label: "PostgreSQL" },
          { value: "sqlite", label: "SQLite" },
        ],
      },
    ],
    run: (input, opts) => inferSqlCreateTable(input, { tableName: opts.tableName, dialect: opts.dialect }),
  },
  {
    id: "json-csv",
    label: "JSON ↔ RFC-4180 CSV",
    badge: "CSV",
    title: "JSON & RFC-4180 CSV Bidirectional Converter",
    desc: "Convert nested JSON arrays to RFC-4180 CSV (with dot-flattening) or parse quoted/multiline CSV back into typed JSON.",
    inputLabel: "Input (JSON or CSV)",
    outputLabel: "Converted Output",
    ext: "output.csv",
    sample: `[
  { "id": 1, "user": { "name": "Alice", "email": "alice@dev.io" }, "notes": "Line 1\\nLine 2", "active": true },
  { "id": 2, "user": { "name": "Bob, Jr.", "email": "bob@dev.io" }, "notes": "Quoted \\"ok\\"", "active": false }
]`,
    options: [
      {
        id: "direction",
        label: "Mode",
        type: "select",
        default: "json2csv",
        choices: [
          { value: "json2csv", label: "JSON → CSV" },
          { value: "csv2json", label: "CSV → JSON" },
        ],
      },
      {
        id: "delimiter",
        label: "Delimiter",
        type: "select",
        default: ",",
        choices: [
          { value: ",", label: "Comma (,)" },
          { value: ";", label: "Semicolon (;)" },
          { value: "\t", label: "Tab (\\t)" },
        ],
      },
      { id: "inferTypes", label: "Infer CSV types", type: "checkbox", default: true },
    ],
    run: (input, opts) =>
      opts.direction === "csv2json"
        ? csvToJson(input, { delimiter: opts.delimiter, inferTypes: opts.inferTypes })
        : jsonToCsv(input, { delimiter: opts.delimiter, flatten: true }),
    altSample: SAMPLE_CSV,
  },
  {
    id: "env-json",
    label: ".env ↔ JSON",
    badge: "ENV",
    title: ".env & JSON Config Bidirectional Converter",
    desc: "Parse dotenv files (export prefixes, multiline quotes, inline comments) to JSON or serialize JSON config back to .env.",
    inputLabel: "Input (.env or JSON)",
    outputLabel: "Converted Config",
    ext: "config.json",
    sample: SAMPLE_ENV,
    options: [
      {
        id: "direction",
        label: "Mode",
        type: "select",
        default: "env2json",
        choices: [
          { value: "env2json", label: ".env → JSON" },
          { value: "json2env", label: "JSON → .env" },
        ],
      },
      { id: "coerce", label: "Coerce bool/numbers", type: "checkbox", default: false },
    ],
    run: (input, opts) =>
      opts.direction === "json2env"
        ? jsonToEnv(input)
        : envToJson(input, { coerce: opts.coerce }),
  },
  {
    id: "jwt-decode",
    label: "Offline JWT Decoder",
    badge: "JWT",
    title: "Offline JWT Decoder & Expiry Checker",
    desc: "Inspect JWT header, payload claims, ISO timestamps, and expiration countdown locally without sending tokens over any network.",
    inputLabel: "JWT Token (header.payload.signature)",
    outputLabel: "Decoded Claims & Expiry",
    ext: "jwt-decoded.json",
    sample: SAMPLE_JWT,
    options: [],
    run: (input) => {
      const res = decodeJwt(input);
      return JSON.stringify(res, null, 2);
    },
    statusFromResult: (input) => {
      const res = decodeJwt(input);
      const warn = res.warnings.length ? ` | Warnings: ${res.warnings.join(" ")}` : "";
      return {
        ok: res.status !== "expired" && res.warnings.length === 0,
        text: `Status: ${res.statusSummary} (alg=${res.header.alg || "unknown"})${warn}`,
      };
    },
  },
  {
    id: "hmac-sha256",
    label: "Webhook HMAC-SHA256",
    badge: "HMAC",
    title: "Webhook HMAC-SHA256 Signer & Verifier",
    desc: "Compute and verify webhook signatures (GitHub sha256=hex, Stripe t.payload, raw hex, or base64) via Web Crypto API.",
    inputLabel: "Webhook Payload Body",
    outputLabel: "Signature / Verification Report",
    ext: "hmac-report.json",
    sample: `{"event":"invoice.paid","amount":4900,"currency":"usd"}`,
    extraFields: [
      { id: "secret", label: "Shared Secret", default: "whsec_devintel_demo_secret_2026" },
      { id: "signature", label: "Signature to Verify (optional)", default: "" },
    ],
    options: [
      {
        id: "format",
        label: "Output Format",
        type: "select",
        default: "sha256-hex",
        choices: [
          { value: "sha256-hex", label: "sha256=<hex> (GitHub)" },
          { value: "hex", label: "Raw Hex" },
          { value: "base64", label: "Base64" },
        ],
      },
      { id: "stripeTimestamp", label: "Stripe t=<ts>.payload", type: "text", default: "" },
    ],
    run: async (input, opts, extra) => {
      const secret = extra.secret || "";
      const payloadToSign = opts.stripeTimestamp ? `${opts.stripeTimestamp}.${input}` : input;
      const sig = await signHmacSha256(secret, payloadToSign, opts.format);
      const hex = await signHmacSha256(secret, payloadToSign, "hex");
      const b64 = await signHmacSha256(secret, payloadToSign, "base64");
      const report = {
        mode: opts.stripeTimestamp ? "stripe_timestamped" : "standard_body",
        signedOutput: sig,
        formats: {
          hex,
          sha256Prefixed: `sha256=${hex}`,
          base64: b64,
        },
      };
      if (extra.signature && extra.signature.trim()) {
        report.verification = await verifyHmacSha256(secret, payloadToSign, extra.signature, "auto");
      }
      return JSON.stringify(report, null, 2);
    },
  },
  {
    id: "cron-parser",
    label: "Cron Explainer & Runs",
    badge: "CRON",
    title: "Cron Expression Parser & Next 5 Execution Times",
    desc: "Decode standard 5-field cron expressions and @macros into plain English plus the next 5 UTC execution timestamps.",
    inputLabel: "Cron Expression (5 fields or @alias)",
    outputLabel: "Schedule Explanation & Next 5 Runs (UTC)",
    ext: "cron-schedule.json",
    sample: "*/15 9-17 * * MON-FRI",
    options: [{ id: "count", label: "Next Runs", type: "number", default: 5 }],
    run: (input, opts) => {
      const explained = explainCron(input);
      const count = Math.max(1, Math.min(20, Number(opts.count) || 5));
      const nextRunsUtc = nextCronRuns(input, count);
      return JSON.stringify(
        {
          expression: input.trim(),
          normalized: explained.normalized,
          summary: explained.summary,
          breakdown: explained.breakdown,
          nextRunsUtc,
        },
        null,
        2
      );
    },
  },
  {
    id: "codec-uuid",
    label: "UUID / Base64 / URL / Hex",
    badge: "CODEC",
    title: "UUID v4, Base64, Base64URL, URL & Hex Codec",
    desc: "Generate RFC-4122 UUID v4 batches or encode/decode UTF-8 strings across Base64, Base64URL, URL Percent, and Hex.",
    inputLabel: "Input Text (ignored for UUID generator)",
    outputLabel: "Codec Output",
    ext: "codec-output.txt",
    sample: "DevIntel Schema Studio — 100% client-side!",
    options: [
      {
        id: "operation",
        label: "Operation",
        type: "select",
        default: "uuid-v4",
        choices: [
          { value: "uuid-v4", label: "Generate UUID v4" },
          { value: "b64-enc", label: "Base64 Encode" },
          { value: "b64-dec", label: "Base64 Decode" },
          { value: "b64u-enc", label: "Base64URL Encode" },
          { value: "b64u-dec", label: "Base64URL Decode" },
          { value: "url-enc", label: "URL Encode" },
          { value: "url-dec", label: "URL Decode" },
          { value: "hex-enc", label: "Hex Encode" },
          { value: "hex-dec", label: "Hex Decode" },
        ],
      },
      { id: "uuidCount", label: "UUID Count", type: "number", default: 5 },
    ],
    run: (input, opts) => {
      switch (opts.operation) {
        case "uuid-v4":
          return generateUuidV4(opts.uuidCount).join("\n");
        case "b64-enc":
          return encodeBase64(input);
        case "b64-dec":
          return decodeBase64(input);
        case "b64u-enc":
          return encodeBase64Url(input);
        case "b64u-dec":
          return decodeBase64Url(input);
        case "url-enc":
          return encodeUrl(input);
        case "url-dec":
          return decodeUrl(input);
        case "hex-enc":
          return encodeHex(input);
        case "hex-dec":
          return decodeHex(input);
        default:
          return "";
      }
    },
  },
];

// ============================================================================
// Theme Management
// ============================================================================

function initTheme() {
  const saved = localStorage.getItem("devschema-theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  const toggleBtn = document.getElementById("theme-toggle");
  if (!toggleBtn) return;
  const syncLabel = () => {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    toggleBtn.textContent = cur === "dark" ? "Light Mode" : "Dark Mode";
  };
  syncLabel();
  toggleBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("devschema-theme", next);
    syncLabel();
  });
}

// ============================================================================
// Studio Controller
// ============================================================================

function initWorkbench() {
  const root = document.getElementById("workbench-root");
  if (!root) return;

  const lockedToolId = root.dataset.toolId || "";
  let presetOptions = {};
  if (root.dataset.preset) {
    try {
      presetOptions = JSON.parse(root.dataset.preset);
    } catch {
      presetOptions = {};
    }
  }

  let activeTool = TOOL_DEFS.find((t) => t.id === lockedToolId) || TOOL_DEFS[0];
  let currentOpts = {};
  let currentExtra = {};

  const navEl = document.getElementById("tool-nav");
  const searchEl = document.getElementById("tool-search");
  const titleEl = document.getElementById("wb-title");
  const descEl = document.getElementById("wb-desc");
  const optionsEl = document.getElementById("options-bar");
  const extraEl = document.getElementById("extra-inputs");
  const inputLabelEl = document.getElementById("input-label");
  const outputLabelEl = document.getElementById("output-label");
  const inputEl = document.getElementById("input-editor");
  const outputEl = document.getElementById("output-editor");
  const statusEl = document.getElementById("status-banner");
  const runBtn = document.getElementById("run-btn");
  const sampleBtn = document.getElementById("sample-btn");
  const clearBtn = document.getElementById("clear-btn");
  const copyBtn = document.getElementById("copy-btn");
  const downloadBtn = document.getElementById("download-btn");

  function setStatus(ok, text) {
    if (!statusEl) return;
    statusEl.className = `status-banner ${ok ? "ok" : "err"}`;
    statusEl.textContent = text;
  }

  function loadTool(tool, overrides = {}) {
    activeTool = tool;
    currentOpts = {};
    for (const opt of tool.options || []) {
      currentOpts[opt.id] =
        Object.prototype.hasOwnProperty.call(overrides, opt.id) ? overrides[opt.id] : opt.default;
    }
    currentExtra = {};
    for (const ef of tool.extraFields || []) {
      currentExtra[ef.id] =
        Object.prototype.hasOwnProperty.call(overrides, ef.id) ? overrides[ef.id] : ef.default;
    }

    if (titleEl && !lockedToolId) titleEl.textContent = tool.title;
    if (descEl && !lockedToolId) descEl.textContent = tool.desc;
    if (inputLabelEl) inputLabelEl.textContent = tool.inputLabel;
    if (outputLabelEl) outputLabelEl.textContent = tool.outputLabel;

    if (inputEl) {
      if (overrides.sampleInput) inputEl.value = overrides.sampleInput;
      else if (currentOpts.direction === "csv2json" && tool.altSample) inputEl.value = tool.altSample;
      else inputEl.value = tool.sample;
    }

    renderOptions();
    renderExtras();
    highlightSidebar();
    executeTool();
  }

  function renderOptions() {
    if (!optionsEl) return;
    optionsEl.innerHTML = "";
    if (!activeTool.options || activeTool.options.length === 0) {
      optionsEl.style.display = "none";
      return;
    }
    optionsEl.style.display = "flex";
    for (const opt of activeTool.options) {
      const wrapper = document.createElement("label");
      wrapper.className = "opt-field";
      const span = document.createElement("span");
      span.textContent = opt.label;
      wrapper.appendChild(span);

      let ctrl;
      if (opt.type === "select") {
        ctrl = document.createElement("select");
        for (const c of opt.choices) {
          const o = document.createElement("option");
          o.value = c.value;
          o.textContent = c.label;
          ctrl.appendChild(o);
        }
        ctrl.value = String(currentOpts[opt.id]);
        ctrl.addEventListener("change", () => {
          currentOpts[opt.id] = ctrl.value;
          if (opt.id === "direction" && activeTool.id === "json-csv") {
            inputEl.value = ctrl.value === "csv2json" ? activeTool.altSample : activeTool.sample;
          }
          if (opt.id === "direction" && activeTool.id === "env-json") {
            inputEl.value = ctrl.value === "json2env" ? SAMPLE_JSON : SAMPLE_ENV;
          }
          executeTool();
        });
      } else if (opt.type === "checkbox") {
        ctrl = document.createElement("input");
        ctrl.type = "checkbox";
        ctrl.checked = Boolean(currentOpts[opt.id]);
        ctrl.addEventListener("change", () => {
          currentOpts[opt.id] = ctrl.checked;
          executeTool();
        });
      } else {
        ctrl = document.createElement("input");
        ctrl.type = opt.type === "number" ? "number" : "text";
        ctrl.value = String(currentOpts[opt.id] ?? "");
        ctrl.addEventListener("input", () => {
          currentOpts[opt.id] = opt.type === "number" ? Number(ctrl.value) : ctrl.value;
          executeTool();
        });
      }
      wrapper.appendChild(ctrl);
      optionsEl.appendChild(wrapper);
    }
  }

  function renderExtras() {
    if (!extraEl) return;
    extraEl.innerHTML = "";
    if (!activeTool.extraFields || activeTool.extraFields.length === 0) {
      extraEl.style.display = "none";
      return;
    }
    extraEl.style.display = "grid";
    for (const ef of activeTool.extraFields) {
      const box = document.createElement("div");
      box.className = "extra-input-box";
      const lbl = document.createElement("label");
      lbl.textContent = ef.label;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = currentExtra[ef.id] || "";
      inp.addEventListener("input", () => {
        currentExtra[ef.id] = inp.value;
        executeTool();
      });
      box.appendChild(lbl);
      box.appendChild(inp);
      extraEl.appendChild(box);
    }
  }

  function highlightSidebar() {
    if (!navEl) return;
    for (const btn of navEl.querySelectorAll(".tool-tab")) {
      btn.classList.toggle("active", btn.dataset.id === activeTool.id);
    }
  }

  async function executeTool() {
    if (!inputEl || !outputEl) return;
    try {
      const result = await activeTool.run(inputEl.value, currentOpts, currentExtra);
      outputEl.value = result;
      if (activeTool.statusFromResult) {
        const st = activeTool.statusFromResult(inputEl.value);
        setStatus(st.ok, st.text);
      } else {
        setStatus(true, `Converted locally in browser (${result.split("\n").length} lines). Zero network calls.`);
      }
    } catch (err) {
      outputEl.value = "";
      setStatus(false, err.message || String(err));
    }
  }

  if (navEl) {
    const renderNav = (filter = "") => {
      navEl.innerHTML = "";
      const q = filter.trim().toLowerCase();
      for (const t of TOOL_DEFS) {
        if (q && !t.label.toLowerCase().includes(q) && !t.badge.toLowerCase().includes(q)) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tool-tab";
        btn.dataset.id = t.id;
        btn.innerHTML = `<span>${t.label}</span><span class="tool-badge">${t.badge}</span>`;
        btn.addEventListener("click", () => {
          window.history.replaceState(null, "", `#${t.id}`);
          loadTool(t);
        });
        navEl.appendChild(btn);
      }
      highlightSidebar();
    };
    renderNav();
    if (searchEl) {
      searchEl.addEventListener("input", () => renderNav(searchEl.value));
    }
  }

  inputEl?.addEventListener("input", executeTool);
  runBtn?.addEventListener("click", executeTool);
  sampleBtn?.addEventListener("click", () => {
    inputEl.value =
      currentOpts.direction === "csv2json" && activeTool.altSample
        ? activeTool.altSample
        : currentOpts.direction === "json2env"
          ? SAMPLE_JSON
          : activeTool.sample;
    executeTool();
  });
  clearBtn?.addEventListener("click", () => {
    inputEl.value = "";
    outputEl.value = "";
    setStatus(true, "Cleared input.");
  });
  copyBtn?.addEventListener("click", async () => {
    if (!outputEl.value) return;
    try {
      await navigator.clipboard.writeText(outputEl.value);
      setStatus(true, "Output copied to clipboard.");
    } catch {
      outputEl.select();
      document.execCommand("copy");
      setStatus(true, "Output selected & copied.");
    }
  });
  downloadBtn?.addEventListener("click", () => {
    if (!outputEl.value) return;
    const blob = new Blob([outputEl.value], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeTool.ext || "output.txt";
    a.click();
    URL.revokeObjectURL(url);
  });

  // Initial load (hash or locked page preset)
  if (!lockedToolId && window.location.hash) {
    const hashId = window.location.hash.slice(1);
    const found = TOOL_DEFS.find((t) => t.id === hashId);
    if (found) activeTool = found;
  }
  loadTool(activeTool, presetOptions);
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initWorkbench();
});
