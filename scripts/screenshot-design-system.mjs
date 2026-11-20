// Dev tool: screenshots /design-system (desktop light + mobile dark), exercises overlays, and reports
// console errors / CSP violations / horizontal scroll. Usage: node scripts/screenshot-design-system.mjs <outDir> [baseUrl]
import { chromium } from "@playwright/test";
const out = process.argv[2];
const browser = await chromium.launch();
const problems = [];
for (const [name, width, scheme] of [["desktop-light", 1440, "light"], ["mobile-dark", 390, "dark"]]) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`[${name}] ${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(`${process.argv[3] ?? "http://localhost:3200"}/design-system`, { waitUntil: "networkidle" });
  await page.screenshot({ path: `${out}/ds-${name}.png`, fullPage: true });
  if (name === "desktop-light") {
    await page.getByRole("button", { name: "Toast de sucesso" }).click();
    await page.getByRole("button", { name: "Cancelar validação" }).first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/ds-overlay.png` });
    const focused = await page.evaluate(() => document.activeElement?.textContent);
    problems.push(`[info] focus in dialog on: ${focused}`);
    const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    problems.push(`[info] desktop horizontal scroll: ${hscroll}`);
  } else {
    const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    problems.push(`[info] mobile horizontal scroll: ${hscroll}`);
  }
  await page.close();
}
await browser.close();
console.log(problems.join("\n") || "no console problems");
