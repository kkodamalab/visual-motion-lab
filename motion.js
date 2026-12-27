export const rad = Math.PI / 180;
export function rng(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function wave(c, t, phase = 0) {
  const a = (c.phase + phase) * rad + 2 * Math.PI * t * c.hz;
  const s = Math.sin(a);
  if (
    c.direction === "Static" ||
    c.scene === "Static" ||
    c.pattern === "Static"
  )
    return 0;
  switch (c.pattern) {
    case "Triangle":
      return (2 / Math.PI) * Math.asin(s);
    case "Constant":
      return (
        (2 / Math.PI) *
        Math.asin(
          Math.sin(
            (c.phase + phase) * rad + (t * c.speed * Math.PI) / (2 * c.amp),
          ),
        )
      );
    case "Multi":
      return 0.6 * s + 0.4 * Math.sin(2 * a);
    case "Random": {
      let r = rng(c.seed),
        v = 0;
      for (let i = 0; i < 8; i++)
        v += Math.sin(a * (0.25 + r() * 1.75) + r() * 6.28) / 8;
      return v;
    }
    default:
      return s;
  }
}
export function stimulus(c, t) {
  return {
    t,
    x: c.amp * wave(c, t),
    velocity: (c.amp * (wave(c, t + 0.0001) - wave(c, t - 0.0001))) / 0.0002,
    phase: c.pattern === "Sine" ? (360 * t * c.hz + c.phase) % 360 : null,
  };
}
export function render(canvas, c, x) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext("2d"),
    f = w / (2 * Math.tan((c.fov * rad) / 2)),
    r = rng(c.seed);
  g.save();
  g.fillStyle = c.bg;
  g.fillRect(0, 0, w, h);
  g.translate(w / 2, h / 2);
  let dx = c.direction === "ML" ? x : 0,
    dy = c.direction === "Vertical" ? -x : 0,
    dz = c.direction === "AP" ? x : 0;
  if (c.direction === "Roll") g.rotate(x * rad);
  function project(X, Y, Z) {
    return [(f * (X + dx)) / (Z - dz), (f * (Y + dy)) / (Z - dz)];
  }
  g.globalAlpha = c.contrast;
  g.fillStyle = g.strokeStyle = c.color;
  if (c.scene === "Dots") {
    g.beginPath();
    for (let i = 0; i < c.count; i++) {
      const z = 2 + r() * (c.depth - 2),
        [u, v] = project(
          (((r() - 0.5) * w * z) / f) * 1.5,
          (((r() - 0.5) * h * z) / f) * 1.5,
          z,
        );
      g.moveTo(u + c.size, v);
      g.arc(u, v, c.size, 0, Math.PI * 2);
    }
    g.fill();
  } else if (c.scene !== "Static") {
    const d = c.depth;
    function path(points, fill) {
      g.beginPath();
      for (const p of points) g.lineTo(...project(...p));
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      } else g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const side = (a, z) =>
        [
          [a, 3, z],
          [5, a * 0.6, z],
          [-a, -3, z],
          [-5, -a * 0.6, z],
        ][i];
      if (c.scene === "Room")
        path(
          [side(-5, 1.6), side(5, 1.6), side(5, d), side(-5, d)],
          ["#344457", "#1e3043", "#142434", "#1e3043"][i],
        );
      for (let j = -5; j <= 5; j++) path([side(j, 1.6), side(j, d)]);
      for (let z = 2; z <= d; z++) path([side(-5, z), side(5, z)]);
      path([side(-5, d), side(5, d)]);
    }
  }
  g.restore();
  return g;
}
