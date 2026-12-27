import { chromium } from "playwright";
import assert from "node:assert/strict";
import { dummy } from "../pose.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--allow-loopback-in-peer-connection",
    "--use-fake-device-for-media-stream",
  ],
});
const base = "http://127.0.0.1:8111/visual-motion-lab/";
import { build } from "esbuild";
const mock = !process.env.REAL_RTC;
const sockets = new Map();
const bundle = await build({
  entryPoints: ["app.js"],
  bundle: true,
  write: false,
  alias: { peerjs: "./tests/mock-peer.js" },
});
async function page() {
  const p = await browser.newPage({ permissions: ["camera"] });
  p.setDefaultTimeout(12000);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", console.error);
  if (mock)
    await p.route("**/lab.js", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        body: bundle.outputFiles[0].text,
      }),
    );
  await p.addInitScript(() => {
    const RTC = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends RTC {
      constructor(opts) {
        super({ ...opts, iceServers: [] });
        this.onicecandidateerror = (e) => console.log(e.errorText);
      }
    };
  });
  p.on("console", (m) => console.log(m.text().slice(0, 90)));
  await p.route("**/id?*", (r) => r.fulfill({ body: crypto.randomUUID() }));
  await p.route("**/vision_bundle.mjs", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body:
        "export const FilesetResolver={forVisionTasks(){}}, PoseLandmarker={createFromOptions(){return {close(){},detectForVideo(){return {landmarks:[" +
        JSON.stringify(dummy(2)) +
        "],worldLandmarks:[]}}}}}",
    }),
  );
  await p.routeWebSocket(/peerjs/, (ws) => {
    const id = new URL(ws.url()).searchParams.get("id");
    console.log("socket", id);
    sockets.set(id, ws);
    ws.onMessage((msg) => {
      const m = JSON.parse(msg);
      console.log(m.type);
      if (m.dst) sockets.get(m.dst)?.send(JSON.stringify({ ...m, src: id }));
    });
    ws.send('{"type":"OPEN"}');
  });
  return p;
}
try {
  const pc = await page(),
    mobile = await page();
  if (mock)
    for (const [a, b] of [
      [pc, mobile],
      [mobile, pc],
    ])
      await a.exposeFunction("relay", (m) =>
        b
          .evaluate((msg) => {
            window.deliver?.(msg);
          }, m)
          .catch(() => {}),
      );
  await pc.goto(base + "?room");
  await pc.selectOption("#source", "Remote");
  await pc.waitForFunction(() => document.querySelector("#qr").width !== 300);
  await pc.addScriptTag({ path: "node_modules/jsqr/dist/jsQR.js" });
  const decoded = await pc.evaluate(() => {
    const q = document.querySelector("#qr");
    return window.jsQR(
      q.getContext("2d").getImageData(0, 0, q.width, q.height).data,
      q.width,
      q.height,
    ).data;
  });
  assert.ok(decoded.startsWith(base + "?remote#"));
  await mobile.goto(decoded);
  await mobile.click("#on");
  await mobile.waitForTimeout(3000);
  console.log(
    await pc.innerText("#network"),
    await mobile.innerText("#network"),
    await mobile.innerText("#status"),
  );
  await pc.waitForSelector('#network:text("RTT")');
  await pc.waitForSelector('#status:text("✓")');
  console.log(await pc.innerText("#network"), await pc.innerText("#status"));
  await mobile.click("#unlink");
  await pc.waitForSelector('#network:text("Disconnected")');
  await mobile.click("#pair");
  await pc.waitForSelector('#network:text("RTT")');
  await mobile.goto(base + "?remote#wrong");
  await mobile.click("#pair");
  assert.match(await mobile.innerText("#network"), /Expired/);
  console.log("PASS");
} finally {
  await browser.close();
}
