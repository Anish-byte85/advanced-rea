# Advanced REA — How to Use 🚀

**Advanced REA** is an enhanced distribution of [morluto/rea](https://github.com/morluto/rea)
("REA: Reverse Engineer Anything", MIT) plus a fully-tested extension layer — **`extensions/rea-lab/`** — that
closes the last gaps: agents can now **build, deploy, operate, verify, and even clone** the software they analyze.

> Every tool returns **evidence-first JSON** (`{ ok, evidence[], recovery? }`), runs **locally**,
> and never silently guesses. Failures come with actionable recovery steps.

**Companion doc:** [`FEATURES.md`](FEATURES.md) — the complete catalog of every feature and what it does.

---

## 1. What's in the box

| Layer | Origin | Purpose |
|---|---|---|
| `src/`, `bridge/`, `docs/` | upstream REA (v6.10.1) | Reverse engineering: binaries, Android, .NET, Electron, web, firmware, EVM, GPU, … |
| `extensions/rea-lab/` | **Advanced REA** (v0.4.0) | 21 new agent tools: APK build, device loop, clone pipeline, crypto scan, SBOM, API inference, test generation, SQLite schemas |

The upstream core is **untouched** — everything Advanced REA adds is isolated in `extensions/rea-lab/` (zero breakage risk).

## 2. Prerequisites

| Requirement | Needed for | Install |
|---|---|---|
| Node.js 20+ | everything | https://nodejs.org |
| JDK 17/21 (`JAVA_HOME`) | APK builds, upstream Android lane | `sudo apt install openjdk-21-jdk-headless` |
| Android SDK (`ANDROID_HOME`) | APK builds + device lane | see §3.1 |
| adb device/emulator | `install/launch/input/screenshot/…` | AVD, or USB device with debugging |
| headless Chromium | `preview-check / web-capture / gen-test` | `npm i playwright-core && npx playwright-core install chromium --no-shell` |
| python3 (stdlib only) | `sqlite-schema` | preinstalled on macOS/Linux |

## 3. Setup

### 3.1 Android SDK (one-time)

```bash
export SDK=~/.cache/android-sdk
mkdir -p $SDK/cmdline-tools && cd $SDK
curl -sSL -O https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q commandlinetools-linux-11076708_latest.zip && mv cmdline-tools latest && mkdir -p cmdline-tools && mv latest cmdline-tools/latest
curl -sSL -O https://dl.google.com/android/repository/platform-tools-latest-linux.zip && unzip -q platform-tools-latest-linux.zip
export ANDROID_HOME=$SDK JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
yes | $SDK/cmdline-tools/latest/bin/sdkmanager --licenses
$SDK/cmdline-tools/latest/bin/sdkmanager "platforms;android-34" "build-tools;34.0.0"
```

Environment variables honored: `ANDROID_HOME` · `JAVA_HOME` · `ADB_PATH` · `CHROME_PATH` · `PLAYWRIGHT_CORE_PATH`.

### 3.2 Register with your agent (MCP)

Add alongside (or instead of) the upstream REA server in your agent's MCP config:

```json
{
  "mcpServers": {
    "rea":     { "command": "npx", "args": ["-y", "rea-agents@6.10.1", "mcp"] },
    "rea-lab": { "command": "node", "args": ["<repo>/extensions/rea-lab/mcp/server.mjs"] }
  }
}
```

The lab server speaks standard stdio JSON-RPC 2.0 (protocol `2024-11-05`) and advertises **21 tools** (`lab_*`).

### 3.3 Or use the CLI directly

```bash
node extensions/rea-lab/bin/rea-lab.mjs help     # all 21 commands
node extensions/rea-lab/bin/rea-lab.mjs <cmd> --json   # machine-readable evidence output
```

## 4. The workflows (copy-paste ready)

### 4.1 Build an APK — no Gradle, no Android Studio

```bash
node extensions/rea-lab/bin/rea-lab.mjs build-apk --src templates/android-demo-app --out app-debug.apk
node extensions/rea-lab/bin/rea-lab.mjs apk-info  --apk app-debug.apk        # package, SDK levels, permissions
```
Pipeline: `aapt2 → javac (-parameters -g) → jar → d8 → zipalign → apksigner` — every step recorded in `evidence[]`.

### 4.2 Deploy → operate → verify on a device/emulator

```bash
node extensions/rea-lab/bin/rea-lab.mjs devices                                 # find emulator serial
node extensions/rea-lab/bin/rea-lab.mjs install  --apk app-debug.apk
node extensions/rea-lab/bin/rea-lab.mjs launch   --package com.realab.mininote
node extensions/rea-lab/bin/rea-lab.mjs check-running --package com.realab.mininote   # is it alive?
node extensions/rea-lab/bin/rea-lab.mjs screenshot --out screen.png             # agent reads it (vision)
node extensions/rea-lab/bin/rea-lab.mjs ui-dump    --out ui.xml                 # structured UI semantics
node extensions/rea-lab/bin/rea-lab.mjs input     --action tap --x 540 --y 960  # operate the UI
node extensions/rea-lab/bin/rea-lab.mjs input     --action text --text "hello"
node extensions/rea-lab/bin/rea-lab.mjs crash-watch --package com.realab.mininote     # FATAL EXCEPTION?
node extensions/rea-lab/bin/rea-lab.mjs logcat     --package com.realab.mininote --priority E
```
**Agent loop:** build → install → launch → check → screenshot/ui-dump → crash-watch → fix → repeat.

### 4.3 Clone a website (capture → scaffold → verify)

```bash
node extensions/rea-lab/bin/rea-lab.mjs web-capture --url https://target.site --out blueprint.json --screenshot shot.png
node extensions/rea-lab/bin/rea-lab.mjs scaffold    --blueprint blueprint.json --out clone/    # + tailwind.config.js
# serve clone/ with any static server, then verify:
node extensions/rea-lab/bin/rea-lab.mjs preview-check --url http://localhost:8902
```
Blueprint = palette, fonts, headings, nav, forms+fields, buttons, tech signals (react/next/vue/tailwind…), screenshot.

### 4.4 Understand a desktop (Electron) app

```bash
node extensions/rea-lab/bin/rea-lab.mjs electron-probe --path "/Applications/App.app/Contents"   # or resources/app.asar
# → ASAR file inventory, package.json, entry point, frameworks — rebuild hints included
```

### 4.5 Rebuild an Android app from its APK skeleton

```bash
node extensions/rea-lab/bin/rea-lab.mjs apk-blueprint --apk target.apk        # components, launcher, permissions
node extensions/rea-lab/bin/rea-lab.mjs scaffold --blueprint bp.json --out rebuild/ --kind android
node extensions/rea-lab/bin/rea-lab.mjs build-apk --src rebuild/              # …then §4.2 loop
```

### 4.6 Security triage

```bash
node extensions/rea-lab/bin/rea-lab.mjs crypto-scan --path sample.bin          # AES/SHA/MD5/SHA1/CRC32/base64/TLS
```

### 4.7 Compliance & data layer

```bash
node extensions/rea-lab/bin/rea-lab.mjs sbom --source app.asar --out bom.cdx.json      # CycloneDX 1.5
node extensions/rea-lab/bin/rea-lab.mjs sbom --source app.apk --kind android
node extensions/rea-lab/bin/rea-lab.mjs sqlite-schema --db app.db --out schema.json    # DDL + ORM skeletons
```

### 4.8 Network & test automation

```bash
node extensions/rea-lab/bin/rea-lab.mjs har-api --har capture.har --out openapi-draft.json  # API contract inference
node extensions/rea-lab/bin/rea-lab.mjs gen-test --url http://localhost:3000 --out app.spec.js  # Playwright skeleton
```

## 5. Troubleshooting (encoded pitfalls)

| Symptom | Cause | Fix |
|---|---|---|
| `SDK_NOT_FOUND` / `BUILD_TOOLS_MISSING` | env not set | set `ANDROID_HOME`, install build-tools 34.0.0 (§3.1) |
| `NO_DEVICE` | emulator/device down | start AVD or connect USB; tools print exact recovery steps |
| build fails at `d8` with NPE | anonymous/lambda inner classes | templates use interface pattern; keep `javac -parameters -g` |
| build fails at javac | `-bootclasspath` on JDK≥17 | pipeline already uses `-classpath` — don't "fix" it back |
| `PLAYWRIGHT_MISSING` | deps absent | `npm i playwright-core` + `npx playwright-core install chromium --no-shell` |
| Emulator slow in CI/cloud | no `/dev/kvm` | expected on VMs without nested virt; use a real device or KVM host |

## 6. Push this repository

The repo is push-ready (upstream core + `extensions/rea-lab/` + the two root docs):

```bash
bash push-to-github.sh   # commits everything and pushes to your GitHub remote
```

Default remote: `https://github.com/Anish-byte85/advanced-rea.git` (edit the script to change it).

## 7. Legal & safety

- Upstream REA is MIT-licensed — see `LICENSE` and `THIRD_PARTY_NOTICES.md`.
- Upstream governance docs (contributing, security policy, changelog, agents guide) are archived under `docs/readme/upstream-governance/`.
- Only analyze software you own or are authorized to test. All analysis is local; nothing is uploaded.
- `install / launch / input` **mutate the device you point them at** — use dedicated test devices/emulators.
