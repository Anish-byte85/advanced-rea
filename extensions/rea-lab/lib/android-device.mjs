/**
 * REA Lab — adb-backed Android device lane.
 * Sabai functions evidence-first JSON firta dinchha. Device nahune bhaye
 * actionable recovery hint (emulator setup command) saath bhanchha.
 */
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import os from "node:os";

function adbPath() {
  const c = process.env.ADB_PATH || join(os.homedir(), ".cache/android-sdk/platform-tools/adb");
  return existsSync(c) ? c : "adb";
}

function runAdb(args, opts = {}) {
  return execFileSync(adbPath(), [...(opts.serial ? ["-s", opts.serial] : []), ...args], {
    encoding: "utf8", timeout: (opts.timeoutMs || 30000), stdio: ["ignore", "pipe", "pipe"],
  });
}

function deviceState(serial) {
  try {
    const out = runAdb(["get-state"], { serial });
    return out.trim() === "device" ? "connected" : out.trim();
  } catch {
    return "no-device";
  }
}

const NO_DEVICE = (what) => ({
  ok: false,
  error: "NO_DEVICE",
  detail: `${what} garne adb device/emulator connected chhaina.`,
  recovery: [
    "AVD (GUI machine): emulator -avd <name> -no-window -no-audio -gpu swiftshader_indirect",
    "Hardware: USB debugging on garera adb devices ma dekhinu hos",
    "REA ko adb guide: docs/guides/android/adb-device-analysis.md",
  ],
});

export async function installApk({ apk, serial }) {
  if (!apk || !existsSync(apk)) return { ok: false, error: "APK_NOT_FOUND", detail: String(apk) };
  if (deviceState(serial) !== "connected") return NO_DEVICE("install");
  const out = runAdb(["install", "-r", "-t", apk], { serial, timeoutMs: 120000 });
  const success = out.includes("Success");
  return { ok: success, apk, adbOutput: out.trim(), evidence: [{ step: "adb-install", status: success ? "ok" : "failed", detail: out.trim() }] };
}

export async function launchApp({ pkg, activity, serial }) {
  if (!pkg) return { ok: false, error: "PACKAGE_REQUIRED" };
  if (deviceState(serial) !== "connected") return NO_DEVICE("launch");
  const comp = activity ? `${pkg}/${activity.startsWith(".") ? pkg + activity : activity}` : pkg;
  const out = runAdb(["shell", "am", "start", ...(activity ? ["-n", comp] : ["-p", pkg, "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER"])], { serial });
  return { ok: !out.includes("Error"), component: comp, adbOutput: out.trim(), evidence: [{ step: "am-start", status: out.includes("Error") ? "failed" : "ok", detail: out.trim() }] };
}

export async function checkRunning({ pkg, serial }) {
  if (!pkg) return { ok: false, error: "PACKAGE_REQUIRED" };
  if (deviceState(serial) !== "connected") return NO_DEVICE("check-running");
  let pid = null;
  try { pid = runAdb(["shell", "pidof", pkg], { serial }).trim() || null; } catch { pid = null; }
  let meminfo = null;
  if (pid) {
    try { meminfo = runAdb(["shell", "cat", `/proc/${pid.split(/\s+/)[0]}/statm`], { serial }).trim(); } catch { }
  }
  return {
    ok: true,
    package: pkg,
    running: !!pid,
    pid,
    procStatm: meminfo,
    interpretation: pid ? "app chalirakheko chha (observation)" : "app chalirakheko chhaina (observation)",
    evidence: [{ step: "pidof", status: "ok", detail: pid || "(empty)" }],
  };
}

export async function screenshot({ out, serial }) {
  if (deviceState(serial) !== "connected") return NO_DEVICE("screenshot");
  try {
    const png = execFileSync(adbPath(), [...(serial ? ["-s", serial] : []), "exec-out", "screencap", "-p"], {
      timeout: 30000, maxBuffer: 30 * 1024 * 1024,
    });
    writeFileSync(out, png);
    return { ok: true, out, bytes: png.length, format: "png", note: "Agent le yo PNG read garera screen dekhna sakchha (vision)." };
  } catch (e) {
    return { ok: false, error: "SCREENCAP_FAILED", detail: String(e.message).slice(0, 300) };
  }
}

export async function uiDump({ out, serial }) {
  if (deviceState(serial) !== "connected") return NO_DEVICE("ui-dump");
  try {
    runAdb(["shell", "uiautomator", "dump", "/sdcard/rea-lab-ui.xml"], { serial, timeoutMs: 30000 });
    const xml = runAdb(["shell", "cat", "/sdcard/rea-lab-ui.xml"], { serial });
    writeFileSync(out, xml);
    const nodes = (xml.match(/<node/g) || []).length;
    const texts = [...xml.matchAll(/text="([^"]{1,80})"/g)].map((m) => m[1]).filter((t) => t.trim()).slice(0, 40);
    return { ok: true, out, nodeCount: nodes, visibleTexts: texts, note: "Structured UI semantics — agent le pixel bina nai UI bujhchha." };
  } catch (e) {
    return { ok: false, error: "UI_DUMP_FAILED", detail: String(e.message).slice(0, 300), recovery: ["Focusable activity khuleko hunu parchha; uiautomator khaile khaile fail hunchha — retry garnu hos."] };
  }
}

export async function crashWatch({ pkg, seconds, serial }) {
  if (!pkg) return { ok: false, error: "PACKAGE_REQUIRED" };
  if (deviceState(serial) !== "connected") return NO_DEVICE("crash-watch");
  let buffer = "";
  try {
    buffer = runAdb(["shell", "logcat", "-d", "-t", String(Math.max(200, (seconds || 10) * 100)), "*:E"], { serial, timeoutMs: 30000 });
  } catch (e) {
    return { ok: false, error: "LOGCAT_FAILED", detail: String(e.message).slice(0, 300) };
  }
  const crashIdx = buffer.indexOf("FATAL EXCEPTION");
  const lines = buffer.split("\n");
  const crashBlock = crashIdx >= 0 ? lines.slice(
    Math.max(0, lines.findIndex((l) => l.includes("FATAL EXCEPTION"))),
    lines.findIndex((l) => l.includes("FATAL EXCEPTION")) + 22,
  ).join("\n") : null;
  const ourPkgLines = lines.filter((l) => l.includes(pkg));
  const reaCrash = (crashBlock || "").includes("REA_LAB_TEST_CRASH");
  return {
    ok: true,
    package: pkg,
    crashed: crashIdx >= 0,
    crashReason: crashIdx >= 0 ? ((crashBlock.match(/(Exception|Error)[:\s][^\n]*/) || ["unknown"])[0]) : null,
    isLabTestCrash: reaCrash,
    crashStack: crashBlock,
    appErrorLines: ourPkgLines.slice(0, 20),
    interpretation: crashIdx >= 0 ? "FATAL EXCEPTION bhetiyo — app crash bhayeko cha (observation)" : "FATAL EXCEPTION chaina (observation, bounded buffer)",
    evidence: [{ step: "logcat-error-buffer", status: "ok", detail: `${lines.length} lines scanned` }],
  };
}

// ---- v0.2 additions: device enumeration + UI operation + bounded logcat ----

export async function listDevices() {
  let out;
  try {
    out = runAdb(["devices", "-l"], { timeoutMs: 15000 });
  } catch (e) {
    return { ok: false, error: "ADB_FAILED", detail: String(e.message).slice(0, 300), recovery: ["Install platform-tools (adb) or set ADB_PATH."] };
  }
  const lines = out.split("\n").slice(1).filter((l) => l.trim());
  const devices = lines.map((l) => {
    const [serial, state, ...props] = l.split(/\s+/);
    const get = (k) => (props.find((p) => p.startsWith(k + ":")) || "").split(":")[1] || null;
    return { serial, state, model: get("model"), device: get("device"), transport: get("transport_id") };
  });
  return {
    ok: true,
    count: devices.length,
    devices,
    interpretation: devices.length ? "adb device/emulator available — device lane usable (observation)" : "kunai device connected chhaina (observation)",
    evidence: [{ step: "adb-devices", status: "ok", detail: `${devices.length} entries` }],
  };
}

const INPUT_ACTIONS = {
  tap: (a) => ["input", "tap", String(a.x), String(a.y)],
  swipe: (a) => ["input", "swipe", String(a.x1), String(a.y1), String(a.x2), String(a.y2), String(a.durationMs || 300)],
  text: (a) => ["input", "text", String(a.text).replace(/ /g, "%s")],
  key: (a) => ["input", "keyevent", String(a.keycode)],
};

export async function inputAction({ action, serial, ...params }) {
  const fn = INPUT_ACTIONS[action];
  if (!fn) return { ok: false, error: "INVALID_ACTION", detail: `action must be one of ${Object.keys(INPUT_ACTIONS).join("|")}`, recovery: ["Examples: {action:'tap',x:540,y:960} · {action:'text',text:'hello'} · {action:'key',keycode:4} (BACK)"] };
  if (deviceState(serial) !== "connected") return NO_DEVICE(`input ${action}`);
  try {
    runAdb(["shell", ...fn(params)], { serial, timeoutMs: 15000 });
    return { ok: true, action, params, note: "input delivered (observation); verify effect via ui-dump/screenshot", evidence: [{ step: `input-${action}`, status: "ok", detail: JSON.stringify(params) }] };
  } catch (e) {
    return { ok: false, error: "INPUT_FAILED", detail: String(e.message).slice(0, 300) };
  }
}

export async function logcatBuffer({ pkg, lines, priority, serial }) {
  if (deviceState(serial) !== "connected") return NO_DEVICE("logcat");
  const n = Math.min(Math.max(lines || 300, 50), 2000);
  const prio = ["V", "D", "I", "W", "E", "F"].includes(priority) ? `*:${priority}` : "*:I";
  try {
    const out = runAdb(["shell", "logcat", "-d", "-t", String(n), prio], { serial, timeoutMs: 30000 });
    const rows = out.split("\n").filter((l) => l.trim());
    const matched = pkg ? rows.filter((l) => l.includes(pkg)) : rows;
    return {
      ok: true,
      package: pkg || null,
      requestedLines: n,
      returnedLines: rows.length,
      matchedLines: pkg ? matched.length : null,
      tail: (pkg ? matched : rows).slice(-60),
      interpretation: "bounded logcat snapshot (observation) — stream garna ho bhane 'adb logcat' direct use garnu hos",
      evidence: [{ step: "logcat-dump", status: "ok", detail: `${rows.length} lines, priority>=${prio.slice(2)}` }],
    };
  } catch (e) {
    return { ok: false, error: "LOGCAT_FAILED", detail: String(e.message).slice(0, 300) };
  }
}
