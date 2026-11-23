#!/usr/bin/env node
/**
 * Advanced REA Lab MCP server — zero-dependency stdio MCP (JSON-RPC 2.0).
 * REA ko mcp.json ra rea-agents setup style ma compatible: agents can register
 * this alongside the main REA MCP server to get the lab tools.
 *
 * Register (agent config):
 *   "rea-lab": { "command": "node", "args": ["<repo>/extensions/rea-lab/mcp/server.mjs"] }
 */
import { buildApk, apkInfo } from "../lib/apk-build.mjs";
import { webCapture } from "../lib/web-capture.mjs";
import { apkBlueprint } from "../lib/apk-blueprint.mjs";
import { electronProbe } from "../lib/electron-probe.mjs";
import { scaffold } from "../lib/scaffold.mjs";
import { sbom } from "../lib/sbom.mjs";
import { harApi } from "../lib/har-api.mjs";
import { genTest } from "../lib/gen-test.mjs";
import { sqliteSchema } from "../lib/sqlite-schema.mjs";
import {
  installApk, launchApp, checkRunning, screenshot, uiDump, crashWatch,
  listDevices, inputAction, logcatBuffer,
} from "../lib/android-device.mjs";
import { cryptoScan } from "../lib/crypto-scan.mjs";
import { previewCheck } from "../lib/preview-check.mjs";

const PROTOCOL = "2024-11-05";

const TOOLS = [
  { name: "lab_build_apk", description: "Gradle-bina debug APK build+sign garne (aapt2→javac→d8→apksigner). src dir ma AndroidManifest.xml + src/**.java chahiyo.", inputSchema: { type: "object", properties: { src: { type: "string" }, out: { type: "string" } }, required: ["src"] } },
  { name: "lab_android_install", description: "adb device/emulator ma APK install garne", inputSchema: { type: "object", properties: { apk: { type: "string" } }, required: ["apk"] } },
  { name: "lab_android_launch", description: "Package launch garne (am start)", inputSchema: { type: "object", properties: { pkg: { type: "string" }, activity: { type: "string" } }, required: ["pkg"] } },
  { name: "lab_android_check_running", description: "App chalirakheko chha ki chhaina (pidof + proc info)", inputSchema: { type: "object", properties: { pkg: { type: "string" } }, required: ["pkg"] } },
  { name: "lab_android_screenshot", description: "Device screen ko PNG capture (agent vision le read garna sakne)", inputSchema: { type: "object", properties: { out: { type: "string" } } } },
  { name: "lab_android_ui_dump", description: "UI hierarchy XML dump — structured UI semantics", inputSchema: { type: "object", properties: { out: { type: "string" } } } },
  { name: "lab_android_crash_watch", description: "logcat error buffer bata crash/FATAL EXCEPTION detect garne", inputSchema: { type: "object", properties: { pkg: { type: "string" }, seconds: { type: "number" } }, required: ["pkg"] } },
  { name: "lab_crypto_scan", description: "File/binary/APK ma crypto constants (AES/SHA/MD5/CRC32/base64) khojne — static, local-only", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  { name: "lab_apk_info", description: "APK identity: package, versionCode/Name, min/target SDK, permissions, locales — static, no device", inputSchema: { type: "object", properties: { apk: { type: "string" } }, required: ["apk"] } },
  { name: "lab_android_devices", description: "List adb devices/emulators with state/model", inputSchema: { type: "object", properties: {} } },
  { name: "lab_android_input", description: "Operate device UI: tap/swipe/type text/keyevent (agent le app USE garna sakchha)", inputSchema: { type: "object", properties: { action: { type: "string", enum: ["tap","swipe","text","key"] }, x: { type: "number" }, y: { type: "number" }, x1: { type: "number" }, y1: { type: "number" }, x2: { type: "number" }, y2: { type: "number" }, durationMs: { type: "number" }, text: { type: "string" }, keycode: { type: "number" } }, required: ["action"] } },
  { name: "lab_android_logcat", description: "Bounded logcat snapshot with optional package filter and priority", inputSchema: { type: "object", properties: { pkg: { type: "string" }, lines: { type: "number" }, priority: { type: "string", enum: ["V","D","I","W","E","F"] } } } },
  { name: "lab_web_capture", description: "Website blueprint capture: design tokens (palette/fonts), structure (headings/nav/forms/buttons), tech signals (react/vue/next/tailwind...), screenshot — the blueprint an agent rebuilds from", inputSchema: { type: "object", properties: { url: { type: "string" }, out: { type: "string" }, screenshot: { type: "string" } }, required: ["url"] } },
  { name: "lab_apk_blueprint", description: "APK structural blueprint: components (activities/services/receivers/providers), launcher activity, permissions, SDK levels, rebuild hints — static", inputSchema: { type: "object", properties: { apk: { type: "string" } }, required: ["apk"] } },
  { name: "lab_electron_probe", description: "Electron/desktop app probe: parse app.asar (Chrome-pickle header, file inventory, package.json, entry, frameworks) or unpacked app dir", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  { name: "lab_scaffold", description: "Generate starter project (web HTML/CSS or Android manifest+plan) from a blueprint — rebuild loop step 2", inputSchema: { type: "object", properties: { blueprint: { type: "string" }, out: { type: "string" }, kind: { type: "string", enum: ["web", "android"] } }, required: ["blueprint", "out"] } },
  { name: "lab_sbom", description: "CycloneDX 1.5 SBOM generator from Electron package.json (with versions) or APK (permissions as properties)", inputSchema: { type: "object", properties: { source: { type: "string" }, kind: { type: "string", enum: ["electron", "android"] }, out: { type: "string" } }, required: ["source"] } },
  { name: "lab_har_api", description: "HAR capture → OpenAPI 3.1 skeleton (path patterns, methods, params, statuses) — API contract inference", inputSchema: { type: "object", properties: { har: { type: "string" }, out: { type: "string" }, title: { type: "string" } }, required: ["har"] } },
  { name: "lab_gen_test", description: "Generate runnable Playwright regression spec for a URL with discovered selectors (clone loop → CI)", inputSchema: { type: "object", properties: { url: { type: "string" }, out: { type: "string" }, name: { type: "string" } }, required: ["url"] } },
  { name: "lab_sqlite_schema", description: "SQLite schema extraction: tables/columns/row counts + DDL draft + ORM model skeletons (read-only)", inputSchema: { type: "object", properties: { db: { type: "string" }, out: { type: "string" }, sampleRows: { type: "boolean" } }, required: ["db"] } },
  { name: "lab_preview_check", description: "Web app preview self-check: browser le khola, screenshot+DOM state+JS errors report garne", inputSchema: { type: "object", properties: { url: { type: "string" }, script: { type: "string" } }, required: ["url"] } },
];

async function callTool(name, args) {
  switch (name) {
    case "lab_build_apk": return buildApk({ srcDir: args.src, out: args.out || "app-debug.apk" });
    case "lab_android_install": return installApk({ apk: args.apk });
    case "lab_android_launch": return launchApp({ pkg: args.pkg, activity: args.activity });
    case "lab_android_check_running": return checkRunning({ pkg: args.pkg });
    case "lab_android_screenshot": return screenshot({ out: args.out || "screen.png" });
    case "lab_android_ui_dump": return uiDump({ out: args.out || "ui.xml" });
    case "lab_android_crash_watch": return crashWatch({ pkg: args.pkg, seconds: args.seconds || 10 });
    case "lab_crypto_scan": return cryptoScan({ path: args.path });
    case "lab_apk_info": return apkInfo({ apk: args.apk });
    case "lab_android_devices": return listDevices();
    case "lab_android_input": return inputAction({ ...args });
    case "lab_android_logcat": return logcatBuffer({ pkg: args.pkg, lines: args.lines, priority: args.priority });
    case "lab_web_capture": return webCapture({ url: args.url, out: args.out, screenshot: args.screenshot });
    case "lab_apk_blueprint": return apkBlueprint({ apk: args.apk });
    case "lab_electron_probe": return electronProbe({ path: args.path });
    case "lab_scaffold": return scaffold({ blueprint: args.blueprint, out: args.out, kind: args.kind });
    case "lab_sbom": return sbom({ source: args.source, kind: args.kind, out: args.out });
    case "lab_har_api": return harApi({ har: args.har, out: args.out, title: args.title });
    case "lab_gen_test": return genTest({ url: args.url, out: args.out, name: args.name });
    case "lab_sqlite_schema": return sqliteSchema({ db: args.db, out: args.out, sampleRows: args.sampleRows });
    case "lab_preview_check": return previewCheck({ url: args.url, script: args.script });
    default: return { ok: false, error: `UNKNOWN_TOOL: ${name}` };
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let req;
    try { req = JSON.parse(line); } catch { continue; }
    handle(req);
  }
});

async function handle(req) {
  if (!req || req.jsonrpc !== "2.0") return;
  if (req.method === "initialize") {
    send({
      jsonrpc: "2.0", id: req.id, result: {
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: "advanced-rea-lab", version: "0.4.0" },
      },
    });
    return;
  }
  if (req.method === "notifications/initialized" || String(req.method).startsWith("notifications/")) return;
  if (req.method === "tools/list") {
    send({ jsonrpc: "2.0", id: req.id, result: { tools: TOOLS } });
    return;
  }
  if (req.method === "tools/call") {
    const { name, arguments: args } = req.params || {};
    try {
      const result = await callTool(name, args || {});
      send({
        jsonrpc: "2.0", id: req.id, result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: result && result.ok === false,
        },
      });
    } catch (e) {
      send({
        jsonrpc: "2.0", id: req.id, result: {
          content: [{ type: "text", text: `TOOL_ERROR: ${String(e && e.message)}` }],
          isError: true,
        },
      });
    }
    return;
  }
  if (req.id !== undefined) {
    send({ jsonrpc: "2.0", id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } });
  }
}
