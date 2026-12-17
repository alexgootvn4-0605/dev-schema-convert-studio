/**
 * Dev Schema & Utility Engines (100% client-side, zero dependencies, Node + Browser ESM).
 */

function parseJsonSafe(input) {
  if (typeof input !== "string") return input;
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Input JSON is empty.");
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw new Error(`Invalid JSON: ${err.message}`);
  }
}

function splitWords(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function toPascalCase(name, fallback = "RootObject") {
  const words = splitWords(name);
  if (words.length === 0) return fallback;
  let out = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  if (/^[0-9]/.test(out)) out = `T${out}`;
  return out;
}

function toSnakeCase(name, fallback = "field") {
  const words = splitWords(name);
  if (words.length === 0) return fallback;
  let out = words.map((w) => w.toLowerCase()).join("_");
  if (/^[0-9]/.test(out)) out = `f_${out}`;
  return out;
}

const GO_ACRONYMS = new Set(["id", "url", "uri", "api", "http", "https", "json", "xml", "sql", "uuid", "ip", "jwt", "hmac", "cpu", "ram", "ttl"]);

function toGoExportedName(name, fallback = "Field") {
  const words = splitWords(name);
  if (words.length === 0) return fallback;
  let out = words
    .map((w) => {
      const lower = w.toLowerCase();
      if (GO_ACRONYMS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
  if (/^[0-9]/.test(out)) out = `F${out}`;
  return out;
}

function isValidJsIdentifier(key) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function quoteJsProp(key) {
  return isValidJsIdentifier(key) ? key : JSON.stringify(key);
}

function singularize(name) {
  if (name.endsWith("ies") && name.length > 3) return name.slice(0, -3) + "y";
  if (name.endsWith("ses") && name.length > 3) return name.slice(0, -2);
  if (name.endsWith("s") && name.length > 2 && !name.endsWith("ss")) return name.slice(0, -1);
  return `${name}Item`;
}

// ============================================================================
// Shared JSON Structural Type Inference (AST)
// ============================================================================

function mergeTypes(types) {
  const flat = [];
  for (const t of types) {
    if (!t) continue;
    if (t.kind === "union") flat.push(...t.variants);
    else flat.push(t);
  }
  const hasNull = flat.some((t) => t.kind === "null");
  const nonNull = flat.filter((t) => t.kind !== "null");

  if (nonNull.length === 0) return { kind: "null" };

  // Merge object shapes if all non-null variants are objects
  const objects = nonNull.filter((t) => t.kind === "object");
  const arrays = nonNull.filter((t) => t.kind === "array");
  const others = nonNull.filter((t) => t.kind !== "object" && t.kind !== "array");

  const merged = [];

  if (objects.length > 0) {
    const fieldMap = new Map();
    for (const obj of objects) {
      for (const [k, field] of Object.entries(obj.fields)) {
        if (!fieldMap.has(k)) {
          fieldMap.set(k, { types: [field.type], count: 1, optional: Boolean(field.optional) });
        } else {
          const entry = fieldMap.get(k);
          entry.types.push(field.type);
          entry.count += 1;
          if (field.optional) entry.optional = true;
        }
      }
    }
    const mergedFields = {};
    for (const [k, entry] of fieldMap.entries()) {
      mergedFields[k] = {
        type: mergeTypes(entry.types),
        optional: entry.optional || entry.count < objects.length,
      };
    }
    merged.push({ kind: "object", fields: mergedFields });
  }

  if (arrays.length > 0) {
    const elemType = mergeTypes(arrays.map((a) => a.element));
    merged.push({ kind: "array", element: elemType });
  }

  // Deduplicate primitives (promote int + float -> float)
  const seenKinds = new Set();
  let hasInt = false;
  let hasFloat = false;
  for (const o of others) {
    if (o.kind === "int") hasInt = true;
    else if (o.kind === "float") hasFloat = true;
    else if (!seenKinds.has(o.kind)) {
      seenKinds.add(o.kind);
      merged.push(o);
    }
  }
  if (hasFloat) merged.push({ kind: "float" });
  else if (hasInt) merged.push({ kind: "int" });

  if (hasNull) merged.push({ kind: "null" });

  if (merged.length === 1) return merged[0];
  return { kind: "union", variants: merged };
}

function inferAst(value) {
  if (value === null) return { kind: "null" };
  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: "array", element: { kind: "unknown" } };
    return { kind: "array", element: mergeTypes(value.map(inferAst)) };
  }
  switch (typeof value) {
    case "string":
      return { kind: "string", sample: value };
    case "boolean":
      return { kind: "boolean" };
    case "number":
      return Number.isInteger(value) ? { kind: "int" } : { kind: "float" };
    case "object": {
      const fields = {};
      for (const [k, v] of Object.entries(value)) {
        fields[k] = { type: inferAst(v), optional: false };
      }
      return { kind: "object", fields };
    }
    default:
      return { kind: "unknown" };
  }
}

function detectStringFormat(sample) {
  if (typeof sample !== "string") return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sample)) {
    return "uuid";
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sample)) {
    return "email";
  }
  if (/^https?:\/\/\S+$/i.test(sample)) {
    return "url";
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(sample)) {
    return "datetime";
  }
  return null;
}

// ============================================================================
// 1. JSON -> TypeScript Interface
// ============================================================================

export function inferTsInterface(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const rootName = toPascalCase(options.rootName || "RootPayload", "RootPayload");
  const readonlyFlag = options.readonly ? "readonly " : "";
  const exportKw = options.exportTypes === false ? "" : "export ";

  const ast = inferAst(data);
  const defs = [];
  const usedNames = new Set();

  function allocName(hint) {
    const base = toPascalCase(hint, "Model");
    if (!usedNames.has(base)) {
      usedNames.add(base);
      return base;
    }
    let idx = 2;
    while (usedNames.has(`${base}${idx}`)) idx += 1;
    const candidate = `${base}${idx}`;
    usedNames.add(candidate);
    return candidate;
  }

  function renderType(node, hint) {
    switch (node.kind) {
      case "string":
        return "string";
      case "int":
      case "float":
        return "number";
      case "boolean":
        return "boolean";
      case "null":
        return "null";
      case "unknown":
        return "unknown";
      case "array": {
        const inner = renderType(node.element, singularize(hint));
        return inner.includes("|") ? `(${inner})[]` : `${inner}[]`;
      }
      case "union": {
        const parts = node.variants.map((v) => renderType(v, hint));
        return [...new Set(parts)].join(" | ");
      }
      case "object": {
        const entries = Object.entries(node.fields);
        if (entries.length === 0) return "Record<string, unknown>";
        const ifaceName = allocName(hint);
        const lines = [`${exportKw}interface ${ifaceName} {`];
        for (const [key, field] of entries) {
          const propType = renderType(field.type, key);
          const opt = field.optional ? "?" : "";
          lines.push(`  ${readonlyFlag}${quoteJsProp(key)}${opt}: ${propType};`);
        }
        lines.push("}");
        defs.push(lines.join("\n"));
        return ifaceName;
      }
      default:
        return "unknown";
    }
  }

  if (ast.kind === "object") {
    renderType(ast, rootName);
  } else {
    const topType = renderType(ast, rootName);
    defs.push(`${exportKw}type ${rootName} = ${topType};`);
  }

  return defs.join("\n\n");
}

// ============================================================================
// 2. JSON -> Zod Schema
// ============================================================================

export function inferZodSchema(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const rootName = toPascalCase(options.rootName || "RootPayload", "RootPayload");
  const smartFormats = options.smartFormats !== false;
  const ast = inferAst(data);

  function renderZod(node, indent = 0) {
    const pad = "  ".repeat(indent);
    const padIn = "  ".repeat(indent + 1);
    switch (node.kind) {
      case "string": {
        if (smartFormats) {
          const fmt = detectStringFormat(node.sample);
          if (fmt === "uuid") return "z.string().uuid()";
          if (fmt === "email") return "z.string().email()";
          if (fmt === "url") return "z.string().url()";
          if (fmt === "datetime") return "z.string().datetime()";
        }
        return "z.string()";
      }
      case "int":
        return "z.number().int()";
      case "float":
        return "z.number()";
      case "boolean":
        return "z.boolean()";
      case "null":
        return "z.null()";
      case "unknown":
        return "z.unknown()";
      case "array":
        return `z.array(${renderZod(node.element, indent)})`;
      case "union": {
        const hasNull = node.variants.some((v) => v.kind === "null");
        const rest = node.variants.filter((v) => v.kind !== "null");
        if (rest.length === 1 && hasNull) {
          return `${renderZod(rest[0], indent)}.nullable()`;
        }
        const rendered = node.variants.map((v) => renderZod(v, indent));
        return `z.union([${rendered.join(", ")}])`;
      }
      case "object": {
        const entries = Object.entries(node.fields);
        if (entries.length === 0) return "z.record(z.string(), z.unknown())";
        const lines = ["z.object({"];
        for (const [key, field] of entries) {
          let expr = renderZod(field.type, indent + 1);
          if (field.optional) expr += ".optional()";
          lines.push(`${padIn}${quoteJsProp(key)}: ${expr},`);
        }
        lines.push(`${pad}})`);
        return lines.join("\n");
      }
      default:
        return "z.unknown()";
    }
  }

  const schemaVar = `${rootName}Schema`;
  return [
    `import { z } from "zod";`,
    "",
    `export const ${schemaVar} = ${renderZod(ast, 0)};`,
    "",
    `export type ${rootName} = z.infer<typeof ${schemaVar}>;`,
  ].join("\n");
}

// ============================================================================
// 3. JSON -> Go Struct
// ============================================================================

export function inferGoStruct(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const rootName = toPascalCase(options.rootName || "RootPayload", "RootPayload");
  const packageName = toSnakeCase(options.packageName || "models", "models");
  const omitempty = options.omitempty !== false;
  const ast = inferAst(data);

  const structs = [];
  const usedNames = new Set();

  function allocStruct(hint) {
    const base = toGoExportedName(hint, "Model");
    if (!usedNames.has(base)) {
      usedNames.add(base);
      return base;
    }
    let idx = 2;
    while (usedNames.has(`${base}${idx}`)) idx += 1;
    const candidate = `${base}${idx}`;
    usedNames.add(candidate);
    return candidate;
  }

  function renderGoType(node, hint) {
    switch (node.kind) {
      case "string":
        return "string";
      case "int":
        return "int64";
      case "float":
        return "float64";
      case "boolean":
        return "bool";
      case "null":
      case "unknown":
        return "any";
      case "array":
        return `[]${renderGoType(node.element, singularize(hint))}`;
      case "union": {
        const nonNull = node.variants.filter((v) => v.kind !== "null");
        const hasNull = node.variants.some((v) => v.kind === "null");
        if (nonNull.length === 1 && hasNull) {
          const inner = renderGoType(nonNull[0], hint);
          if (inner.startsWith("[]") || inner === "any") return inner;
          return `*${inner}`;
        }
        return "any";
      }
      case "object": {
        const entries = Object.entries(node.fields);
        if (entries.length === 0) return "map[string]any";
        const name = allocStruct(hint);
        const lines = [`type ${name} struct {`];
        for (const [key, field] of entries) {
          const goField = toGoExportedName(key, "Field");
          let goType = renderGoType(field.type, key);
          if (field.optional && !goType.startsWith("*") && !goType.startsWith("[]") && goType !== "any") {
            goType = `*${goType}`;
          }
          const tagSuffix = omitempty || field.optional ? ",omitempty" : "";
          lines.push(`\t${goField} ${goType} \`json:"${key}${tagSuffix}"\``);
        }
        lines.push("}");
        structs.push(lines.join("\n"));
        return name;
      }
      default:
        return "any";
    }
  }

  if (ast.kind === "object") {
    renderGoType(ast, rootName);
  } else {
    const top = renderGoType(ast, rootName);
    structs.push(`type ${rootName} = ${top}`);
  }

  return [`package ${packageName}`, "", ...structs.reverse().flatMap((s) => [s, ""])].join("\n").trimEnd();
}

// ============================================================================
// 4. JSON -> Python Pydantic v2 Model
// ============================================================================

const PY_RESERVED = new Set([
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def",
  "del", "elif", "else", "except", "False", "finally", "for", "from", "global",
  "if", "import", "in", "is", "lambda", "None", "nonlocal", "not", "or", "pass",
  "raise", "return", "True", "try", "while", "with", "yield", "type", "schema",
]);

export function inferPydantic(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const rootName = toPascalCase(options.rootName || "RootPayload", "RootPayload");
  const ast = inferAst(data);

  const classes = [];
  const usedNames = new Set();
  let needsAny = false;
  let needsField = false;

  function allocClass(hint) {
    const base = toPascalCase(hint, "Model");
    if (!usedNames.has(base)) {
      usedNames.add(base);
      return base;
    }
    let idx = 2;
    while (usedNames.has(`${base}${idx}`)) idx += 1;
    const candidate = `${base}${idx}`;
    usedNames.add(candidate);
    return candidate;
  }

  function renderPyType(node, hint) {
    switch (node.kind) {
      case "string":
        return "str";
      case "int":
        return "int";
      case "float":
        return "float";
      case "boolean":
        return "bool";
      case "null":
        return "None";
      case "unknown":
        needsAny = true;
        return "Any";
      case "array":
        return `list[${renderPyType(node.element, singularize(hint))}]`;
      case "union": {
        const parts = [...new Set(node.variants.map((v) => renderPyType(v, hint)))];
        return parts.join(" | ");
      }
      case "object": {
        const entries = Object.entries(node.fields);
        if (entries.length === 0) {
          needsAny = true;
          return "dict[str, Any]";
        }
        const clsName = allocClass(hint);
        const lines = [`class ${clsName}(BaseModel):`];
        for (const [key, field] of entries) {
          let pyName = toSnakeCase(key, "field");
          if (PY_RESERVED.has(pyName)) pyName = `${pyName}_`;
          const pyType = renderPyType(field.type, key);
          const fullType = field.optional && !pyType.includes("None") ? `${pyType} | None` : pyType;
          const needsAlias = pyName !== key;
          if (needsAlias) needsField = true;
          if (field.optional && needsAlias) {
            lines.push(`    ${pyName}: ${fullType} = Field(default=None, alias=${JSON.stringify(key)})`);
          } else if (field.optional) {
            lines.push(`    ${pyName}: ${fullType} = None`);
          } else if (needsAlias) {
            lines.push(`    ${pyName}: ${fullType} = Field(..., alias=${JSON.stringify(key)})`);
          } else {
            lines.push(`    ${pyName}: ${fullType}`);
          }
        }
        classes.push(lines.join("\n"));
        return clsName;
      }
      default:
        needsAny = true;
        return "Any";
    }
  }

  let extraAlias = "";
  if (ast.kind === "object") {
    renderPyType(ast, rootName);
  } else {
    const t = renderPyType(ast, rootName);
    extraAlias = `${rootName} = ${t}`;
  }

  const imports = ["from __future__ import annotations"];
  if (needsAny) imports.push("from typing import Any");
  imports.push(needsField ? "from pydantic import BaseModel, Field" : "from pydantic import BaseModel");

  const body = [...classes];
  if (extraAlias) body.push(extraAlias);

  return [...imports, "", ...body.flatMap((c) => [c, ""])].join("\n").trimEnd();
}

// ============================================================================
// 5. JSON -> PostgreSQL / SQLite CREATE TABLE
// ============================================================================

export function inferSqlCreateTable(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const dialect = (options.dialect || "postgres").toLowerCase() === "sqlite" ? "sqlite" : "postgres";
  const tableName = toSnakeCase(options.tableName || "records", "records");

  const ast = inferAst(data);
  let targetObj = null;
  if (ast.kind === "object") {
    targetObj = ast;
  } else if (ast.kind === "array" && ast.element.kind === "object") {
    targetObj = ast.element;
  } else if (ast.kind === "array" && ast.element.kind === "union") {
    const objVar = ast.element.variants.find((v) => v.kind === "object");
    if (objVar) targetObj = objVar;
  }

  if (!targetObj || Object.keys(targetObj.fields).length === 0) {
    throw new Error("SQL DDL generation requires a JSON object or array of JSON objects.");
  }

  function mapSqlType(node, colName) {
    const isId = colName === "id";
    if (node.kind === "union") {
      const nonNull = node.variants.filter((v) => v.kind !== "null");
      if (nonNull.length === 1) return mapSqlType(nonNull[0], colName);
      return dialect === "postgres" ? "JSONB" : "TEXT";
    }
    switch (node.kind) {
      case "int":
        return dialect === "postgres" ? (isId ? "BIGINT PRIMARY KEY" : "BIGINT") : (isId ? "INTEGER PRIMARY KEY" : "INTEGER");
      case "float":
        return dialect === "postgres" ? "DOUBLE PRECISION" : "REAL";
      case "boolean":
        return dialect === "postgres" ? "BOOLEAN" : "INTEGER";
      case "string": {
        const fmt = detectStringFormat(node.sample);
        if (dialect === "postgres") {
          if (fmt === "uuid") return isId ? "UUID PRIMARY KEY" : "UUID";
          if (fmt === "datetime") return "TIMESTAMPTZ";
          return isId ? "TEXT PRIMARY KEY" : "TEXT";
        }
        return isId ? "TEXT PRIMARY KEY" : "TEXT";
      }
      case "object":
      case "array":
        return dialect === "postgres" ? "JSONB" : "TEXT";
      default:
        return dialect === "postgres" ? "TEXT" : "TEXT";
    }
  }

  const colLines = [];
  for (const [key, field] of Object.entries(targetObj.fields)) {
    const col = toSnakeCase(key, "col");
    const hasNull =
      field.optional ||
      field.type.kind === "null" ||
      (field.type.kind === "union" && field.type.variants.some((v) => v.kind === "null"));
    const sqlType = mapSqlType(field.type, col);
    const nullableClause = sqlType.includes("PRIMARY KEY") || hasNull ? "" : " NOT NULL";
    colLines.push(`  "${col}" ${sqlType}${nullableClause}`);
  }

  return `CREATE TABLE "${tableName}" (\n${colLines.join(",\n")}\n);`;
}

// ============================================================================
// 6. JSON <-> RFC-4180 CSV
// ============================================================================

function flattenRecord(obj, prefix = "", out = {}) {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    out[prefix || "value"] = obj;
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      flattenRecord(v, key, out);
    } else {
      out[key] = Array.isArray(v) ? JSON.stringify(v) : v;
    }
  }
  return out;
}

function escapeCsvCell(val, delimiter = ",") {
  if (val === null || val === undefined) return "";
  const str = String(val);
  const mustQuote =
    str.includes(delimiter) || str.includes('"') || str.includes("\n") || str.includes("\r");
  if (!mustQuote) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

export function jsonToCsv(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  const delimiter = options.delimiter || ",";
  const flatten = options.flatten !== false;
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) return "";

  const normalized = rows.map((row) =>
    row && typeof row === "object" && !Array.isArray(row)
      ? flatten
        ? flattenRecord(row)
        : Object.fromEntries(
            Object.entries(row).map(([k, v]) => [k, typeof v === "object" && v !== null ? JSON.stringify(v) : v])
          )
      : { value: row }
  );

  const headers = [];
  const headerSet = new Set();
  for (const r of normalized) {
    for (const k of Object.keys(r)) {
      if (!headerSet.has(k)) {
        headerSet.add(k);
        headers.push(k);
      }
    }
  }

  const lines = [headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter)];
  for (const r of normalized) {
    lines.push(headers.map((h) => escapeCsvCell(r[h], delimiter)).join(delimiter));
  }
  return lines.join("\n");
}

function parseCsvRows(text, delimiter = ",") {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (inQuotes) throw new Error("Unterminated quoted field in CSV.");
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

function coerceCsvValue(raw) {
  if (raw === "") return "";
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) return num;
  }
  return raw;
}

export function csvToJson(csvInput, options = {}) {
  if (typeof csvInput !== "string" || !csvInput.trim()) {
    throw new Error("Input CSV is empty.");
  }
  const delimiter = options.delimiter || ",";
  const inferTypes = options.inferTypes !== false;
  const rows = parseCsvRows(csvInput, delimiter);
  if (rows.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = rows[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      const val = c < r.length ? r[c] : "";
      obj[headers[c]] = inferTypes ? coerceCsvValue(val) : val;
    }
    out.push(obj);
  }
  return JSON.stringify(out, null, 2);
}

// ============================================================================
// 7. .env <-> JSON
// ============================================================================

export function envToJson(envInput, options = {}) {
  if (typeof envInput !== "string") throw new Error(".env input must be a string.");
  const coerce = Boolean(options.coerce);
  const result = {};
  const lines = envInput.replace(/\r\n/g, "\n").split("\n");

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7).trim();

    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!key) continue;

    let rawVal = line.slice(eqIdx + 1).trim();
    let val = "";

    if (rawVal.startsWith('"') || rawVal.startsWith("'")) {
      const quote = rawVal[0];
      let buf = rawVal.slice(1);
      while (!findClosingQuote(buf, quote) && i + 1 < lines.length) {
        i += 1;
        buf += "\n" + lines[i];
      }
      const closePos = findClosingQuoteIndex(buf, quote);
      const inner = closePos >= 0 ? buf.slice(0, closePos) : buf;
      val =
        quote === '"'
          ? inner.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "\t").replace(/\\"/g, '"').replace(/\\\\/g, "\\")
          : inner;
    } else {
      const hashIdx = rawVal.search(/\s+#/);
      val = (hashIdx >= 0 ? rawVal.slice(0, hashIdx) : rawVal).trim();
    }

    if (coerce) {
      if (val === "true") result[key] = true;
      else if (val === "false") result[key] = false;
      else if (val === "null") result[key] = null;
      else if (/^-?\d+(\.\d+)?$/.test(val)) result[key] = Number(val);
      else result[key] = val;
    } else {
      result[key] = val;
    }
  }

  return JSON.stringify(result, null, 2);
}

function findClosingQuoteIndex(str, quote) {
  for (let i = 0; i < str.length; i += 1) {
    if (quote === '"' && str[i] === "\\") {
      i += 1;
      continue;
    }
    if (str[i] === quote) return i;
  }
  return -1;
}

function findClosingQuote(str, quote) {
  return findClosingQuoteIndex(str, quote) !== -1;
}

export function jsonToEnv(jsonInput, options = {}) {
  const data = parseJsonSafe(jsonInput);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("jsonToEnv expects a flat or nested JSON object.");
  }
  const flat = flattenRecord(data);
  const exportPrefix = options.exportPrefix ? "export " : "";
  const lines = [];

  for (const [k, v] of Object.entries(flat)) {
    const envKey = k.replace(/[^a-zA-Z0-9_]/g, "_").toUpperCase();
    if (v === null || v === undefined) {
      lines.push(`${exportPrefix}${envKey}=`);
      continue;
    }
    const str = String(v);
    const needsQuotes = /[\s#"'\\=\n\r\t]/.test(str) || str === "";
    if (needsQuotes) {
      const escaped = str
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\t/g, "\\t");
      lines.push(`${exportPrefix}${envKey}="${escaped}"`);
    } else {
      lines.push(`${exportPrefix}${envKey}=${str}`);
    }
  }
  return lines.join("\n");
}

// ============================================================================
// 8. Offline JWT Decoder & Expiry Checker
// ============================================================================

export function decodeBase64UrlToBytes(b64u) {
  let b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function encodeBytesToBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function formatDuration(secDiff) {
  const abs = Math.abs(Math.round(secDiff));
  const days = Math.floor(abs / 86400);
  const hrs = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hrs) parts.push(`${hrs}h`);
  if (mins) parts.push(`${mins}m`);
  if (secs || parts.length === 0) parts.push(`${secs}s`);
  return parts.join(" ");
}

export function decodeJwt(tokenInput, nowEpochSec = Math.floor(Date.now() / 1000)) {
  if (typeof tokenInput !== "string" || !tokenInput.trim()) {
    throw new Error("JWT token is empty.");
  }
  const token = tokenInput.trim().replace(/^Bearer\s+/i, "");
  const segments = token.split(".");
  if (segments.length !== 3) {
    throw new Error(`Expected 3 JWT segments (header.payload.signature), got ${segments.length}.`);
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let header;
  let payload;
  try {
    header = JSON.parse(decoder.decode(decodeBase64UrlToBytes(segments[0])));
  } catch (err) {
    throw new Error(`Failed to decode JWT header: ${err.message}`);
  }
  try {
    payload = JSON.parse(decoder.decode(decodeBase64UrlToBytes(segments[1])));
  } catch (err) {
    throw new Error(`Failed to decode JWT payload: ${err.message}`);
  }

  const warnings = [];
  if (String(header.alg || "").toLowerCase() === "none") {
    warnings.push("Insecure algorithm: alg=none (unauthenticated token).");
  }
  if (!segments[2]) {
    warnings.push("Empty signature segment.");
  }

  let status = "no_exp";
  let statusSummary = "No exp claim present";
  if (typeof payload.nbf === "number" && nowEpochSec < payload.nbf) {
    status = "not_yet_valid";
    statusSummary = `Not valid for ${formatDuration(payload.nbf - nowEpochSec)}`;
  } else if (typeof payload.exp === "number") {
    const diff = payload.exp - nowEpochSec;
    if (diff <= 0) {
      status = "expired";
      statusSummary = `Expired ${formatDuration(diff)} ago`;
    } else {
      status = "valid";
      statusSummary = `Valid — expires in ${formatDuration(diff)}`;
    }
  }

  const timestamps = {};
  for (const claim of ["iat", "nbf", "exp", "auth_time"]) {
    if (typeof payload[claim] === "number") {
      timestamps[claim] = new Date(payload[claim] * 1000).toISOString();
    }
  }

  return {
    header,
    payload,
    signature: segments[2],
    status,
    statusSummary,
    timestamps,
    warnings,
  };
}

// ============================================================================
// 9. Webhook HMAC-SHA256 Signer & Verifier (Web Crypto API)
// ============================================================================

function getSubtle() {
  if (globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto.subtle;
  throw new Error("Web Crypto subtle API is unavailable in this environment.");
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function signHmacSha256(secret, payload, format = "hex") {
  if (typeof secret !== "string" || !secret.length) {
    throw new Error("Webhook secret cannot be empty.");
  }
  const subtle = getSubtle();
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await subtle.sign("HMAC", key, enc.encode(String(payload ?? "")));
  const bytes = new Uint8Array(sigBuf);
  const hex = bytesToHex(bytes);
  const b64 = bytesToBase64(bytes);

  if (format === "sha256-hex") return `sha256=${hex}`;
  if (format === "base64") return b64;
  return hex;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyHmacSha256(secret, payload, providedSignature, format = "auto") {
  if (!providedSignature || typeof providedSignature !== "string") {
    return { valid: false, expectedHex: await signHmacSha256(secret, payload, "hex"), reason: "Signature is empty." };
  }
  const clean = providedSignature.trim();
  const expectedHex = await signHmacSha256(secret, payload, "hex");
  const expectedPrefixed = `sha256=${expectedHex}`;
  const expectedB64 = await signHmacSha256(secret, payload, "base64");

  let valid = false;
  if (format === "hex") valid = constantTimeEqual(clean.toLowerCase(), expectedHex);
  else if (format === "sha256-hex") valid = constantTimeEqual(clean.toLowerCase(), expectedPrefixed);
  else if (format === "base64") valid = constantTimeEqual(clean, expectedB64);
  else {
    valid =
      constantTimeEqual(clean.toLowerCase(), expectedHex) ||
      constantTimeEqual(clean.toLowerCase(), expectedPrefixed) ||
      constantTimeEqual(clean, expectedB64);
  }

  return {
    valid,
    expectedHex,
    expectedPrefixed,
    expectedBase64: expectedB64,
  };
}

// ============================================================================
// 10. Cron Expression Explainer + Next 5 Execution Times
// ============================================================================

const CRON_ALIASES = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

const MONTH_NAMES = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const DOW_NAMES = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

function parseCronToken(token, min, max, nameMap, normalize7to0 = false) {
  const set = new Set();
  const parts = token.split(",");
  for (const part of parts) {
    const [rangeRaw, stepRaw] = part.split("/");
    const step = stepRaw !== undefined ? Number(stepRaw) : 1;
    if (!Number.isInteger(step) || step < 1) {
      throw new Error(`Invalid cron step "${part}"`);
    }

    let start = min;
    let end = max;
    if (rangeRaw !== "*") {
      if (rangeRaw.includes("-")) {
        const [a, b] = rangeRaw.split("-");
        start = resolveCronAtom(a, min, max, nameMap, normalize7to0);
        end = resolveCronAtom(b, min, max, nameMap, normalize7to0);
        if (start > end) throw new Error(`Invalid cron range "${part}"`);
      } else {
        start = resolveCronAtom(rangeRaw, min, max, nameMap, normalize7to0);
        end = stepRaw !== undefined ? max : start;
      }
    }

    for (let v = start; v <= end; v += step) {
      set.add(normalize7to0 && v === 7 ? 0 : v);
    }
  }
  return set;
}

function resolveCronAtom(raw, min, max, nameMap, allow7 = false) {
  const lower = raw.toLowerCase();
  if (nameMap && Object.prototype.hasOwnProperty.call(nameMap, lower)) {
    return nameMap[lower];
  }
  if (!/^\d+$/.test(raw)) throw new Error(`Invalid cron token "${raw}"`);
  const n = Number(raw);
  const top = allow7 ? 7 : max;
  if (n < min || n > top) throw new Error(`Cron value ${n} out of range [${min}, ${top}]`);
  return n;
}

export function parseCron(expr) {
  if (typeof expr !== "string" || !expr.trim()) {
    throw new Error("Cron expression is empty.");
  }
  const normalized = CRON_ALIASES[expr.trim().toLowerCase()] || expr.trim();
  const fields = normalized.split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(`Expected 5 cron fields (minute hour dom month dow), got ${fields.length}.`);
  }
  const [minStr, hourStr, domStr, monStr, dowStr] = fields;
  return {
    expression: normalized,
    fields: { minStr, hourStr, domStr, monStr, dowStr },
    minutes: parseCronToken(minStr, 0, 59, null, false),
    hours: parseCronToken(hourStr, 0, 23, null, false),
    doms: parseCronToken(domStr, 1, 31, null, false),
    months: parseCronToken(monStr, 1, 12, MONTH_NAMES, false),
    dows: parseCronToken(dowStr, 0, 6, DOW_NAMES, true),
    domWildcard: domStr === "*",
    dowWildcard: dowStr === "*",
  };
}

function describeField(raw, unit, names = null) {
  if (raw === "*") return `every ${unit}`;
  if (raw.startsWith("*/")) return `every ${raw.slice(2)} ${unit}s`;
  if (names) {
    const mapped = raw
      .split(",")
      .map((p) => {
        const idx = Number(p);
        return Number.isInteger(idx) && names[idx] ? names[idx] : p;
      })
      .join(", ");
    return `on ${mapped}`;
  }
  return `at ${unit} ${raw}`;
}

export function explainCron(expr) {
  const parsed = parseCron(expr);
  const { minStr, hourStr, domStr, monStr, dowStr } = parsed.fields;
  const dowLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const monthLabels = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  let summary = "";
  if (minStr === "0" && hourStr === "0" && domStr === "*" && monStr === "*" && dowStr === "*") {
    summary = "Runs every day at 00:00 UTC.";
  } else if (minStr.startsWith("*/") && hourStr === "*" && domStr === "*" && monStr === "*" && dowStr === "*") {
    summary = `Runs every ${minStr.slice(2)} minutes.`;
  } else if (minStr === "0" && hourStr.startsWith("*/") && domStr === "*" && monStr === "*" && dowStr === "*") {
    summary = `Runs every ${hourStr.slice(2)} hours at minute 0.`;
  } else {
    summary = [
      `Minute: ${describeField(minStr, "minute")}`,
      `Hour: ${describeField(hourStr, "hour")}`,
      `Day of month: ${describeField(domStr, "day")}`,
      `Month: ${describeField(monStr, "month", monthLabels)}`,
      `Day of week: ${describeField(dowStr, "weekday", dowLabels)}`,
    ].join(" · ");
  }

  return {
    normalized: parsed.expression,
    summary,
    breakdown: {
      minute: describeField(minStr, "minute"),
      hour: describeField(hourStr, "hour"),
      dayOfMonth: describeField(domStr, "day"),
      month: describeField(monStr, "month", monthLabels),
      dayOfWeek: describeField(dowStr, "weekday", dowLabels),
    },
  };
}

export function nextCronRuns(expr, count = 5, fromDate = new Date()) {
  const parsed = parseCron(expr);
  const runs = [];
  // Start from next whole UTC minute after fromDate
  const cursor = new Date(fromDate.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  const maxIterations = 525960 * 4; // up to 4 years of minutes
  for (let i = 0; i < maxIterations && runs.length < count; i += 1) {
    const month = cursor.getUTCMonth() + 1;
    if (!parsed.months.has(month)) {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const dom = cursor.getUTCDate();
    const dow = cursor.getUTCDay();
    const domMatch = parsed.doms.has(dom);
    const dowMatch = parsed.dows.has(dow);
    const dayMatches =
      parsed.domWildcard && parsed.dowWildcard
        ? true
        : parsed.domWildcard
          ? dowMatch
          : parsed.dowWildcard
            ? domMatch
            : domMatch || dowMatch;

    if (!dayMatches) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const hour = cursor.getUTCHours();
    if (!parsed.hours.has(hour)) {
      cursor.setUTCHours(hour + 1, 0, 0, 0);
      continue;
    }

    const minute = cursor.getUTCMinutes();
    if (parsed.minutes.has(minute)) {
      runs.push(cursor.toISOString());
    }
    cursor.setUTCMinutes(minute + 1);
  }

  return runs;
}

// ============================================================================
// 11. UUID v4 / Base64 / Base64URL / URL / Hex Codec
// ============================================================================

export function generateUuidV4(count = 1) {
  const n = Math.max(1, Math.min(100, Number(count) || 1));
  const uuids = [];
  for (let i = 0; i < n; i += 1) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytesToHex(bytes);
    uuids.push(
      `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    );
  }
  return uuids;
}

export function encodeBase64(text) {
  const bytes = new TextEncoder().encode(String(text ?? ""));
  return bytesToBase64(bytes);
}

export function decodeBase64(b64) {
  const clean = String(b64 ?? "").trim();
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(String(text ?? ""));
  return encodeBytesToBase64Url(bytes);
}

export function decodeBase64Url(b64u) {
  const bytes = decodeBase64UrlToBytes(String(b64u ?? "").trim());
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function encodeUrl(text) {
  return encodeURIComponent(String(text ?? ""));
}

export function decodeUrl(text) {
  return decodeURIComponent(String(text ?? ""));
}

export function encodeHex(text) {
  const bytes = new TextEncoder().encode(String(text ?? ""));
  return bytesToHex(bytes);
}

export function decodeHex(hexStr) {
  const clean = String(hexStr ?? "").replace(/[\s:]/g, "").replace(/^0x/i, "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hexadecimal string.");
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
