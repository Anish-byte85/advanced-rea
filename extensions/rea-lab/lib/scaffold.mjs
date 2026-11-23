/**
 * REA Lab v0.3 — Project scaffolder (rebuild loop, step 2).
 * Takes a blueprint (from web-capture / apk-blueprint) and generates a
 * starter project an agent then fleshes out. Honest: structural scaffold —
 * the agent provides behavior. Everything written under --out.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

function webScaffold(bp) {
  const palette = (bp.design?.palette || []).map((p) => p.hex).filter(Boolean);
  const c = { primary: palette[0] || "#5eead4", bg: palette[1] || "#0f1420", text: palette[2] || "#e2e8f0", accent: palette[3] || "#94a3b8" };
  const font = bp.design?.fonts?.[0]?.family || "system-ui, sans-serif";
  const headings = bp.structure?.headings?.length ? bp.structure.headings : [{ level: "H1", text: bp.meta?.title || "App" }];
  const nav = (bp.structure?.navLinks || []).slice(0, 10);
  const forms = bp.structure?.forms || [];
  const buttons = (bp.structure?.buttons || []).slice(0, 6);

  const navHtml = nav.length ? `<nav>${nav.map((l) => `<a href="${esc(l.href)}">${esc(l.text)}</a>`).join(" · ")}</nav>` : "";
  const sectionsHtml = headings.map((h) => {
    const tag = (h.level || "H2").toLowerCase();
    return `<${tag}>${esc(h.text)}</${tag}>\n  <p>(${esc(tag.toUpperCase())} section — flesh out behavior here)</p>`;
  }).join("\n  ");
  const formsHtml = forms.map((f) => `<form data-action="${esc(f.action || "")}">\n    ${f.fields.map((fl) => `<${fl.tag === "textarea" ? "textarea" : "input"} ${fl.tag !== "textarea" ? `type="${esc(fl.type || "text")}"` : ""} name="${esc(fl.name || "")}" placeholder="${esc(fl.placeholder || "")}">`).join("\n    ")}\n    <button type="submit">Submit</button>\n  </form>`).join("\n  ");
  const btnsHtml = buttons.map((b) => `<button type="button">${esc(b)}</button>`).join("\n  ");

  const html = `<!DOCTYPE html>
<html lang="${esc(bp.meta?.lang || "en")}">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(bp.meta?.title || "Scaffolded App")}</title>
<meta name="description" content="${esc(bp.meta?.description || "")}">
<style>
  :root { --primary:${c.primary}; --bg:${c.bg}; --text:${c.text}; --accent:${c.accent}; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family:${font.includes('"') ? font : `'${font.split(",")[0].trim()}', ${font.split(",").slice(1).join(",").trim() || "sans-serif"}`}; background:var(--bg); color:var(--text); padding:40px; line-height:1.6; }
  h1,h2,h3 { color:var(--primary); margin:18px 0 8px; }
  nav a { color:var(--accent); text-decoration:none; margin-right:8px; }
  button, input, textarea, select { font:inherit; padding:10px 14px; border-radius:8px; border:1px solid var(--accent); background:transparent; color:var(--text); margin:4px 0; }
  button { background:var(--primary); color:var(--bg); border:0; font-weight:700; cursor:pointer; }
  form { margin:12px 0; }
  footer { margin-top:40px; color:var(--accent); font-size:13px; }
</style>
</head>
<body>
  ${navHtml}
  ${sectionsHtml}
  ${formsHtml}
  ${btnsHtml}
  <footer>Scaffolded by REA Lab from a blueprint of ${esc(bp.source || "unknown source")} — structure preserved, behavior to be implemented by the agent.</footer>
</body>
</html>
`;
  return { "index.html": html };
}

function androidScaffold(bp) {
  const pkg = bp.package || "com.example.app";
  const activity = (bp.launcherActivity || `${pkg}.MainActivity`).split(".").pop();
  const perms = (bp.permissions || []).map((p) => `    <uses-permission android:name="${p}" />`).join("\n");
  const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${pkg}">
    <uses-sdk android:minSdkVersion="${bp.minSdk || 21}" android:targetSdkVersion="${bp.targetSdk || 34}" />
${perms}
    <application android:label="${esc(bp.label || "Rebuilt App")}">
        <activity android:name=".${activity}" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
  return {
    "AndroidManifest.xml": manifest,
    "BUILD.md": `# Rebuild plan (from blueprint)\n\nPackage: \`${pkg}\`\nLauncher: \`${bp.launcherActivity || "?"}\`\n\nBuild with the REA Lab pipeline:\n\n    node extensions/rea-lab/bin/rea-lab.mjs build-apk --src <this-dir> --out app-debug.apk\n\nRules: interface-implementation pattern (no anonymous classes), javac -parameters -g, build-tools 34.0.0.\n`,
  };
}

export async function scaffold({ blueprint, out, kind }) {
  if (!blueprint || !existsSync(blueprint)) return { ok: false, error: "BLUEPRINT_NOT_FOUND", detail: String(blueprint) };
  if (!out) return { ok: false, error: "OUT_REQUIRED" };
  let bp;
  try { bp = JSON.parse(readFileSync(blueprint, "utf8")); }
  catch (e) { return { ok: false, error: "BLUEPRINT_PARSE_FAILED", detail: e.message }; }

  const type = kind || (bp.structure && bp.design ? "web" : bp.components ? "android" : null);
  if (!type) return { ok: false, error: "UNKNOWN_BLUEPRINT_KIND", detail: "expected web blueprint (design+structure) or android blueprint (components)" };

  const files = type === "web" ? webScaffold(bp) : androidScaffold(bp);
  if (type === "web" && bp.design?.palette) {
    // v0.4: design tokens → Tailwind config (roadmap #58)
    const hexes = bp.design.palette.map((x) => x.hex).filter(Boolean);
    const tail = `// Generated by Advanced REA Lab v0.4 from blueprint design tokens
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./**/*.html", "./src/**/*.js"],
  theme: {
    extend: {
      colors: {
        brand: ${JSON.stringify(hexes[0] || "#5eead4")},
        surface: ${JSON.stringify(hexes[1] || "#0f1420")},
        ink: ${JSON.stringify(hexes[2] || "#e2e8f0")},
        muted: ${JSON.stringify(hexes[3] || "#94a3b8")},
        palette: [${hexes.map((h) => JSON.stringify(h)).join(", ")}],
      },
      fontFamily: {
        app: [${JSON.stringify((bp.design.fonts?.[0]?.family || "system-ui").split(",")[0].trim())}, "sans-serif"],
      },
    },
  },
  plugins: [],
};
`;
    files["tailwind.config.js"] = tail;
  }
  const dir = resolve(out);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  const manifest = {
    ok: true,
    scaffoldedFrom: bp.source || bp.apk || null,
    kind: type,
    out: dir,
    files: Object.keys(files),
    blueprintSha256: createHash("sha256").update(readFileSync(blueprint)).digest("hex"),
    nextSteps: type === "web"
      ? ["serve the folder (any static server)", "run preview-check on it", "implement behaviors from the blueprint's structure/forms/buttons"]
      : ["add Java sources under src/", "build with rea-lab build-apk", "install/launch/check on a device"],
    provenance: "derived artifact (generated from blueprint observations)",
  };
  writeFileSync(join(dir, "scaffold.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}
