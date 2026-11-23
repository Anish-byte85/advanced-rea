/**
 * Advanced REA Lab v0.4 — SQLite schema extraction (rebuild loop, data layer).
 * Reads tables/indexes/views/triggers + row counts + per-column inferred types
 * from a live SQLite file, and emits: DDL draft + ORM-style model skeletons.
 * Implementation: delegates introspection to python3 stdlib sqlite3
 * (read-only open) — no native Node dependency needed.
 */
import { existsSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const PY = `
import json, sqlite3, sys, os
path = sys.argv[1]
if not os.path.exists(path):
    print(json.dumps({"ok": False, "error": "DB_NOT_FOUND"})); sys.exit(0)
con = sqlite3.connect("file:" + path + "?mode=ro", uri=True)
con.row_factory = sqlite3.Row
cur = con.cursor()
def rows(sql):
    try: return [dict(r) for r in cur.execute(sql).fetchall()]
    except Exception as e:
        return {"error": str(e)}
tables = rows("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
views  = rows("SELECT name, sql FROM sqlite_master WHERE type='view'")
triggers = rows("SELECT name, sql FROM sqlite_master WHERE type='trigger'")
indexes = rows("SELECT name, tbl_name, sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL")
info = {}
for t in (tables if isinstance(tables, list) else []):
    name = t["name"]
    cols = rows("PRAGMA table_info(" + '"' + name.replace('"', '""') + '"' + ")")
    try: cnt = cur.execute('SELECT COUNT(*) FROM "' + name.replace('"','""') + '"').fetchone()[0]
    except Exception: cnt = None
    samples = []
    try:
        for r in cur.execute('SELECT * FROM "' + name.replace('"','""') + '" LIMIT 2'):
            samples.append({k: (str(v)[:60] if v is not None else None) for k, v in dict(zip([d[0] for d in cur.description], r)).items()})
    except Exception: pass
    info[name] = {"ddl": t["sql"], "columns": cols, "rowCount": cnt, "sampleRows": samples}
fk = rows("PRAGMA foreign_key_list") if False else None
print(json.dumps({"ok": True, "tables": info, "views": views, "triggers": triggers, "indexes": indexes}))
`;

function camel(s) { return String(s).replace(/[-_](\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()); }

export async function sqliteSchema({ db, out, sampleRows }) {
  if (!db || !existsSync(db)) return { ok: false, error: "DB_NOT_FOUND", detail: String(db) };
  let raw;
  try {
    raw = execFileSync("python3", ["-c", PY, resolve(db)], { encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  } catch (e) {
    return { ok: false, error: "PYTHON_FAILED", detail: String(e.message).slice(0, 300), recovery: ["python3 with stdlib sqlite3 is required"] };
  }
  let data;
  try { data = JSON.parse(raw); } catch { return { ok: false, error: "INTROSPECT_PARSE_FAILED" }; }
  if (!data.ok) return data;

  const tableNames = Object.keys(data.tables || {});
  const ddlDraft = tableNames.map((t) => data.tables[t].ddl + ";").join("\n\n");
  const models = tableNames.map((t) => {
    const cols = (data.tables[t].columns || []).map((c) => `  ${camel(c.name)}: ${(/INT/i.test(c.type || "") ? "number" : /REAL|FLOA|DOUB/i.test(c.type || "") ? "number" : "string")} // ${c.type || "affinity:text"}${c.pk ? " (pk)" : ""}`);
    return `// model: ${t} (~${data.tables[t].rowCount} rows)\nexport interface ${t.replace(/s$/, "").replace(/^\w/, (c) => c.toUpperCase())} {\n${cols.join("\n") || "  // (no columns parsed)"}\n}`;
  }).join("\n\n");

  const result = {
    ok: true,
    db,
    tableCount: tableNames.length,
    tables: Object.fromEntries(tableNames.map((t) => [t, { rowCount: data.tables[t].rowCount, columns: (data.tables[t].columns || []).map((c) => c.name) }])),
    views: (data.views || []).map((v) => v.name),
    triggers: (data.triggers || []).map((v) => v.name),
    indexes: (data.indexes || []).map((v) => v.name),
    ddlDraft,
    modelSkeleton: models,
    sampleRowsIncluded: sampleRows ? tableNames.map((t) => data.tables[t].sampleRows).filter(Boolean) : "excluded (set sampleRows:true)",
    provenance: "observation (read-only introspection via python3 sqlite3)",
  };
  if (out) {
    writeFileSync(resolve(out), JSON.stringify(result, null, 2));
    result.outputFile = resolve(out);
  }
  return result;
}
