import { rad, wave } from "./motion.js";
export const now = () => performance.timeOrigin + performance.now();
export const edges = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 29],
  [29, 31],
  [28, 30],
  [30, 32],
];
export function dummy(angle, side = true) {
  const a = angle * rad;
  return Array.from({ length: 33 }, (_, i) => {
    const y =
      i < 11
        ? 370
        : i < 13
          ? 305
          : i < 15
            ? 235
            : i < 23
              ? 185
              : i < 25
                ? 170
                : i < 27
                  ? 85
                  : i < 29
                    ? 0
                    : -10;
    const lateral = (i % 2 ? 1 : -1) * (i < 11 ? 12 : i < 23 ? 41 : 23);
    const x = (side ? 0.18 : 1) * lateral + (i >= 31 ? 31 : i >= 29 ? -10 : 0);
    return {
      x: (320 + x + y * Math.sin(a)) / 640,
      y: (440 - y * Math.cos(a)) / 480,
      z: side ? lateral / 640 : 0,
      visibility: 1,
      presence: 1,
    };
  });
}
export function simulate(c, t, r) {
  return dummy(
    c.response * wave(c, t - c.lag, c.shift) +
      c.noise * (2 * r() - 1) +
      t * c.trend,
    c.view === "Side",
  );
}
export function measure(points, w, h, c, base = {}) {
  if (!points?.length) return { valid: false, confidence: 0 };
  let confidence = 1;
  function center(i) {
    let pair = points.slice(i, i + 2);
    const score = (p) => Math.min(p.visibility ?? 1, p.presence ?? 1);
    if (c.view === "Side")
      pair = pair.filter(
        (p) => score(p) >= Math.max(...pair.map(score)) - 0.15,
      );
    confidence = Math.min(confidence, ...pair.map(score));
    return ["x", "y"].map(
      (k, j) =>
        (pair.reduce((s, p) => s + p[k], 0) / pair.length) * (j ? h : w),
    );
  }
  const head = center(7),
    shoulder = center(11),
    hip = center(23),
    ankle = center(27),
    a = c.vertical * rad;
  const horizontal = (p) =>
    c.sign *
    (p[0] * Math.cos(a) + p[1] * Math.sin(a)) *
    (c.planar && c.cm ? c.cm / c.pixels : 1);
  const tilt = (p, q) =>
    c.sign * (Math.atan2(p[0] - q[0], q[1] - p[1]) / rad - c.vertical);
  const raw = {
    head: horizontal(head),
    shoulder: horizontal(shoulder),
    hip: horizontal(hip),
    trunk: (horizontal(shoulder) + horizontal(hip)) / 2,
    headFoot: horizontal(head) - horizontal(ankle),
    hipFoot: horizontal(hip) - horizontal(ankle),
    bodyAngle: tilt(head, ankle),
    trunkAngle: tilt(shoulder, hip),
  };
  const result = { confidence, valid: confidence >= c.threshold, raw };
  for (const k in raw)
    result[k] = result.valid ? raw[k] - (base[k] ?? 0) : null;
  return result;
}
export async function camera(video, id, facing) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: id
      ? { deviceId: { exact: id } }
      : { facingMode: facing, width: { ideal: 640 } },
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}
export async function detector(model) {
  const base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
  const { FilesetResolver, PoseLandmarker } = await import(
    base + "/vision_bundle.mjs"
  );
  return PoseLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(base + "/wasm"),
    {
      runningMode: "VIDEO",
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_" +
          model +
          "/float16/1/pose_landmarker_" +
          model +
          ".task",
      },
    },
  );
}
