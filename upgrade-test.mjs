import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import assert from "node:assert/strict";
let root = process.env.OLD || "/tmp/strikeOld";
const server = createServer(async (req, res) => {
  const file =
    new URL(req.url, "http://localhost").pathname.replace(
      /^\/Football-Game\//,
      "",
    ) || "index.html";
  if (file.includes("..") || file.startsWith("/"))
    return res.writeHead(404).end();
  try {
    const bytes = await readFile(root + "/" + file);
    res
      .writeHead(200, {
        "Cache-Control": "no-cache",
        "Content-type":
          {
            ".js": "text/javascript",
            ".css": "text/css",
            ".html": "text/html",
            ".png": "image/png",
            ".webp": "image/webp",
          }[extname(file)] || "application/octet-stream",
      })
      .end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/Football-Game/";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-webgl"],
});
try {
  const ctx = await b.newContext({
    viewport: { width: 800, height: 380 },
    hasTouch: true,
    isMobile: true,
  });
  const t = await ctx.newPage();
  t.setDefaultTimeout(120000);
  t.on("pageerror", (e) => console.error(e.message));
  t.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 220));
  });
  await t.goto(base);
  await t.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await t.click("#train");
  await t.waitForSelector("h2");
  await t.waitForFunction(() => document.body.innerText.includes("WebGL 2"));
  console.log("Old SW reproduced", await t.innerText("body"));
  root = "dist";
  await t.goto(base + "?upgrade=3", { waitUntil: "domcontentloaded" });
  await t
    .evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      await r.update();
    })
    .catch(() => {});
  await t.waitForSelector(".revision");
  console.log("Migrated", await t.innerText(".revision"));
  assert.equal(await t.innerText(".revision"), "3.0");
  await ctx.setOffline(true);
  await t.reload();
  await t.click("#train");
  await t.waitForSelector("#score:not(:empty)");
  console.log("Offline after migration", await t.innerText("#score"));
} finally {
  await b.close();
  server.close();
}
