import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-webgpu",
    "--allow-loopback-in-peer-connection",
  ],
});
try {
  const tabs = await Promise.all([browser.newPage(), browser.newPage()]);
  const [a, b] = tabs;
  for (const t of tabs) {
    t.on("pageerror", (e) => console.log(e.message));
    t.on("console", (e) => console.log(e.text().slice(0, 160)));
    await t.setViewportSize({ width: 520, height: 300 });
    await t.addInitScript(
      () => (localStorage.strike = JSON.stringify({ quality: 0, fps: 30 })),
    );
    await t.goto("http://localhost:3000/");
    await t.click("#friends");
    if (!process.env.PEER) await t.click("details:first-of-type summary");
    console.log("manual tab ready");
  }
  if (process.env.PEER) {
    await a.click("#host");
    await a
      .waitForFunction(
        () => document.querySelector("#code").value,
        {},
        { timeout: 35000 },
      )
      .catch(async () => {
        throw Error(await a.innerText("#status"));
      });
    await b.fill("#code", await a.inputValue("#code"));
    await b.click("#join");
  } else {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      await from.click("#manual");
      console.log("clicked");
      await from.waitForFunction(
        (kind) =>
          document
            .querySelector("#sdp")
            .value.includes('"type":"' + (kind || "offer") + '"'),
        from === a ? "offer" : "answer",
      );
      assert.match(
        await from.inputValue("#sdp"),
        /a=candidate:/,
        "The browser supplied no ICE candidates",
      );
      await to.evaluate(
        (v) => (document.querySelector("#sdp").value = v),
        await from.inputValue("#sdp"),
      );
    }
    await a.click("#manual");
  }
  await Promise.all(
    tabs.map((t) =>
      t.waitForSelector("#score:not(:empty)", {
        timeout: 90000,
        state: "attached",
      }),
    ),
  );
  console.log("both ready");
  await a.keyboard.press("j");
  await b.waitForFunction(
    () => !document.querySelector("#score").textContent.includes("0:00"),
    null,
    { timeout: 35000 },
  );
  for (const t of tabs) console.log(await t.innerText("#score"));
} finally {
  await browser.close();
}
