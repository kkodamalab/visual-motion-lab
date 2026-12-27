import Peer from "peerjs";
import QR from "qrcode";
import { now } from "./pose.js";
export function clock(a, b, c, d) {
  return { rtt: d - a - (c - b), offset: (b - a + c - d) / 2 };
}
export function link(phone, status, qr, receive, event) {
  const [id, key, expiry] = phone
    ? location.hash.slice(1).split("/")
    : [crypto.randomUUID(), crypto.randomUUID(), Date.now() + 600000];
  if (!key || !(+expiry > Date.now())) throw Error("Expired / QRを再発行");
  const peer = new Peer(phone ? undefined : id, {
    config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] },
  });
  let active,
    timer,
    retry,
    closed = false,
    accepted = false,
    samples = [],
    last = 0,
    lost = 0,
    count = 0;
  const fail = (e) =>
    status("⚠ " + e + " · 同一 Wi-Fi / Same Wi-Fi · NAT? No TURN → USB");
  function ping() {
    if (active?.open) active.send({ ping: now() });
  }
  function attach(ch) {
    const timeout = setTimeout(() => {
      if (!ch.open) {
        fail("Timeout");
        ch.close();
      }
    }, 15000);
    ch.on("error", (e) => fail(e.message));
    ch.on("open", () => {
      clearTimeout(timeout);
      if (
        active ||
        (!phone &&
          (ch.metadata?.key !== key ||
            Date.now() > expiry ||
            !confirm("Allow / 接続許可? " + ch.peer.slice(0, 8))))
      ) {
        ch.close();
        return;
      }
      active = ch;
      last = lost = count = 0;
      samples = [];
      event("connected");
      status("Connected · " + peer.id.slice(0, 8));
      if (!phone) {
        ch.send({ approved: true });
        clearInterval(timer);
        timer = setInterval(ping, 3000);
        for (let i = 0; i < 8; i++) setTimeout(ping, 200 * i);
      }
    });
    ch.on("data", (m) => {
      if (active !== ch) return;
      const d = now();
      if (phone) {
        if (m.approved) accepted = true;
        if (m.ping) ch.send({ a: m.ping, b: d, c: now() });
        if (m.stats) status("Sending · RTT " + m.stats.rtt.toFixed(1) + " ms");
        return;
      }
      if (m.a) {
        samples.push(clock(m.a, m.b, m.c, d));
        samples = samples.slice(-12);
        return;
      }
      if (
        !Number.isFinite(m.w) ||
        !Number.isFinite(m.h) ||
        m.w <= 0 ||
        m.h <= 0 ||
        !samples.length ||
        !m.frame ||
        !Number.isFinite(m.capture) ||
        !Array.isArray(m.points) ||
        ![0, 33].includes(m.points.length) ||
        !m.points.every((p) => p && [p.x, p.y, p.z].every(Number.isFinite))
      )
        return;
      const { rtt, offset } = samples.reduce((a, b) => (a.rtt < b.rtt ? a : b));
      const jitter =
        Math.max(...samples.map((s) => s.rtt)) -
        Math.min(...samples.map((s) => s.rtt));
      if (last) lost += Math.max(0, m.frame - last - 1);
      last = m.frame;
      count++;
      if (count % 15 === 1) {
        ch.send({ stats: { rtt } });
        status(
          "RTT " +
            rtt.toFixed(1) +
            " ms · Δ " +
            jitter.toFixed(1) +
            (rtt > 100 || jitter > 25 ? " ⚠ phase / 位相注意" : ""),
        );
      }
      receive({
        ...m,
        rtt,
        offset,
        jitter,
        loss: lost / (count + lost),
        received: d,
        latency: d - m.sent + offset,
        pcCapture: m.capture - offset,
        pcInference: m.inference - offset,
      });
    });
    ch.on("close", () => {
      clearTimeout(timeout);
      if (active !== ch) return;
      active = null;
      accepted = false;
      event("disconnect");
      fail("Disconnected");
      if (phone && !closed && Date.now() < expiry)
        retry = setTimeout(connect, 2500);
    });
  }
  function connect() {
    status("ID " + peer.id.slice(0, 8) + " · waiting / 確認待ち");
    attach(peer.connect(id, { metadata: { key }, reliable: true }));
  }
  peer.on("error", (e) => fail(e.type));
  peer.on("disconnected", () => {
    if (!closed && !peer.destroyed) peer.reconnect();
  });
  peer.on("connection", (ch) => (phone ? ch.close() : attach(ch)));
  peer.on("open", () => {
    if (phone) connect();
    else {
      status("QR · 10 min");
      QR.toCanvas(
        qr,
        location.href.split("#")[0].split("?")[0] +
          "?remote#" +
          [id, key, expiry].join("/"),
      );
    }
  });
  return {
    send: (m) => {
      if (accepted && active?.open) active.send({ ...m, sent: now() });
    },
    close() {
      closed = true;
      clearTimeout(retry);
      clearInterval(timer);
      peer.destroy();
    },
  };
}
