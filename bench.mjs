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
  const page = await browser.newPage({
    viewport: { width: 854, height: 400 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (e) => {
    if (e.type() === "error" || e.type() === "warning")
      console.log(e.text().slice(0, 250));
  });
  await page.addInitScript(
    (cam) => {
      localStorage.strike = JSON.stringify({
        cam,
        quality: 1,
        show: true,
        fps: 144,
      });
      const fn = HTMLCanvasElement.prototype.getContext;
      window.stats = { ctx: 0, draws: 0, frames: [], time: 0 };
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        const gl = fn.call(this, type, ...args);
        if (
          !gl ||
          this.id !== "world" ||
          !type.startsWith("webgl") ||
          gl.checked
        )
          return gl;
        gl.checked = true;
        stats.ctx++;
        for (const name of [
          "drawElements",
          "drawArrays",
          "drawElementsInstanced",
          "drawArraysInstanced",
        ]) {
          const f = gl[name];
          if (f)
            gl[name] = function (...a) {
              stats.draws++;
              return f.apply(this, a);
            };
        }
        return gl;
      };
      const sample = (now) => {
        if (stats.draws) {
          stats.frames.push([stats.draws, now - stats.time]);
          stats.time = now;
          stats.draws = 0;
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    },
    Number(process.env.CAM || 0),
  );
  await page.goto(process.env.URL || "http://localhost:3000/");
  for (let i = 0; i < Number(process.env.COUNT || 1); i++) {
    await page.click("#play");
    await page.click("#go");
    await page.waitForSelector('#world[data-backend="webgl"]');
    await page.waitForFunction(() => stats.frames.length >= 16);
    await page.screenshot({
      path: "/tmp/" + (process.env.LABEL || "bench") + i + ".jpg",
    });
    console.log(
      await page.evaluate(() => ({
        ctx: stats.ctx,
        frames: stats.frames.slice(-6),
        heap: performance.memory?.usedJSHeapSize,
        profile: window.strikeStats,
      })),
    );
    await page.tap('[data-id="0"]');
    await page.waitForFunction(
      () => !document.querySelector("#score").textContent.endsWith("0:00"),
    );
    if (process.env.COUNT) {
      await page.evaluate(() => {
        document.dispatchEvent(new Event("visibilitychange"));
        stats.frames = [];
      });
      await page.click("#pause");
      await page.click("#quit");
    }
  }
} finally {
  await browser.close();
}
