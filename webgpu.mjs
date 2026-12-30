import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--disable-gpu-watchdog",
    "--enable-features=Vulkan",
    "--use-vulkan=swiftshader",
    "--disable-vulkan-surface",
    "--enable-unsafe-webgpu",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const t = await browser.newPage({
    viewport: { width: 800, height: 400 },
    hasTouch: true,
  });
  const errors = [];
  t.setDefaultTimeout(150000);
  t.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message.slice(0, 300));
  });
  t.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
    console.log(e.text().slice(0, 240));
  });
  t.on("requestfailed", (r) => console.log("failed", r.url().slice(0, 150)));
  await t.addInitScript(
    () =>
      (localStorage.strike = JSON.stringify({
        quality: 0,
        cam: 7,
        show: true,
      })),
  );
  await t.addInitScript(() => {
    const request = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...params) {
      const device = await request.apply(this, params);
      window.testDevice = device;
      return device;
    };
  });
  await t.goto(process.env.URL || "http://localhost:3000/?webgpu");
  await t.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await t.context().setOffline(true);
  await t.reload();
  await t.click("#play");
  await t.click("#go");
  await t.waitForSelector("#score:not(:empty)");
  assert.ok(
    await t.evaluate(() => !!window.testDevice),
    "WebGPU device creation",
  );
  const expect = process.env.EXPECT || "webgl";
  if (expect === "webgl") {
    await t.waitForSelector('#world[data-backend="webgl"]');
    const cause = await t.evaluate(() => localStorage.strikeErrors);
    assert.match(cause, /Render \/ context/);
    console.log("WebGPU recovery", cause.slice(0, 130));
  }
  assert.equal(await t.getAttribute("#world", "data-backend"), expect);
  await t.tap('[data-id="0"]');
  await t.waitForFunction(
    () => !document.querySelector("#score").textContent.endsWith("0:00"),
  );
  await t.waitForFunction(() => window.strikeStats?.draws > 15);
  console.log("offline", expect, await t.evaluate(() => window.strikeStats));
  const shot = await t.screenshot({ path: "/tmp/webgpu7.jpg" });
  const green = await t.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const thumb = document.createElement("canvas");
      const ctx = thumb.getContext("2d");
      ctx.drawImage(image, 0, 0, 100, 50);
      const pixels = ctx.getImageData(0, 0, 100, 50).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (
          pixels[i + 1] > pixels[i] * 1.18 &&
          pixels[i + 1] > pixels[i + 2] * 1.08 &&
          pixels[i + 1] > 45
        )
          count++;
      return count;
    },
    "data:image/jpeg;base64," + shot.toString("base64"),
  );
  console.log("visible grass pixels", green);
  assert.ok(green > 900);
  if (expect === "webgpu") {
    await t.evaluate(() => window.testDevice.destroy());
    await t.waitForSelector('#world[data-backend="webgl"]');
    console.log("WebGPU device loss recovered in WebGL");
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
