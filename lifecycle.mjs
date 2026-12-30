import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-webgpu",
  ],
});
try {
  const ctx = await b.newContext({
    viewport: { width: 718, height: 360 },
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36",
    isMobile: true,
    hasTouch: true,
  });
  const t = await ctx.newPage();
  const cdp = await t.context().newCDPSession(t);
  const errors = [];
  t.setDefaultTimeout(120000);
  t.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  t.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 170));
  });
  await t.addInitScript(() => {
    localStorage.strike = JSON.stringify({ quality: 0, show: true });
    const fn = HTMLCanvasElement.prototype.getContext;
    window.contexts = [];
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const c = fn.apply(this, args);
      if (
        this.id === "world" &&
        args[0].startsWith("webgl") &&
        c &&
        !contexts.includes(c)
      )
        contexts.push(c);
      return c;
    };
  });
  const url = process.env.URL || "http://localhost:3000/";
  await t.goto(url);
  for (let i = 0; i < 3; i++) {
    await t.click("#play");
    await t.click("#go");
    await t.waitForSelector('#world[data-backend="webgl"]');
    await t.waitForSelector("#score:not(:empty)");
    assert.equal(
      await t.evaluate(() => contexts.filter((g) => !g.isContextLost()).length),
      1,
    );
    const boxes = await t
      .locator("#buttons button")
      .evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect().toJSON()));
    for (const [i, x] of boxes.entries())
      for (const y of boxes.slice(i + 1))
        assert.ok(
          x.right <= y.left ||
            x.bottom <= y.top ||
            y.right <= x.left ||
            y.bottom <= x.top,
        );
    if (i === 1) {
      const hidden = await t.context().newPage();
      await hidden.bringToFront();
      await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
      await t.waitForTimeout(750);
      await cdp.send("Page.setWebLifecycleState", { state: "active" });
      await t.bringToFront();
      await hidden.close();
    }
    await t.tap('[data-id="0"]');
    await t.waitForFunction(
      () => !document.querySelector("#score").textContent.endsWith("0:00"),
    );
    console.log(
      "match",
      i + 1,
      await t.innerText("#score"),
      await t.getAttribute("#world", "data-backend"),
    );
    await t.click("#pause");
    await t.click("#quit");
    await t.waitForSelector("#play");
    await t.waitForFunction(
      () => contexts.filter((g) => !g.isContextLost()).length === 0,
    );
    console.log("disposed", i + 1);
  }
  await t.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await t.context().setOffline(true);
  await t.reload({ waitUntil: "domcontentloaded" });
  await t.click("#train");
  await t.waitForSelector('#world[data-backend="webgl"]');
  await t.waitForFunction(() =>
    document.querySelector("#score").textContent.includes("Арена"),
  );
  assert.deepEqual(errors, []);
  console.log("offline training WebGL");
} finally {
  await b.close();
}
