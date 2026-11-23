/**
 * REA Lab v0.3 — Electron / desktop-app probe.
 * Understands the two standard Electron layouts:
 *   1. <app>/resources/app.asar  (packed Chrome-pickle header + blob store)
 *   2. <app>/resources/app/      (unpacked directory)
 * and Electron project roots (package.json with electron dep).
 * Reads package.json (name/main/deps) + file inventory — observation only.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

function parseAsarHeader(buf) {
  if (buf.length < 16) throw new Error("ASAR_TOO_SMALL");
  const headerSize = buf.readUInt32LE(4);
  const strLen = buf.readUInt32LE(12);
  const json = buf.slice(16, 16 + strLen).toString("utf8");
  return { header: JSON.parse(json), dataStart: 8 + headerSize, headerSize };
}

function listFiles(node, prefix = "", out = [], depth = 0, maxDepth = 4, max = 500) {
  if (!node || !node.files || depth > maxDepth || out.length >= max) return out;
  for (const [name, entry] of Object.entries(node.files)) {
    const p = prefix ? `${prefix}/${name}` : name;
    if (entry.files) listFiles(entry, p, out, depth + 1, maxDepth, max);
    else out.push({ path: p, size: entry.size ?? null, offset: entry.offset ?? null });
    if (out.length >= max) break;
  }
  return out;
}

function readAsarFile(buf, header, dataStart, path) {
  const parts = path.split("/");
  let node = header;
  for (const p of parts) { if (!node.files?.[p]) return null; node = node.files[p]; }
  if (node.files) return null;
  return buf.slice(dataStart + Number(node.offset), dataStart + Number(node.offset) + node.size);
}

export async function electronProbe({ path }) {
  if (!path || !existsSync(path)) return { ok: false, error: "PATH_NOT_FOUND", detail: String(path) };
  const p = resolve(path);
  const evidence = [];
  let asarPath = null, rootDir = null;

  if (statSync(p).isFile() && p.endsWith(".asar")) { asarPath = p; rootDir = p; }
  else {
    const cands = [join(p, "resources/app.asar"), join(p, "resources/app.pak"), join(p, "package.json"), join(p, "resources/app/package.json")];
    const found = cands.find((c) => existsSync(c));
    if (!found) {
      return {
        ok: false, error: "NOT_ELECTRON_LAYOUT", detail: p, evidence,
        recovery: ["point at an Electron app dir containing resources/app.asar, or a project dir with package.json (electron dependency)", "macOS: <App>.app/Contents/ · Windows/Linux: app install dir"],
      };
    }
    if (found.endsWith(".asar")) { asarPath = found; rootDir = p; }
    else { rootDir = existsSync(join(p, "resources/app")) ? join(p, "resources/app") : p; }
  }

  if (asarPath) {
    const buf = readFileSync(asarPath);
    let header, dataStart;
    try { ({ header, dataStart } = parseAsarHeader(buf)); }
    catch (e) { return { ok: false, error: "ASAR_PARSE_FAILED", detail: e.message, evidence }; }
    const files = listFiles(header);
    const pkgBuf = readAsarFile(buf, header, dataStart, "package.json");
    let pkg = null;
    if (pkgBuf) { try { pkg = JSON.parse(pkgBuf.toString("utf8")); evidence.push({ step: "read package.json from asar", status: "ok", detail: `${pkgBuf.length} bytes` }); } catch { } }
    const frameworks = [];
    if (pkg?.dependencies) {
      for (const d of ["react", "vue", "svelte", "express", "electron-builder", "typescript", "electron-store"]) if (pkg.dependencies[d]) frameworks.push(d);
    }
    return {
      ok: true,
      mode: "asar",
      asar: asarPath,
      asarBytes: buf.length,
      headerBytes: 8 + (header?.files ? 0 : 0) + (buf.readUInt32LE(4)),
      fileCount: files.length,
      files: files.slice(0, 60),
      packageJson: pkg ? { name: pkg.name, version: pkg.version, main: pkg.main, productName: pkg.productName, dependencies: Object.keys(pkg.dependencies || {}).slice(0, 25) } : null,
      packageJsonFull: pkg || null,
      entry: pkg?.main || null,
      frameworks,
      rebuildHints: pkg ? [`entry point is ${pkg.main} — scaffold an Electron project with same main`, `dependencies to reinstall: ${Object.keys(pkg.dependencies || {}).slice(0, 10).join(", ")}`] : ["no package.json inside asar header"],
      provenance: "observation (asar header parse + blob read, static)",
      evidence,
    };
  }

  // unpacked / project-root mode
  const pkgPath = join(rootDir, "package.json");
  if (!existsSync(pkgPath)) return { ok: false, error: "NO_PACKAGE_JSON", detail: rootDir, evidence };
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const isElectron = !!(pkg.dependencies?.electron || pkg.devDependencies?.electron);
  const mainFile = join(rootDir, pkg.main || "index.js");
  return {
    ok: true,
    mode: "directory",
    root: rootDir,
    isElectronProject: isElectron,
    packageJson: { name: pkg.name, version: pkg.version, main: pkg.main, productName: pkg.productName, dependencies: Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }).slice(0, 30) },
    entryExists: existsSync(mainFile),
    entryBytes: existsSync(mainFile) ? statSync(mainFile).size : null,
    rebuildHints: isElectron ? ["electron in deps — scaffold electron main+renderer with same entry"] : ["not an electron project — inspect as plain node/web project"],
    provenance: "observation (filesystem + package.json, static)",
    evidence,
  };
}
