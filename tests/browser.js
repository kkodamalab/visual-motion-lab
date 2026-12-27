import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.argv[2] || "http://127.0.0.1:8111/visual-motion-lab/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--use-fake-device-for-media-stream"],
});
try {
  const p = await browser.newPage({ ignoreHTTPSErrors: true });
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(6000);
  await p.goto(url);
  await p.click('a[href="classic.html"]');
  await p.click("#ack");
  await p.locator(".preset").nth(1).click();
  await p.selectOption("#mode", "3d");
  await p.goto(url + "?room");
  await p.click("#lang");
  await p.waitForSelector("html[lang=en]");
  await p.fill("#countdown", "0");
  await p.fill("#duration", "10");
  await p.selectOption("#avatar", "Sham");
  await p.click("#start");
  await p.waitForTimeout(1200);
  await p.click("#full");
  await p.waitForTimeout(9500);
  console.log(
    await p.locator("#fpsOut").innerText(),
    await p.locator("#status").innerText(),
  );
  await p.waitForSelector('#records:text("1 trials")');
  for (const id of ["save", "zip"]) {
    const promise = p.waitForEvent("download");
    await p.click("#" + id);
    await (
      await promise
    ).saveAs("/tmp/" + id + (id === "zip" ? ".zip" : ".csv"));
  }
  await p.click("#erase");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
    true,
  );
  await p.click("#start");
  await p.waitForTimeout(500);
  await p.keyboard.press("Escape");
  assert.match(await p.innerText("#records"), /1 trials/);
  await p.click("#erase");
  await p.selectOption("#protocol", "Block");
  await p.fill("#countdown", "1");
  await p.evaluate(() => {
    const rest = document.querySelector("#rest");
    rest.value = 0;
    rest.dispatchEvent(new Event("change"));
    for (let i = 0; i < 4; i++)
      document.querySelector("#list li:last-child button:last-child").click();
  });
  await p.click("#start");
  await p.waitForSelector('#clock:text("…")');
  await p.waitForSelector('#records:text("2 trials")', { timeout: 30000 });
  assert.equal(await p.isDisabled("#start"), false);
  await p.click("#erase");
  await p.goto(url + "?analysis");
  await p.setInputFiles("#load", ["/tmp/save.csv", "/tmp/zip.zip"]);
  await p.waitForSelector("#compare");
  console.log(await p.innerText("#results"));
  assert.match(await p.innerText("#results"), /lag 0\.5/);
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await p.goto(url + "?remote");
  await p.click("#on");
  await p.waitForSelector('#status:text("⚠")');
  await p.goto(url + "?room");
  await p.selectOption("#source", "Remote");
  await p.waitForSelector("#qr:visible");
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await browser.close();
}
