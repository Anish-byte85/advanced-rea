/**
 * REA Lab — Gradle-free debug APK build pipeline (evidence-first).
 *
 * Proven pipeline (sandbox-verified 2026-11-22, JDK 21 + build-tools 34.0.0):
 *   aapt2 link (manifest+resources) -> javac (-parameters -g -source 11 -target 11)
 *   -> jar -> d8 --release -> zip classes.dex into APK -> zipalign 4 -> apksigner sign
 *
 * Known pitfalls encoded here so agents never rediscover them:
 *  - JDK 21: -bootclasspath with target 11 is ILLEGAL -> use -classpath android.jar
 *  - d8 8.2.2 NPEs on anonymous/lambda inner classes compiled without -parameters
 *    -> build templates must avoid anonymous classes; javac runs with -parameters -g
 *  - aapt2 output dir must exist before --java/-o are given
 */
import { execFileSync } from "node:child_process";
import {
  mkdirSync, existsSync, readFileSync, rmSync, writeFileSync, statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import os from "node:os";

function findSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    join(os.homedir(), ".cache/android-sdk"),
    join(os.homedir(), "Library/Android/sdk"),
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(join(c, "build-tools"))) return c;
  return null;
}

function findJava() {
  if (process.env.JAVA_HOME && existsSync(join(process.env.JAVA_HOME, "bin/java"))) {
    return join(process.env.JAVA_HOME, "bin");
  }
  return "/usr/bin"; // distro java on PATH
}

function run(cmd, args, label, evidence) {
  try {
    const out = execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    evidence.push({ step: label, status: "ok", detail: out.slice(0, 400) });
    return out;
  } catch (e) {
    evidence.push({ step: label, status: "failed", detail: (e.stderr || e.message || "").slice(0, 1200) });
    throw new Error(`BUILD_STEP_FAILED: ${label} — ${String(e.stderr || e.message).slice(0, 600)}`);
  }
}

export async function buildApk({ srcDir, out, keystore }) {
  const evidence = [];
  try {
    if (!srcDir || !existsSync(join(srcDir, "AndroidManifest.xml"))) {
      return {
        ok: false,
        error: "INVALID_SOURCE_DIR",
        detail: "src dir must contain AndroidManifest.xml (and src/**/*.java)",
        evidence,
        recovery: ["Use extensions/rea-lab/templates/android-demo-app as a starter layout."],
      };
    }
    const sdk = findSdk();
    if (!sdk) {
      return { ok: false, error: "SDK_NOT_FOUND", evidence,
        recovery: ["Set ANDROID_HOME, or install cmdline-tools/platform-tools/build-tools under ~/.cache/android-sdk"] };
    }
    const javaBin = findJava();
    const bt = existsSync(join(sdk, "build-tools/34.0.0"))
      ? join(sdk, "build-tools/34.0.0") : null;
    if (!bt) return { ok: false, error: "BUILD_TOOLS_MISSING", evidence,
      recovery: ["sdkmanager 'build-tools;34.0.0' 'platforms;android-34'"] };
    const platformJar = join(sdk, "platforms/android-34/android.jar");
    const buildDir = resolve(srcDir, "rea-lab-build");
    rmSync(buildDir, { recursive: true, force: true });
    for (const d of ["gen", "classes", "dex"]) mkdirSync(join(buildDir, d), { recursive: true });

    // 1. aapt2 link: manifest (+ any res) -> base apk + R.java
    run(join(bt, "aapt2"), ["link", "-I", platformJar,
      "--manifest", join(srcDir, "AndroidManifest.xml"),
      "--java", join(buildDir, "gen"), "-o", join(buildDir, "app-base.apk")], "aapt2-link", evidence);

    // 2. javac (avoid -bootclasspath on JDK>=17; use -classpath)
    const javaSources = [];
    const walk = (dir) => {
      for (const f of existsSync(dir) ? execFileSync("find", [dir, "-name", "*.java"], { encoding: "utf8" }).split("\n").filter(Boolean) : []) javaSources.push(f);
    };
    walk(join(buildDir, "gen"));
    walk(join(srcDir, "src"));
    run(join(javaBin, "javac"), ["-parameters", "-g", "-source", "11", "-target", "11",
      "-classpath", platformJar, "-d", join(buildDir, "classes"), ...javaSources], "javac", evidence);

    // 3. jar -> d8 (jar input avoids d8 NPE on loose anonymous class files)
    run(join(javaBin, "jar"), ["cf", join(buildDir, "classes.jar"), "-C", join(buildDir, "classes"), "."], "jar", evidence);
    run(join(bt, "d8"), ["--release", "--lib", platformJar, "--output", join(buildDir, "dex"), join(buildDir, "classes.jar")], "d8", evidence);

    // 4. pack dex, zipalign
    run("zip", ["-qj", join(buildDir, "app-base.apk"), join(buildDir, "dex/classes.dex")], "pack-dex", evidence);
    run(join(bt, "zipalign"), ["-f", "4", join(buildDir, "app-base.apk"), join(buildDir, "app-aligned.apk")], "zipalign", evidence);

    // 5. debug keystore (create if missing) + apksigner
    const ks = keystore || join(buildDir, "debug.keystore");
    if (!existsSync(ks)) {
      run(join(javaBin, "keytool"), ["-genkeypair", "-keystore", ks,
        "-alias", "androiddebugkey", "-storepass", "android", "-keypass", "android",
        "-dname", "CN=Android Debug,O=REA Lab,C=US", "-keyalg", "RSA", "-keysize", "2048",
        "-validity", "10000"], "keytool", evidence);
    }
    const outPath = resolve(out);
    run(join(bt, "apksigner"), ["sign", "--ks", ks, "--ks-pass", "pass:android", "--out", outPath, join(buildDir, "app-aligned.apk")], "apksigner", evidence);

    // 6. verify + evidence (size, sha256, cert)
    const verifyOut = run(join(bt, "apksigner"), ["verify", "--print-certs", outPath], "apksigner-verify", evidence);
    const bytes = readFileSync(outPath);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    let pkg = null;
    try {
      const badging = run(join(bt, "aapt2"), ["dump", "badging", outPath], "aapt2-badging", evidence);
      pkg = (badging.match(/package: name='([^']+)'/) || [])[1] || null;
    } catch { /* badging optional */ }

    return {
      ok: true,
      apk: outPath,
      package: pkg,
      bytes: bytes.length,
      sha256,
      signed: true,
      certificate: verifyOut.split("\n").filter((l) => l.includes("digest") || l.includes("DN")).slice(0, 3),
      evidence,
    };
  } catch (e) {
    return { ok: false, error: e.message || String(e), evidence, recovery: ["Check the last evidence step with status=failed."] };
  }
}

// ---- v0.2 addition: APK identity/permissions inspection (no device needed) ----

export async function apkInfo({ apk }) {
  const evidence = [];
  if (!apk || !existsSync(apk)) return { ok: false, error: "APK_NOT_FOUND", detail: String(apk), evidence };
  const sdk = findSdk();
  if (!sdk) return { ok: false, error: "SDK_NOT_FOUND", evidence, recovery: ["Set ANDROID_HOME or install build-tools under ~/.cache/android-sdk"] };
  const bt = existsSync(join(sdk, "build-tools/34.0.0")) ? join(sdk, "build-tools/34.0.0") : null;
  if (!bt) return { ok: false, error: "BUILD_TOOLS_MISSING", evidence };
  let badging;
  try {
    badging = execFileSync(join(bt, "aapt2"), ["dump", "badging", resolve(apk)], { encoding: "utf8", timeout: 60000 });
    evidence.push({ step: "aapt2-badging", status: "ok", detail: `${badging.length} chars` });
  } catch (e) {
    return { ok: false, error: "BADGING_FAILED", detail: String(e.message).slice(0, 400), evidence };
  }
  const pick = (re) => (badging.match(re) || [])[1] || null;
  const perms = [...badging.matchAll(/uses-permission: name='([^']+)'/g)].map((m) => m[1]);
  const langs = (pick(/locales: '([^']*)'/) || "").split(" ").filter(Boolean).slice(0, 20);
  const bytes = statSync(apk).size;
  return {
    ok: true,
    apk,
    bytes,
    sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"),
    package: pick(/package: name='([^']+)'/),
    versionName: pick(/versionName='([^']+)'/),
    versionCode: pick(/versionCode='([^']+)'/),
    minSdk: pick(/sdkVersion:'([^']+)'/),
    targetSdk: pick(/targetSdkVersion:'([^']+)'/),
    label: pick(/application-label:'([^']+)'/),
    permissions: perms,
    locales: langs,
    provenance: "observation (aapt2 badging, static)",
    evidence,
  };
}
