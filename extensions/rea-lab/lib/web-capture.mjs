/**
 * REA Lab v0.3 — Website blueprint capture.
 * Opens any URL in headless Chromium and produces a structured BLUEPRINT
 * (design tokens + structure + tech signals) an agent can rebuild from.
 * Provenance: everything is observation; rebuilding is the agent's job.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";

async function loadPlaywright() {
  const attempts = [
    async () => import("playwright-core"),
    ...(process.env.PLAYWRIGHT_CORE_PATH ? [async () => import(process.env.PLAYWRIGHT_CORE_PATH)] : []),
    async () => import("/tmp/node_modules/playwright-core/index.js"),
  ];
  for (const a of attempts) {
    try {
      const mod = await a();
      return mod.chromium ? mod : (mod.default?.chromium ? mod.default : mod);
    } catch { }
  }
  throw new Error("PLAYWRIGHT_MISSING");
}

function rgbToHex(rgb) {
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return "#" + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("");
}

export async function webCapture({ url, out, screenshot }) {
  if (!url || !/^https?:\/\//.test(url)) return { ok: false, error: "URL_REQUIRED", detail: String(url) };
  let pw;
  try { pw = await loadPlaywright(); }
  catch {
    return { ok: false, error: "PLAYWRIGHT_MISSING", recovery: ["npm i playwright-core", "npx playwright-core install chromium --no-shell", "or set PLAYWRIGHT_CORE_PATH to an existing playwright-core index.js"] };
  }
  const chromeCandidates = [
    process.env.CHROME_PATH,
    process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
    "/usr/bin/chromium", "/usr/bin/google-chrome",
  ].filter((c) => c && existsSync(c));
  if (!chromeCandidates.length) return { ok: false, error: "CHROMIUM_MISSING", recovery: ["npx playwright-core install chromium"] };

  let browser;
  try {
    browser = await pw.chromium.launch({ executablePath: chromeCandidates[0], args: ["--no-sandbox", "--disable-gpu"] });
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 25000 });

    const meta = await page.evaluate(() => {
      const pick = (n) => document.querySelector(n)?.getAttribute("content") || null;
      return {
        title: document.title,
        description: pick('meta[name="description"]') || pick('meta[property="og:description"]'),
        ogTitle: pick('meta[property="og:title"]'),
        viewport: pick('meta[name="viewport"]'),
        lang: document.documentElement.lang || null,
        domNodes: document.getElementsByTagName("*").length,
      };
    });

    const design = await page.evaluate(() => {
      const els = [document.body, ...document.querySelectorAll("h1,h2,h3,p,a,button,input,header,footer")].slice(0, 120);
      const colors = {}, fonts = {};
      for (const el of els) {
        const cs = getComputedStyle(el);
        for (const c of [cs.backgroundColor, cs.color]) {
          if (c && !/rgba?\(\s*0,\s*0,\s*0,\s*0/.test(c)) colors[c] = (colors[c] || 0) + 1;
        }
        fonts[cs.fontFamily] = (fonts[fontsF => 0, cs.fontFamily] || 0) + 1;
      }
      const hex = (rgb) => {
        const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? "#" + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("") : null;
      };
      const rank = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
      return {
        palette: rank(colors).slice(0, 10).map(([rgb, n]) => ({ hex: hex(rgb), rgb, usage: n })),
        fonts: rank(fonts).slice(0, 5).map(([family, n]) => ({ family, usage: n })),
      };
    });

    const structure = await page.evaluate(() => ({
      headings: [...document.querySelectorAll("h1,h2,h3")].slice(0, 25).map((h) => ({ level: h.tagName, text: h.textContent.trim().slice(0, 120) })),
      navLinks: [...document.querySelectorAll("a[href]")].slice(0, 30).map((a) => ({ text: a.textContent.trim().slice(0, 60), href: a.getAttribute("href") })).filter((l) => l.text),
      buttons: [...document.querySelectorAll("button,[role=button],input[type=submit]")].slice(0, 15).map((b) => b.textContent.trim() || b.value || "(no label)").filter(Boolean),
      forms: [...document.querySelectorAll("form")].slice(0, 8).map((f) => ({
        action: f.getAttribute("action"), method: f.getAttribute("method"),
        fields: [...f.querySelectorAll("input,select,textarea")].slice(0, 15).map((i) => ({ tag: i.tagName.toLowerCase(), type: i.type || null, name: i.name || null, placeholder: i.placeholder || null })),
      })),
      images: [...document.querySelectorAll("img")].slice(0, 25).map((i) => ({ src: (i.getAttribute("src") || "").slice(0, 160), alt: i.alt || null })),
    }));

    const tech = await page.evaluate(() => {
      const signals = {};
      const w = window;
      if (w.__NEXT_DATA__) signals.nextjs = true;
      if (w.__NUXT__) signals.nuxt = true;
      if (document.querySelector("#__next,[data-reactroot],[data-react-helm]")) signals.react = true;
      if (document.querySelector("[data-v-],[data-app]")) signals.vue = true;
      if (w.jQuery || w.$?.fn?.jquery) signals.jquery = true;
      if (w.angular || document.querySelector("[ng-app],[data-ng-app]")) signals.angularjs = true;
      if (document.querySelector("[data-svelte-h],.svelte-")) signals.svelte = true;
      if (document.querySelector("link[href*='wp-content'],script[src*='wp-content']")) signals.wordpress = true;
      if ([...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.cssText?.includes("--tw-")); } catch { return false; } })) signals.tailwind = true;
      if (document.querySelector("script[src*='webpack']")) signals.webpack = true;
      if (document.querySelector("script[src*='vite']")) signals.vite = true;
      return Object.keys(signals);
    });

    const shotPath = screenshot || null;
    if (shotPath) await page.screenshot({ path: shotPath, fullPage: false });

    const blueprint = {
      ok: true, source: url,
      httpStatus: resp?.status() ?? null,
      capturedAt: new Date().toISOString(),
      meta, design, structure,
      techSignals: tech,
      screenshot: shotPath,
      provenance: "observation (rendered DOM + computed styles, viewport 1366x900)",
      limitations: ["SPA client-rendered routes need per-route capture", "iframe/canvas content not analyzed", "palette is viewport-sampled, not exhaustive"],
    };
    if (out) {
      (await import("node:fs")).writeFileSync(out, JSON.stringify(blueprint, null, 2));
      blueprint.blueprintFile = out;
    }
    return blueprint;
  } catch (e) {
    return { ok: false, error: "CAPTURE_FAILED", detail: String(e.message).slice(0, 400) };
  } finally {
    if (browser) await browser.close().catch(() => { });
  }
}
