/**
 * REA Lab — web preview self-check loop.
 *playwright-core + Chromium installed bhaye sandbox ma live browser le:
 *   page khola -> optional interaction script -> screenshot -> DOM state -> assertions
 * Chaina bhaye actionable error (recovery hints) firta garchha.
 */
import { existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";

export async function previewCheck({ url, script }) {
  const evidence = [];
  if (!url || !/^https?:\/\//.test(url)) {
    return { ok: false, error: "URL_REQUIRED", detail: "preview-check needs http(s) URL", evidence };
  }
  let pw;
  try {
    const candidates = [
      async () => import("playwright-core"),
      ...(process.env.PLAYWRIGHT_CORE_PATH ? [async () => import(process.env.PLAYWRIGHT_CORE_PATH)] : []),
      async () => import("/tmp/node_modules/playwright-core/index.js"),
    ];
    for (const load of candidates) {
      try {
        const mod = await load();
        if (mod?.chromium) { pw = mod; break; }
        if (mod?.default?.chromium) { pw = mod.default; break; }
      } catch { }
    }
    if (!pw) {
      return {
        ok: false,
        error: "PLAYWRIGHT_MISSING",
        evidence,
        recovery: [
          "npm i playwright-core",
          "npx playwright-core install chromium --no-shell",
          "or set PLAYWRIGHT_CORE_PATH to an existing playwright-core index.js",
        ],
      };
    }
  } catch { pw = undefined; }
  const chromeCandidates = [
    process.env.CHROME_PATH,
    process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  const exe = chromeCandidates.find((c) => existsSync(c));
  if (!exe) return { ok: false, error: "CHROMIUM_MISSING", evidence, recovery: ["npx playwright-core install chromium"] };

  let browser;
  try {
    browser = await pw.chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-gpu"] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push({ type: "pageerror", detail: String(e).slice(0, 300) }));
    page.on("console", (m) => { if (m.type() === "error") errors.push({ type: "console.error", detail: m.text().slice(0, 300) }); });

    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
    evidence.push({ step: "goto", status: "ok", detail: `HTTP ${resp?.status()}` });

    let scriptResult = null;
    if (script && existsSync(script)) {
      const code = (await import("node:fs")).readFileSync(script, "utf8");
      scriptResult = await eval(`(async (page) => { ${code} })(page)`);
      evidence.push({ step: "interaction-script", status: "ok", detail: "custom script executed" });
    }

    await page.screenshot({ path: (scriptResult && scriptResult.screenshotPath) || "rea-lab-preview.png" });
    const domState = await page.evaluate(() => ({
      title: document.title,
      textSample: (document.body.innerText || "").slice(0, 600),
      inputCount: document.querySelectorAll("input,textarea,select").length,
      buttonCount: document.querySelectorAll("button,[role=button]").length,
      linkCount: document.querySelectorAll("a[href]").length,
      hasErrorText: /error|exception|undefined|NaN/i.test((document.body.innerText || "").slice(0, 2000)),
    }));

    const shot = (scriptResult && scriptResult.screenshotPath) || "rea-lab-preview.png";
    return {
      ok: true,
      url,
      httpStatus: resp?.status() ?? null,
      screenshot: shot,
      screenshotSha256: statSync(shot) ? createHash("sha256").update((await import("node:fs")).readFileSync(shot)).digest("hex") : null,
      domState,
      consoleErrors: errors,
      scriptResult,
      interpretation: errors.length ? "Browser errors bhetiye — agent le fix garnu sakchha (observation)" : "Page render bhayo, JS error chaina (bounded observation)",
      evidence,
    };
  } catch (e) {
    return { ok: false, error: "PREVIEW_FAILED", detail: String(e.message).slice(0, 400), evidence };
  } finally {
    if (browser) await browser.close().catch(() => { });
  }
}
