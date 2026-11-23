# Advanced REA Lab — Additive Extension (v0.4.0) (agent build-verify loop)

> Upstream REA (morluto/rea) ko **additive extension** ho — core codebase ko kunai file touch
> nagarerna kaam garchha. REA ko evidence-first, local-only philosophy follow garchha.

## Ke garchha

| Tool | Kaam |
|---|---|
| `build-apk` | **Gradle-bina** debug APK build+sign (aapt2→javac→d8→zipalign→apksigner) |
| `install` / `launch` / `check-running` | adb device ma APK install, app launch, chalirakheko chha ki chhaina |
| `screenshot` / `ui-dump` | Device screen PNG + UI hierarchy XML (agent vision/semantics ko lagi) |
| `crash-watch` | logcat bata FATAL EXCEPTION detect — "app crash bhayo?" auto-answer |
| `crypto-scan` | Binary/APK ma AES/SHA/MD5/CRC32/base64 constants khojne (FindCrypt-style) |
| `preview-check` | Web app preview self-check: screenshot + DOM state + JS errors |
| `web-capture` | **v0.3** Website blueprint: palette/fonts/headings/nav/forms/buttons + tech signals |
| `apk-blueprint` | **v0.3** APK skeleton: components, launcher, permissions, rebuild hints |
| `electron-probe` | **v0.3** Electron ASAR parser: files, package.json, entry, frameworks |
| `scaffold` | **v0.3** Blueprint → starter web/Android project (rebuild loop) |

## CLI (direct)

```bash
node extensions/rea-lab/bin/rea-lab.mjs build-apk --src templates/android-demo-app --out app-debug.apk
node extensions/rea-lab/bin/rea-lab.mjs crypto-scan --path /path/to/binary --json
node extensions/rea-lab/bin/rea-lab.mjs help
```

## MCP (agent sanga register)

Agent ko MCP config ma (REA ko `rea` server sangai):

```json
"rea-lab": { "command": "node", "args": ["<repo>/extensions/rea-lab/mcp/server.mjs"] }
```

Tools (17): `lab_build_apk`, `lab_android_install`, `lab_android_launch`,
`lab_android_check_running`, `lab_android_screenshot`, `lab_android_ui_dump`,
`lab_android_crash_watch`, `lab_crypto_scan`, `lab_preview_check`.

## Puro agent loop (jasto user le magnu bhako)

```
build-apk  ->  install  ->  launch  ->  check-running
                ->  screenshot + ui-dump (kasto dekhako chha?)
                ->  crash-watch (crash/error chha?)
                ->  fail bhaye fix -> repeat
```

## Android emulator ko realti (honest note)

- **adb-connected device/emulator bhaye** sabai tool kaam garchha (install/launch/screenshot/...)
- Emulator **sandbox ma** chaluna KVM chahiyo (`/dev/kvm`); hardware-acceleration bina
  `emulator -no-window` ati slow hunchha. User machine ma AVD bhaye reliable chha.
- Device chaina bhaye haru tool le `NO_DEVICE` + emulator setup recovery hint firta garchha.

## Requirements

- Node.js 20+, Android SDK (`ANDROID_HOME` or `~/.cache/android-sdk`: platform-tools,
  build-tools;34.0.0, platforms;android-34), JDK 17+/21
- `preview-check` ko lagi: `npm i playwright-core` + chromium

## Design notes (REA ko AGENTS.md bata adopt)

- Harek result `{ ok, evidence[], recovery? }` — observation bha-ko matra report garchha
- Kunai execution side-effect **user/agent ko explicit call** le matra (sabai tool explicit)
- Local-only: kunai file/network upload chhaina
