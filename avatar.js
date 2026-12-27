import { dummy, edges } from "./pose.js";
import { wave, rad } from "./motion.js";
export function avatar(c, t, history, reference) {
  const mode = c.avatar;
  if (mode === "None") return;
  if (mode === "Sham") {
    const angle =
      c.tilt * c.sync * c.polarity * wave(c, t - c.follow / 1000, c.offset) +
      c.wobble * Math.sin(t * 4.17 + c.shamSeed);
    return {
      angle,
      points: dummy(angle, c.direction === "AP"),
      w: 640,
      h: 480,
      delay: 0,
    };
  }
  const target = t - (mode === "Delayed" ? c.delay / 1000 : 0);
  const p = history.findLast((p) => p.t <= target + 1e-6);
  if (!p?.valid || target - p.t > 0.25) return;
  let gain = mode === "Amplified" ? c.gain : 1;
  const ref = reference || history.find((p) => p.valid)?.points;
  if (!ref) return;
  return {
    angle: p.bodyAngle * gain,
    w: p.w,
    h: p.h,
    delay: (t - p.t) * 1000,
    points: p.points.map((v, i) =>
      Object.fromEntries(
        ["x", "y", "z"].map((k) => [k, ref[i][k] + gain * (v[k] - ref[i][k])]),
      ),
    ),
  };
}
export function draw(g, p, c) {
  if (!p) return;
  const { width: w, height: h } = g.canvas;
  g.save();
  const a = c.yaw * rad;
  const pts = p.points.map((q) => [
    (q.x - 0.5) * p.w * Math.cos(a) + q.z * p.w * Math.sin(a),
    q.y * p.h,
  ]);
  if (c.fixed) {
    const foot = pts[27].map((v, i) => (v + pts[28][i]) / 2);
    for (const q of pts) {
      q[0] -= foot[0];
      q[1] -= foot[1] - 0.92 * p.h;
    }
  }
  g.translate((w * c.left) / 100, (h * c.top) / 100);
  const s = (h * c.scale) / p.h;
  g.scale(c.mirror ? -s : s, s);
  g.globalAlpha = c.opacity;
  g.lineCap = "round";
  g.strokeStyle = g.fillStyle = c.ink;
  if (c.shadow) {
    g.shadowBlur = 15;
    g.shadowColor = "#000";
  }
  const thick = c.style === "Solid";
  g.lineWidth = (c.line / s) * (thick ? 3 : 1);
  for (const [i, j] of edges) {
    g.beginPath();
    g.moveTo(...pts[i]);
    g.lineTo(...pts[j]);
    g.stroke();
  }
  if (thick) {
    g.beginPath();
    for (const i of [11, 12, 24, 23]) g.lineTo(...pts[i]);
    g.fill();
  }
  g.beginPath();
  g.arc(...pts[0], p.h * 0.052, 0, 2 * Math.PI);
  g.fill();
  g.restore();
}
