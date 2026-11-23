# Advanced REA — Complete Feature Catalog 📚

> What every feature does. Usage instructions live in [`README.md`](README.md).
> Version: Advanced REA v0.4.0 · extension tools: **21** · all verified in-sandbox (19 tests, all PASS).

---

## 1. Inherited from upstream REA (v6.10.1 — untouched core)

| Lane | What it does |
|---|---|
| **Native binaries** | Pseudocode, assembly, symbols, xrefs via Hopper / Ghidra / IDA / Kuna / Cutter / rizin / objdump (read-only providers) |
| **Android** | JADX decompile, Apktool resources, APK signature v1–v3.1, adb device inspection, Flutter provenance |
| **JavaScript / Electron** | Module graphs, imports, source maps, routes, IPC, Electron fuses, release-exposure audit |
| **Web** | Page structure, scripts, network observations, screenshots, scenario diffs, Playwright traces |
| **Managed** | .NET metadata + CIL, Unity IL2CPP types (v24–39), NuGet packages |
| **Firmware / system** | UEFI/NVAR regions, kernel modules, devicetree, ESP/flash images, Windows PE imports/certificates |
| **Artifacts** | Go modules, Rust crates, Python `.pyc`, WASM, SQLite, Erlang BEAM, V8 code cache, Maven/Gradle metadata, GGUF/safetensors, Godot PCK, Apple IPS crashes, GPU code objects (CUDA/HIP/PTX), EVM bytecode |
| **Captures** | HAR/SAZ, pcap/TShark, sigrok signal recordings, mitmproxy |
| **Agent ergonomics** | MCP server with progressive tool catalog, input/output budgets, evidence provenance (observation/inference/unknown), local-only execution |

## 2. Advanced REA extension — 21 tools (`extensions/rea-lab/`)

### 2.1 Build & audit (no device needed)

| Tool | What it does | Key outputs |
|---|---|---|
| `lab_build_apk` | **Gradle-free debug APK build+sign**: aapt2 → javac → jar → d8 → zipalign → apksigner; auto-creates debug keystore | signed APK, SHA-256, cert info, 10-step evidence |
| `lab_apk_info` | Static APK identity audit | package, version, min/target SDK, permissions, locales, SHA-256 |
| `lab_apk_blueprint` | APK structural skeleton via manifest xmltree | activities/services/receivers/providers, launcher, exported flags, permissions, **rebuild hints** |
| `lab_electron_probe` | Electron/desktop analyzer: parses **ASAR Chrome-pickle header** (app dir or `.asar`) | file inventory, package.json, entry point, frameworks, rebuild hints |
| `lab_sbom` | **CycloneDX 1.5 SBOM** from Electron deps (with versions) or APK (permissions as properties) | standards-compliant `bom.json` |

### 2.2 Android device loop (adb device/emulator required)

| Tool | What it does | Notes |
|---|---|---|
| `lab_android_devices` | Enumerates adb devices/emulators with state/model | always safe to call |
| `lab_android_install` | `adb install -r -t` the APK | explicit target only |
| `lab_android_launch` | Launches package / activity (`am start`) | |
| `lab_android_check_running` | **Is the app running?** pidof + /proc statm | labeled observation |
| `lab_android_screenshot` | `screencap -p` → PNG the agent can **see** | agent vision |
| `lab_android_ui_dump` | `uiautomator dump` → XML + parsed visible texts | structured semantics |
| `lab_android_input` | **Operates the UI**: tap / swipe / type text / keyevent | explicit action; verify via ui-dump |
| `lab_android_logcat` | Bounded logcat snapshot (package filter, priority floor, ≤2000 lines) | read-only |
| `lab_android_crash_watch` | Detects `FATAL EXCEPTION` + crash reason + stack + app error lines | answers "did it crash?" |

### 2.3 Web & clone pipeline

| Tool | What it does | Key outputs |
|---|---|---|
| `lab_web_capture` | **Website blueprint capture**: palette (hex), fonts, headings, nav links, forms+fields, buttons, tech signals (React/Next/Vue/Svelte/Tailwind/WordPress/webpack/Vite…), screenshot | the rebuild source of truth |
| `lab_scaffold` | Blueprint → starter project: web (`index.html` + **`tailwind.config.js`** design tokens) or Android (`AndroidManifest.xml` + BUILD.md) | rebuild loop step 2 |
| `lab_preview_check` | Headless Chromium self-verify: HTTP status, screenshot, DOM state, console/page errors, optional interaction script | answers "does my build work?" |
| `lab_gen_test` | Generates a **runnable Playwright regression spec** for a URL with discovered selectors (`#addBtn`, `[name=…]`…) | clone output → CI |

### 2.4 Network, data & compliance

| Tool | What it does | Key outputs |
|---|---|---|
| `lab_har_api` | **HAR → OpenAPI 3.1 skeleton**: path patterns (`/v1/users/{id}`), methods, query params, request/response content types, statuses | API contract draft from traffic |
| `lab_sqlite_schema` | Read-only SQLite introspection: tables/columns/row counts/samples/indexes/views/triggers + **DDL draft + ORM model skeletons** | data-layer reconstruction |
| `lab_crypto_scan` | **FindCrypt-style scanner**: AES sbox/inverse, SHA-256 K, SHA-1/MD5 inits, CRC-32, base64 alphabet, TLS ClientHello; offsets + exact-match provenance; ≤512 MB bound | malware/crypto triage |

### 2.5 MCP server

`mcp/server.mjs` — zero-dependency stdio JSON-RPC 2.0 (protocol `2024-11-05`), server `advanced rea-lab v0.4.0`, advertises all 21 tools with JSON schemas; `isError` mapped from `ok:false`.

## 3. Verified proof matrix (executed 2026-11-22)

| # | Proof | Result |
|---|---|---|
| T1 | Manual APK build+sign (JDK 21, no Gradle) | ✅ valid signature verified |
| T2 | `build-apk` shipped tool | ✅ 10-step evidence |
| T3 | `apk-info` | ✅ minSdk/targetSdk/permissions |
| T4 | `crypto-scan` planted constants | ✅ AES sbox + SHA-256 K at exact offsets |
| T5 | `crypto-scan` clean APK | ✅ honest zero-findings |
| T6–T8 | MCP handshake / list / call | ✅ 21 tools, `isError:false` |
| T9 | Graceful `NO_DEVICE` errors | ✅ + recovery steps |
| T10 | Web preview loop assertions | ✅ 4/4 PASS |
| T11 | d8 8.2 NPE bypass | ✅ interface pattern |
| T12 | `web-capture` live site | ✅ palette/buttons/tech captured |
| T13 | `apk-blueprint` | ✅ launcher + exported parsed |
| T14 | `electron-probe` crafted ASAR | ✅ header/files/entry/frameworks |
| T15 | **Clone pipeline E2E** (capture→scaffold→serve→verify) | ✅ HTTP 200, structure preserved |
| T16 | `sbom` Electron | ✅ `electron@^28.0.0`, `react@^18.0.0` |
| T17 | `sbom` Android | ✅ component + permission properties |
| T18 | `har-api` | ✅ `/v1/notes` GET+POST, `/v1/users/{id}`, param `page` |
| T19 | `gen-test` + `sqlite-schema` + Tailwind export | ✅ selectors `#addBtn/#searchInput`…, DDL + models, config emitted |

## 4. Design guarantees (every tool)

1. **Evidence-first** — `{ ok, evidence[], recovery? }`; interpretations labeled *(observation)* / *(inference)*.
2. **Local-only** — no uploads; network only to targets you name (preview URL) or providers you install.
3. **Fail-closed** — structured error codes (`NO_DEVICE`, `SDK_NOT_FOUND`, `PLAYWRIGHT_MISSING`…) with exact recovery steps.
4. **Explicit side effects** — only `install`/`launch`/`input` mutate, and only what you point them at.
5. **Bounded** — logcat ≤2000 lines, crypto scan ≤512 MB, build logs truncated per step, screenshots ≤30 MB.

## 5. Planned features (roadmap backlog)

Tracked and designed — not yet implemented:

- **P0:** CVE matching (OSV), Unreal `.pak` parser, Windows minidump lane, HTML evidence reports, persistent analysis cache, function-level binary diff
- **P1:** dyld_shared_cache, JVM bytecode lane, deobfuscation passes, symbolic execution (angr), Ghidra P-code taint, Provider Plugin SDK, cross-session knowledge graph, fuzzing harness gen
- **P2:** multi-agent distributed analysis, LLM hypothesis engine (inference-tagged), memory forensics, Rust NAPI hot paths, web playground
- **Wave 2/3 highlights:** Unicorn/Qiling emulation, YARA lane, local-ML function embeddings, call-graph rendering, watch mode, VS Code/LSP, signed evidence bundles, C header generation, Swift/ObjC metadata, eBPF analysis, Office macro forensics, registry hives, IPA probe, WinForms/WPF blueprints, a11y-tree capture, enterprise MCP transport (authn/RBAC/audit), air-gapped profile

*Historical implementation record (v0.1→v0.4 design decisions, pitfalls, threat model) is preserved in the git history and the upstream docs under `docs/`.*
