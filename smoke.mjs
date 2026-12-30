import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-webgpu",
  ],
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 900, height: 450 },
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36",
    isMobile: true,
    ignoreHTTPSErrors: false,
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("error", e.message));
  page.on("console", (m) => {
    if (!["debug", "warning"].includes(m.type()))
      console.log(m.text().slice(0, 300));
  });
  await page.goto(process.env.URL || "http://localhost:3000/", {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  await page.screenshot({ path: "/tmp/home.jpg" });
  await page.click("#play");
  await page.click("#go");
  await page.waitForSelector("#score:not(:empty)", { timeout: 60000 });
  assert.equal(await page.getAttribute("#world", "data-backend"), "webgl");
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "/tmp/match.jpg" });
  await page.tap('[data-id="0"]');
  await page.waitForTimeout(3000);
  console.log(await page.locator("#score").innerText());
  assert.doesNotMatch(await page.locator("#score").innerText(), /0:00$/);
  await page.click("#pause");
  await page.click("#continue");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.click("#train");
  await page.waitForSelector("#score:not(:empty)");
  assert.equal(await page.getAttribute("#world", "data-backend"), "webgl");
  console.log("offline", await page.locator("#score").innerText());
} finally {
  await browser.close();
}
