/**
 * Advanced REA Lab v0.4 — SBOM generator (CycloneDX 1.5).
 * Sources supported:
 *   - Electron/Node project or app.asar (package.json dependencies with versions)
 *   - Android APK (via apk-blueprint: application package as a single component;
 *     permissions mapped to properties — honest: no transitive dep data in APKs)
 * Output: CycloneDX 1.5 JSON (standard tooling can consume it).
 * Provenance: components derived from package metadata (observation).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

function bomRef(s) { return "urn:cdx:advanced-rea:" + createHash("sha256").update(String(s)).digest("hex").slice(0, 16); }

function electronComponents(pkg) {
  const comps = [];
  const add = (name, version, scope) => {
    if (!name) return;
    comps.push({
      type: "library", name, version: version || "unknown", scope,
      "bom-ref": bomRef(name + "@" + version),
      properties: [{ name: "advanced-rea:source", value: "package.json" }],
    });
  };
  for (const [n, v] of Object.entries(pkg.dependencies || {})) add(n, v, "required");
  for (const [n, v] of Object.entries(pkg.devDependencies || {})) add(n, v, "optional");
  return comps;
}

export async function sbom({ source, kind, out }) {
  if (!source || !existsSync(source)) return { ok: false, error: "SOURCE_NOT_FOUND", detail: String(source) };
  let app, components = [], metadataNote;
  if (kind === "electron" || (!kind && (String(source).endsWith(".asar") || existsSync(resolve(source, "package.json")) || existsSync(resolve(source, "resources/app.asar"))))) {
    const { electronProbe } = await import("./electron-probe.mjs");
    const probe = await electronProbe({ path: source });
    if (!probe.ok) return { ok: false, error: "PROBE_FAILED", detail: probe.error || probe.detail };
    app = probe.packageJson?.name || "electron-app";
    components = electronComponents(probe.packageJsonFull || (probe.packageJson ? { dependencies: Object.fromEntries((probe.packageJson.dependencies || []).map((n) => [n, "unknown"])) } : null));
    metadataNote = "components from Electron package.json (" + probe.mode + " mode)";
    if (!components.length && probe.packageJson?.dependencies) {
      components = probe.packageJson.dependencies.map((n) => ({ type: "library", name: n, version: "unknown", scope: "required" }));
    }
  } else if (kind === "android" || (!kind && String(source).endsWith(".apk"))) {
    const { apkBlueprint } = await import("./apk-blueprint.mjs");
    const bp = await apkBlueprint({ apk: source });
    if (!bp.ok) return { ok: false, error: "BLUEPRINT_FAILED", detail: bp.error || bp.detail };
    app = bp.package;
    components = [{
      type: "application", name: bp.package, version: bp.versionName || "unknown",
      "bom-ref": bomRef(bp.package),
      properties: [
        { name: "advanced-rea:minSdk", value: String(bp.minSdk ?? "unknown") },
        { name: "advanced-rea:targetSdk", value: String(bp.targetSdk ?? "unknown") },
        ...bp.permissions.map((p) => ({ name: "advanced-rea:permission", value: p })),
      ],
    }];
    metadataNote = "APK-level component only — Android dependency trees require Gradle lockfiles (not present in a built APK)";
  } else {
    return { ok: false, error: "UNKNOWN_SOURCE_KIND", recovery: ["use --kind electron (project/asar) or --kind android (.apk)"] };
  }

  const bom = {
    bomFormat: "CycloneDX", specVersion: "1.5", version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: [{ vendor: "Advanced REA", name: "rea-lab", version: "0.4.0" }],
      note: metadataNote,
    },
    components,
  };
  if (out) {
    writeFileSync(resolve(out), JSON.stringify(bom, null, 2));
    bom.outputFile = resolve(out);
  }
  return {
    ok: true, source, format: "CycloneDX 1.5", application: app,
    componentCount: components.length,
    components: components.map((c) => `${c.name}@${c.version}`),
    limitations: kind === "android" || String(source).endsWith(".apk")
      ? ["built APKs do not embed transitive dependency metadata", "permissions recorded as properties"]
      : ["devDependencies marked scope=optional"],
    provenance: "derived artifact (from package metadata observations)",
    ...(out ? { outputFile: resolve(out) } : {}),
  };
}
