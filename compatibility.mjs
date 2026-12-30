import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
  ],
});
try {
  for (const fault of process.argv.slice(2)) {
    const t = await b.newPage({
      viewport: { width: 820, height: 400 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: "block",
    });
    t.on("pageerror", (e) => console.log(e.message));
    t.on("console", (e) => console.log(e.text().slice(0, 200)));
    await t.addInitScript((f) => {
      localStorage.strike = JSON.stringify({
        quality: f === "close" ? 2 : 1,
        cam: f === "close" ? 7 : 0,
        show: true,
      });
      const fn = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (this.id === "world" && f === "nogl" && type !== "2d") return null;
        return fn.call(this, type, ...args);
      };
      Object.defineProperty(navigator, "gpu", {
        value:
          f === "gpu"
            ? {
                requestAdapter: async () => {
                  throw Error("adapter unavailable");
                },
              }
            : undefined,
      });
    }, fault);
    if (fault === "module") await t.route("**/view-*.js", (r) => r.abort());
    await t.goto("http://localhost:3000/");
    await t.click("#play");
    await t.click("#go");
    await t.waitForFunction(
      () =>
        document.querySelector("#score").textContent ||
        document.querySelector("#ui").textContent.includes("3D"),
      null,
      { timeout: 60000 },
    );
    console.log(fault, (await t.innerText("body")).slice(0, 140));
    if (await t.innerText("#score")) {
      assert.equal(
        await t.getAttribute("#world", "data-backend"),
        ["nogl", "module"].includes(fault) ? "canvas" : "webgl",
      );
      if (fault === "close") {
        await t.waitForTimeout(4000);
        await t.screenshot({ path: "/tmp/before.jpg" });
      }
      await t.tap('[data-id="0"]');
      await t.waitForFunction(
        () => !document.querySelector("#score").textContent.endsWith("0:00"),
      );
      await t.screenshot({ path: "/tmp/" + fault + ".jpg" });
      if (fault === "gpu") {
        await t.evaluate(() => {
          const canvas = document.querySelector("#world");
          canvas.dataset.lost = "true";
          canvas
            .getContext("webgl2")
            .getExtension("WEBGL_lose_context")
            .loseContext();
        });
        await t.waitForSelector(
          '#world[data-backend="webgl"]:not([data-lost])',
          { timeout: 90000 },
        );
        assert.ok(await t.innerText("#score"));
        console.log("Context loss recovered");
      }
    }
    assert.ok(await t.innerText("#score"));
    await t.close();
  }
} finally {
  await b.close();
}
