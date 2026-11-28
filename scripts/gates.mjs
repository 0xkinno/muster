// Layout, accessibility and speed gates in Playwright Chromium (MUSTER_BUILD_INSTRUCTION Section 10.9).
//   node scripts/gates.mjs [baseUrl]     default: the local production preview on :4173
// For each page at seven viewports: scroll through first, then assert no horizontal scroll, no overlap between the
// hero art and the text, no clipped buttons, no console errors, axe WCAG 2.2 AA clean. LCP under 2.5 s on the landing.
// Saves screenshots to docs/screenshots and a report to docs/runs/gates-<date>.json.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { loadPlaywright } from "./lib/pw.mjs";
import { ROOT } from "./lib/chain.mjs";

const { chromium } = loadPlaywright();
const axeSrc = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.argv[2] || "http://127.0.0.1:4173";
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 1366], [1440, 900], [1920, 1080]];
const PAGES = ["/", "/check", "/app", "/me", "/proof", "/judge", "/findings"];
const ART_WIDTHS = new Set([390, 412, 768, 1024, 1440]);
const shots = path.join(ROOT, "docs/screenshots");
fs.mkdirSync(shots, { recursive: true });
const slug = (p) => (p === "/" ? "landing" : p.slice(1));

const report = { base: BASE, generatedAt: new Date().toISOString(), failures: [], checks: 0, lcpMs: null, axeViolations: 0 };
const fail = (page, vp, msg) => { report.failures.push({ page, viewport: vp.join("x"), msg }); console.log(`FAIL ${page} ${vp.join("x")} ${msg}`); };

const browser = await chromium.launch();
for (const [w, h] of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w >= 1440 ? 1 : 2 });
  for (const route of PAGES) {
    const page = await ctx.newPage();
    const errs = [];
    page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errs.push(m.text().slice(0, 160)); });
    page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message.slice(0, 160)));
    if (route === "/") await page.addInitScript(() => { window.__lcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); });
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    await page.waitForTimeout(1800); // let the one-time stamp land
    // scroll through first so lazy and in-view content is rendered
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += h * 0.8) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(90); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    const vp = [w, h];

    report.checks++;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) fail(route, vp, `horizontal scroll of ${overflow}px`);

    report.checks++;
    const clipped = await page.evaluate(() => [...document.querySelectorAll("button, a.btn")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1); }).map((b) => (b.innerText || b.ariaLabel || "").slice(0, 30)));
    if (clipped.length) fail(route, vp, `clipped buttons: ${clipped.join(", ")}`);

    if (route === "/" && ART_WIDTHS.has(w)) {
      report.checks++;
      const hit = await page.evaluate(() => {
        const art = document.querySelector("svg[role=img]")?.getBoundingClientRect();
        const boxes = [document.querySelector("h1"), ...document.querySelectorAll("main section:first-child a.btn")].filter(Boolean).map((e) => e.getBoundingClientRect());
        if (!art) return "no hero art";
        for (const b of boxes) if (!(b.right <= art.left + 1 || b.left >= art.right - 1 || b.bottom <= art.top + 1 || b.top >= art.bottom - 1)) return `art overlaps ${Math.round(b.width)}x${Math.round(b.height)} box at ${Math.round(b.left)},${Math.round(b.top)}`;
        return "";
      });
      if (hit) fail(route, vp, hit);
    }

    report.checks++;
    await page.evaluate(axeSrc);
    const axe = await page.evaluate(async () => { const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(" ") })); });
    for (const v of axe) { report.axeViolations++; fail(route, vp, `axe ${v.id} (${v.impact}) x${v.nodes} at ${v.sample}`); }

    report.checks++;
    if (errs.length) fail(route, vp, `console errors: ${errs.slice(0, 2).join(" | ")}`);

    if (route === "/" && w === 1440) {
      const lcp = await page.evaluate(() => window.__lcp);
      report.lcpMs = Math.round(lcp);
      report.checks++;
      if (lcp > 2500) fail(route, vp, `LCP ${Math.round(lcp)} ms is over 2500 ms`);
    }
    if (w === 1440 || (w === 390 && ["/", "/check"].includes(route))) await page.screenshot({ path: path.join(shots, `${slug(route)}-${w}.png`), fullPage: false });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
report.passed = report.failures.length === 0;
fs.writeFileSync(path.join(ROOT, `docs/runs/gates-${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify(report, null, 1));
console.log(`\n${report.checks} checks, ${report.failures.length} failures, LCP ${report.lcpMs} ms, axe violations ${report.axeViolations}`);
process.exit(report.failures.length ? 1 : 0);
