#!/usr/bin/env node
/**
 * Advanced REA Lab — additive extension CLI (upstream: morluto/rea)
 * =================================================
 * Yo module REA ko core codebase lai touch nagari, agent-driven
 * Android/web build-verify loop ko capabilities thapchha:
 *
 *   build-apk        Gradle-bina debug APK banaune (aapt2→javac→d8→apksigner)
 *   install          adb device ma APK install garne
 *   launch           app launch garne (am start)
 *   check-running    app chalirakheko chha ki chhaina (pidof)
 *   screenshot       device screen ko PNG capture
 *   ui-dump          UI hierarchy XML (uiautomator dump)
 *   crash-watch      logcat bata FATAL EXCEPTION/crash detect garne
 *   crypto-scan      binary/APK ma crypto constants khojne (FindCrypt-style)
 *
 * Design rules (REA ko philosophy bata):
 *  - Every result is evidence-first JSON: { ok, command, evidence[], recovery? }
 *  - Analysis local-only; kunai network upload chhaina
 *  - Errors are actionable (k garne bhanera recovery hint saath)
 *
 * Usage: node bin/rea-lab.mjs <command> [args] [--json]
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
import { readFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const command = args[0];
const rest = args.slice(1).filter((a) => a !== "--json");
const wantsJson = args.includes("--json");

function argValue(flag) {
  const i = rest.indexOf(flag);
  return i >= 0 ? rest[i + 1] : undefined;
}

function emit(result) {
  if (wantsJson) console.log(JSON.stringify(result, null, 2));
  else console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok ? 0 : 1;
}

const HELP = `advanced-rea-lab — agent build-verify-clone lab for Advanced REA
Commands:
  build-apk      --src <dir with AndroidManifest.xml + src/> [--out <apk>] [--keystore <ks>]
  install        --apk <path> [--serial <serial>]
  launch         --package <pkg> [--activity <name>]
  check-running  --package <pkg>
  screenshot     --out <png>
  ui-dump        --out <xml>
  crash-watch    --package <pkg> [--seconds 10]
  apk-info       --apk <path>   (package/version/permissions, no device needed)
  devices        list adb devices/emulators
  input          --action tap|swipe|text|key --x 540 --y 960 | --text hi | --keycode 4
  logcat         --package <pkg> [--lines 300] [--priority E]
  crypto-scan    --path <file>
  web-capture    --url <http-url> [--out blueprint.json] [--screenshot shot.png]
  apk-blueprint  --apk <path>   (components/launcher/permissions skeleton)
  electron-probe --path <appdir-or-asar>
  scaffold       --blueprint <json> --out <dir> [--kind web|android]
  sbom           --source <asar|appdir|apk> [--kind electron|android] [--out bom.json]
  har-api        --har <capture.har> [--out openapi.json]
  gen-test       --url <http-url> [--out spec.spec.js]   (Playwright regression skeleton)
  sqlite-schema  --db <file.db> [--out schema.json]
  preview-check  --url <http-url>  (requires: npm i playwright-core + chromium)
  help`;

async function main() {
  switch (command) {
    case "build-apk":
      emit(await buildApk({
        srcDir: argValue("--src"),
        out: argValue("--out") || "app-debug.apk",
        keystore: argValue("--keystore"),
      }));
      break;
    case "install":
      emit(await installApk({ apk: argValue("--apk"), serial: argValue("--serial") }));
      break;
    case "launch":
      emit(await launchApp({ pkg: argValue("--package"), activity: argValue("--activity"), serial: argValue("--serial") }));
      break;
    case "check-running":
      emit(await checkRunning({ pkg: argValue("--package"), serial: argValue("--serial") }));
      break;
    case "screenshot":
      emit(await screenshot({ out: argValue("--out") || "screen.png", serial: argValue("--serial") }));
      break;
    case "ui-dump":
      emit(await uiDump({ out: argValue("--out") || "ui.xml", serial: argValue("--serial") }));
      break;
    case "crash-watch":
      emit(await crashWatch({ pkg: argValue("--package"), seconds: Number(argValue("--seconds") || 10), serial: argValue("--serial") }));
      break;
    case "crypto-scan":
      emit(await cryptoScan({ path: argValue("--path") }));
      break;
    case "apk-info":
      emit(await apkInfo({ apk: argValue("--apk") }));
      break;
    case "devices":
      emit(await listDevices());
      break;
    case "input":
      emit(await inputAction({
        action: argValue("--action"), serial: argValue("--serial"),
        x: Number(argValue("--x")), y: Number(argValue("--y")),
        x1: Number(argValue("--x1")), y1: Number(argValue("--y1")),
        x2: Number(argValue("--x2")), y2: Number(argValue("--y2")),
        durationMs: Number(argValue("--duration")), text: argValue("--text"),
        keycode: argValue("--keycode") ? Number(argValue("--keycode")) : undefined,
      }));
      break;
    case "logcat":
      emit(await logcatBuffer({ pkg: argValue("--package"), lines: Number(argValue("--lines") || 300), priority: argValue("--priority"), serial: argValue("--serial") }));
      break;
    case "web-capture":
      emit(await webCapture({ url: argValue("--url"), out: argValue("--out"), screenshot: argValue("--screenshot") }));
      break;
    case "apk-blueprint":
      emit(await apkBlueprint({ apk: argValue("--apk") }));
      break;
    case "electron-probe":
      emit(await electronProbe({ path: argValue("--path") }));
      break;
    case "scaffold":
      emit(await scaffold({ blueprint: argValue("--blueprint"), out: argValue("--out"), kind: argValue("--kind") }));
      break;
    case "sbom":
      emit(await sbom({ source: argValue("--source"), kind: argValue("--kind"), out: argValue("--out") }));
      break;
    case "har-api":
      emit(await harApi({ har: argValue("--har"), out: argValue("--out"), title: argValue("--title") }));
      break;
    case "gen-test":
      emit(await genTest({ url: argValue("--url"), out: argValue("--out"), name: argValue("--name") }));
      break;
    case "sqlite-schema":
      emit(await sqliteSchema({ db: argValue("--db"), out: argValue("--out"), sampleRows: rest.includes("--samples") }));
      break;
    case "preview-check":
      emit(await previewCheck({ url: argValue("--url"), script: argValue("--script") }));
      break;
    case "help":
    case undefined:
      console.log(HELP);
      break;
    default:
      emit({
        ok: false,
        error: `UNKNOWN_COMMAND: ${command}`,
        recovery: [`Run 'node bin/rea-lab.mjs help' for the command list.`],
      });
  }
}

main().catch((e) => {
  emit({ ok: false, error: `LAB_INTERNAL: ${e && e.message ? e.message : String(e)}` });
});
