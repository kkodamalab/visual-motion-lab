import { mean, sd, filter } from "./stats.js";
import { c } from "./controls.js";
export function plot(el, lines, split = false) {
  const w = (el.width = 1000),
    h = (el.height = split ? 150 * lines.length : 230),
    g = el.getContext("2d");
  g.fillStyle = "#101923";
  g.fillRect(0, 0, w, h);
  g.font = "17px monospace";
  const shared = !split && lines.length > 1;
  const bound = shared
    ? lines.reduce(
        (m, l) =>
          l.a.reduce(
            (v, z) => (Number.isFinite(z) ? Math.max(v, Math.abs(z)) : v),
            m,
          ),
        1,
      )
    : 0;
  lines.forEach(({ a, label, color, axis, domain }, i) => {
    let b = a.filter(Number.isFinite);
    if (!b.length) return;
    let min = shared ? -bound : Math.min(...b),
      max = shared ? bound : Math.max(...b),
      range = max - min || 1;
    const dy = split ? 150 * i : 0,
      height = split ? 150 : h;
    g.strokeStyle = color;
    g.fillStyle = color;
    g.fillText(
      label + " " + min.toFixed(2) + "…" + max.toFixed(2),
      split ? 12 : 12 + i * 245,
      dy + 21,
    );
    if (domain) {
      g.fillStyle = "#a8b8c9";
      for (let j = 0; j <= 4; j++) {
        g.fillText(
          (domain[0] + ((domain[1] - domain[0]) * j) / 4).toFixed(2),
          12 + 228 * j,
          h - 5,
        );
      }
    }
    g.beginPath();
    g.lineWidth = 2;
    let move = true;
    a.forEach((v, k) => {
      if (!Number.isFinite(v)) {
        move = true;
        return;
      }
      let x = 12 + 976 * (axis ? axis[k] : k / (a.length - 1 || 1)),
        y = dy + height - 27 - ((v - min) / range) * (height - 65);
      if (move) g.moveTo(x, y);
      else g.lineTo(x, y);
      move = false;
    });
    g.stroke();
  });
}
export function chart(el, rows) {
  if (!rows.length) return;
  const z = c.display === "Z";
  const keys = [
    "x",
    c.display === "Raw" ? "rawTarget" : "y",
    "angle",
    ...(c.showV ? ["velocity"] : []),
  ];
  const lines = keys.map((k, i) => {
    let a = rows.map((r) => r[k]),
      b = a.filter(Number.isFinite),
      m = mean(b),
      s = sd(b) || 1;
    if (z) a = a.map((v) => (Number.isFinite(v) ? (v - m) / s : null));
    if (c.display === "Filtered") a = filter(a, 2);
    return {
      a,
      label: k + (z ? " Z" : ""),
      color: [c.blue, c.green, c.purple, "#ffaa44"][i],
    };
  });
  plot(el, lines, c.separate || !z);
  const g = el.getContext("2d");
  g.fillStyle = "#bcd";
  g.fillText(rows[0].t.toFixed(2) + " s", 12, el.height - 6);
  g.fillText(rows.at(-1).t.toFixed(2) + " s", 865, el.height - 6);
}
export const format = (o) =>
  Object.entries(o)
    .filter(([, v]) => Number.isFinite(v))
    .map(([k, v]) => k + " " + Number(v.toFixed(4)))
    .join("  ·  ");
