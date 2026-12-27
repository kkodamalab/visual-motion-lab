import { chromium } from "playwright";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { parse } from "../files.js";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-precise-memory-info"],
});
try {
  const p = await browser.newPage();
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:8111/visual-motion-lab/?room");
  await p.fill("#duration", "300");
  await p.fill("#countdown", "0");
  await p.selectOption("#avatar", "Real");
  await p.click("#start");
  const memory = () =>
    p.evaluate(() => performance.memory.usedJSHeapSize / 1e6);
  for (let i = 0; i < 5; i++) {
    await p.waitForTimeout(60000);
    console.log(await memory(), await p.innerText("#fpsOut"));
  }
  await p.waitForSelector('#records:text("1 trials")');
  const promise = p.waitForEvent("download");
  await p.click("#zip");
  const zip = unzipSync(readFileSync(await (await promise).path()));
  const rows = (name) => parse(strFromU8(zip["1/" + name + ".csv"]));
  const frames = rows("stimulus_timeseries");
  console.log(
    "FPS",
    frames.length / 300,
    "pose",
    rows("body_sway").length / 300,
    ">50ms",
    frames.filter((r) => r.dt > 50).length,
    "max",
    Math.max(...frames.map((r) => r.dt)),
    Object.keys(zip).length,
  );
  assert.equal(Object.keys(zip).length, 8);
  await p.click("#erase");
  await (
    await p.context().newCDPSession(p)
  ).send("HeapProfiler.collectGarbage");
  console.log("released", await memory());
} finally {
  await browser.close();
}
