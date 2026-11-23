/**
 * REA Lab v0.3 — APK blueprint extractor.
 * Static (aapt2 badging + manifest xmltree) → structural blueprint:
 * components (activities/services/receivers/providers), launcher, permissions,
 * SDK levels — the skeleton an agent rebuilds from. No device, no execution.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";

function btPath() {
  const sdk = process.env.ANDROID_HOME || join(os.homedir(), ".cache/android-sdk");
  if (existsSync(join(sdk, "build-tools/34.0.0"))) return join(sdk, "build-tools/34.0.0");
  return null;
}

export async function apkBlueprint({ apk }) {
  if (!apk || !existsSync(apk)) return { ok: false, error: "APK_NOT_FOUND", detail: String(apk) };
  const bt = btPath();
  if (!bt) return { ok: false, error: "BUILD_TOOLS_MISSING", recovery: ["sdkmanager 'build-tools;34.0.0'"] };

  let badging, tree;
  try {
    badging = execFileSync(join(bt, "aapt2"), ["dump", "badging", resolve(apk)], { encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  } catch (e) { return { ok: false, error: "BADGING_FAILED", detail: String(e.message).slice(0, 300) }; }
  try {
    tree = execFileSync(join(bt, "aapt2"), ["dump", "xmltree", "--file", "AndroidManifest.xml", resolve(apk)], { encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  } catch (e) { return { ok: false, error: "XMLTREE_FAILED", detail: String(e.message).slice(0, 300) }; }

  const pick = (re) => (badging.match(re) || [])[1] || null;
  const permissions = [...badging.matchAll(/uses-permission: name='([^']+)'/g)].map((m) => m[1]);
  const components = { activities: [], services: [], receivers: [], providers: [] };
  const kindMap = { activity: "activities", "activity-alias": "activities", service: "services", receiver: "receivers", provider: "providers" };
  let current = null, currentDepth = -1, inFilter = false, launcher = null;

  for (const line of tree.split("\n")) {
    const mE = line.match(/^\s*E: (\S+)/);
    const depth = (line.match(/^\s*/))[0].length;
    if (mE) {
      const el = mE[1];
      if (current && depth <= currentDepth) { inFilter = false; }
      if (el === "intent-filter" && current) { inFilter = true; continue; }
      const kind = kindMap[el];
      if (kind) {
        current = { type: el, name: null, exported: null, intentFilters: [] };
        currentDepth = depth;
        components[kind].push(current);
        inFilter = false;
      }
      continue;
    }
    if (current) {
      const mName = line.match(/A: [^\s]*:name\(0x[0-9a-f]+\)\s*=\s*"([^"]*)"/);
      const mExp = line.match(/A: [^\s]*:exported\(0x[0-9a-f]+\)\s*=\s*(\w+)/);
      if (mName && !current.name) { current.name = mName[1]; continue; }
      if (mExp) { current.exported = mExp[1] === "true"; continue; }
      if (inFilter && line.includes("android.intent.action.MAIN") && !current.launcher) {
        current.intentFilters.push("android.intent.action.MAIN");
        current.launcher = true;
      }
    }
  }
  launcher = components.activities.find((a) => a.launcher)?.name || null;

  const bytes = statSync(apk).size;
  return {
    ok: true,
    apk,
    bytes,
    sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"),
    package: pick(/package: name='([^']+)'/),
    versionName: pick(/versionName='([^']+)'/),
    minSdk: pick(/sdkVersion:'([^']+)'/),
    targetSdk: pick(/targetSdkVersion:'([^']+)'/),
    label: pick(/application-label:'([^']+)'/),
    permissions,
    components,
    launcherActivity: launcher,
    rebuildHints: [
      launcher ? `scaffold an app with launcher activity ${launcher}` : "no explicit MAIN/launcher action found — check activity-alias",
      `declare ${permissions.length} uses-permission entries in the rebuilt manifest`,
      "use interface-implementation pattern (no anonymous classes) if rebuilding with d8 8.2",
    ],
    provenance: "observation (aapt2 badging + manifest xmltree, static)",
  };
}
