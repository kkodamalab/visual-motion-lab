import FFT from "fft.js";
import { mean, sd, basic, filter } from "./stats.js";
const tau = 2 * Math.PI;
export function fit(a, f) {
  let s = 0,
    c = 0,
    ss = 0,
    sc = 0,
    cc = 0,
    ys = 0,
    yc = 0,
    n = a.length,
    m = mean(a);
  for (let i = 0; i < n; i++) {
    const u = Math.sin((tau * f * i) / 30),
      v = Math.cos((tau * f * i) / 30);
    s += u;
    c += v;
    ss += u * u;
    cc += v * v;
    sc += u * v;
    ys += (a[i] - m) * u;
    yc += (a[i] - m) * v;
  }
  ss -= (s * s) / n;
  cc -= (c * c) / n;
  sc -= (s * c) / n;
  const d = ss * cc - sc * sc,
    A = (ys * cc - yc * sc) / d,
    B = (yc * ss - ys * sc) / d;
  return { amp: Math.hypot(A, B), phase: Math.atan2(B, A) };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function frequency(x, y, hz) {
  if (
    x.length < 60 / hz - 2 ||
    !x.every(Number.isFinite) ||
    !y.every(Number.isFinite)
  )
    return {};
  const a = fit(x, hz),
    b = fit(y, hz);
  if (a.amp < 1e-8 || b.amp < 1e-8) return {};
  const phases = [],
    size = Math.round(30 / hz);
  for (let i = 0; i + size <= x.length; i += size) {
    const p = fit(x.slice(i, i + size), hz),
      q = fit(y.slice(i, i + size), hz);
    if (Math.min(p.amp, q.amp) > 1e-8) phases.push(wrap(p.phase - q.phase));
  }
  const u = mean(phases.map(Math.cos)),
    v = mean(phases.map(Math.sin));
  return {
    amplitude: b.amp,
    gain: b.amp / a.amp,
    phase: (wrap(a.phase - b.phase) * 360) / tau,
    phases: phases.map((p) => (p * 360) / tau),
    circular: (Math.atan2(v, u) * 360) / tau,
    PLV: phases.length >= 3 ? Math.hypot(u, v) : undefined,
  };
}
export function spectrum(x, y, hz) {
  if (!x.every(Number.isFinite) || !y.every(Number.isFinite) || x.length < 32)
    return {};
  const length = Math.round(60 / hz),
    step = Math.floor(length / 2),
    n = 2 ** Math.ceil(Math.log2(Math.max(length, y.length)));
  const fft = new FFT(n);
  function transform(data) {
    const m = mean(data),
      buf = new Float64Array(n),
      out = fft.createComplexArray();
    data.forEach(
      (v, i) =>
        (buf[i] = (v - m) * (0.5 - 0.5 * Math.cos((tau * i) / data.length))),
    );
    fft.realTransform(out, buf);
    return out;
  }
  let bins = Array.from({ length: n / 2 }, (_, i) => ({
    f: (i * 30) / n,
    xx: 0,
    yy: 0,
    re: 0,
    im: 0,
  }));
  const full = transform(y);
  let segments = 0;
  for (let i = 0; i + length <= y.length; i += step) {
    segments++;
    const a = transform(x.slice(i, i + length)),
      b = transform(y.slice(i, i + length));
    bins.forEach((p, k) => {
      let j = 2 * k;
      p.xx += a[j] ** 2 + a[j + 1] ** 2;
      p.yy += b[j] ** 2 + b[j + 1] ** 2;
      p.re += a[j] * b[j] + a[j + 1] * b[j + 1];
      p.im += a[j] * b[j + 1] - a[j + 1] * b[j];
    });
  }
  const spectrum = bins.map(({ f, xx, yy, re, im }, i) => {
    const power = full[i * 2] ** 2 + full[i * 2 + 1] ** 2;
    return {
      f,
      amplitude: ((i ? 4 : 2) * Math.sqrt(power)) / y.length,
      PSD: ((i ? 2 : 1) * power) / (30 * y.length * 0.375),
      msc:
        segments >= 3 && xx * yy > 1e-15
          ? (re * re + im * im) / (xx * yy)
          : undefined,
    };
  });
  return {
    spectrum,
    segments,
    windowSamples: length,
    step,
    coherence: spectrum[Math.round((hz * n) / 30)]?.msc,
  };
}
export function recurrence(x, y, c) {
  if (!x.every(Number.isFinite) || !y.every(Number.isFinite)) return {};
  const stride = Math.ceil(x.length / 600) || 1;
  function reduce(a) {
    const b = [];
    for (let i = 0; i + stride <= a.length; i += stride)
      b.push(mean(a.slice(i, i + stride)));
    const m = mean(b),
      s = sd(b);
    return c.standard ? b.map((v) => (v - m) / s) : b;
  }
  x = reduce(x);
  y = reduce(y);
  const n = x.length - (c.dim - 1) * c.tau;
  if (n < 3 || !x.every(Number.isFinite) || !y.every(Number.isFinite))
    return {};
  const dist = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      let d = 0;
      for (let k = 0; k < c.dim; k++) {
        let z = Math.abs(x[i + k * c.tau] - y[j + k * c.tau]);
        d = c.metric === "Max" ? Math.max(d, z) : d + z * z;
      }
      dist[i * n + j] = c.metric === "Max" ? d : Math.sqrt(d);
    }
  const radius = c.fixedRR
    ? dist.slice().sort()[Math.floor(((n * n - 1) * c.rr) / 100)]
    : c.radius;
  const plot = Uint8Array.from(dist, (v) => +(v <= radius));
  let hits = 0,
    diag = 0,
    lines = 0,
    max = 0,
    vert = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const z = i * n + j;
      if (!plot[z]) continue;
      hits++;
      if (!i || !j || !plot[z - n - 1]) {
        let l = 1;
        while (i + l < n && j + l < n && plot[z + l * (n + 1)]) l++;
        if (l >= c.minD) {
          diag += l;
          lines++;
          max = Math.max(max, l);
        }
      }
      if (!i || !plot[z - n]) {
        let l = 1;
        while (i + l < n && plot[z + l * n]) l++;
        if (l >= c.minV) vert += l;
      }
    }
  return {
    plot,
    stride,
    radius,
    RR: hits / (n * n),
    DET: hits ? diag / hits : null,
    LAM: hits ? vert / hits : null,
    Lmean: lines ? diag / lines : null,
    Lmax: max,
  };
}
export function analyze(rows, c) {
  let data = rows.map((r) => ({ ...r }));
  for (const k of new Set([c.first, c.second])) {
    let a = data.map((r) => r[k]);
    if (c.outlier) {
      const b = a.filter(Number.isFinite),
        m = mean(b),
        s = sd(b);
      a = a.map((v) => (Math.abs(v - m) > c.outlier * s ? null : v));
    }
    if (c.detrend && a.every(Number.isFinite)) {
      const m = mean(a),
        mid = (a.length - 1) / 2,
        b =
          c.detrend === "Linear"
            ? (a.reduce((s, v, i) => s + (i - mid) * v, 0) * 12) /
              (a.length * (a.length ** 2 - 1))
            : 0;
      if (c.detrend !== "Off") a = a.map((v, i) => v - m - b * (i - mid));
    }
    if (c.low) a = filter(a, c.low, true);
    if (c.high) {
      const trend = filter(a, c.high, true);
      a = a.map((v, i) => (v == null ? null : v - trend[i]));
    }
    data.forEach((r, i) => (r[k] = a[i]));
  }
  while (
    data.length &&
    (!Number.isFinite(data.at(-1)[c.first]) ||
      !Number.isFinite(data.at(-1)[c.second]))
  )
    data.pop();
  const x = data.map((r) => r[c.first]),
    y = data.map((r) => r[c.second]);
  return {
    ...basic(data, c),
    ...frequency(x, y, c.hz),
    ...spectrum(x, y, c.hz),
    ...recurrence(x, y, c),
  };
}
