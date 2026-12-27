import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--use-fake-device-for-media-stream=device-count=2"],
});
try {
  const p = await browser.newPage({
    permissions: ["camera"],
    ignoreHTTPSErrors: true,
  });
  p.on("pageerror", console.error);
  p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  p.on("console", (m) => console.log(m.text().slice(0, 120)));
  await p.goto("http://127.0.0.1:8111/visual-motion-lab/?room");
  await p.selectOption("#source", "PC");
  await p.click("#on");
  await p.waitForFunction(
    () =>
      document.getElementById("status").textContent.includes("fps") ||
      document.getElementById("status").textContent.startsWith("⚠"),
    null,
    { timeout: 60000 },
  );
  await p.waitForTimeout(3500);
  console.log(await p.innerText("#status"));
  assert.match(await p.innerText("#status"), /fps/);
  await p.uncheck("#preview");
  assert.ok(await p.locator("video").isHidden());
  await p.selectOption("#device", { index: 2 });
  await p.waitForTimeout(5000);
  console.log(await p.innerText("#status"));
  await p.click("#off");
  assert.equal(await p.innerText("#status"), "OFF");
} finally {
  await browser.close();
}
