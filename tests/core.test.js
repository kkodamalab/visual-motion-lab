import test from "node:test";
import assert from "node:assert/strict";
import { wave, stimulus, rng } from "../motion.js";
export const c = {
  hz: 0.2,
  amp: 1,
  phase: 0,
  pattern: "Sine",
  direction: "AP",
};
test("sine quarter cycle", () => assert.equal(stimulus(c, 1.25).x, 1));
test("phase", () => assert.equal(wave({ ...c, phase: 90 }, 0), 1));
test("velocity", () =>
  assert.ok(Math.abs(stimulus(c, 0).velocity - 2 * Math.PI * 0.2) < 1e-6));
test("seed", () => assert.equal(rng(1)(), rng(1)()));
import { dummy, measure } from "../pose.js";
Object.assign(c, { vertical: 0, sign: 1, threshold: 0.5 });
const body = (a, b) => measure(dummy(a), 640, 480, c, b);
test("whole and trunk tilt", () => {
  for (const k of ["bodyAngle", "trunkAngle"])
    assert.ok(Math.abs(body(4)[k] - 4) < 1e-6);
});
test("reference", () => assert.equal(body(4, body(4).raw).head, 0));
test("sign", () =>
  assert.equal(
    measure(dummy(4), 640, 480, { ...c, sign: -1 }).head,
    -body(4).head,
  ));
test("confidence", () => {
  let p = dummy(0);
  p[7].visibility = 0.1;
  assert.equal(measure(p, 640, 480, c).valid, false);
});
import { avatar } from "../avatar.js";
const history = [0, 0.5, 1].map((t) => ({
  ...body(t),
  t,
  w: 640,
  h: 480,
  points: dummy(t),
}));
const av = (avatarMode, gain = 1) =>
  avatar({ ...c, avatar: avatarMode, gain, delay: 500 }, 1, history);
test("none", () => assert.equal(av("None"), undefined));
test("real and unity", () => assert.deepEqual(av("Real"), av("Amplified")));
test("delay ms", () => assert.equal(av("Delayed").delay, 500));
test("amplified", () =>
  assert.equal(av("Amplified", 2).angle, av("Real").angle * 2));
test("sham independent", () => {
  const s = {
    ...c,
    avatar: "Sham",
    tilt: 3,
    sync: 1,
    polarity: 1,
    follow: 0,
    offset: 0,
    wobble: 0,
    shamSeed: 0,
  };
  assert.equal(avatar(s, 1.25, []).angle, 3);
  assert.deepEqual(avatar(s, 1, []), avatar(s, 1, history));
});
import { sample, sd, rms, filter, correlation, shuffle } from "../stats.js";
import { csv, parse } from "../files.js";
test("linear and gap", () => {
  let s = sample(
    [
      { t: 0, x: 1 },
      { t: 0.1, x: 2 },
      { t: 2, x: 5 },
    ],
    ["x"],
  );
  assert.equal(s(0.05).x, 1.5);
  assert.equal(s(1).x, undefined);
});
test("SD RMS", () => {
  assert.equal(sd([2, 4]), 1);
  assert.equal(rms([2, 2]), 2);
});
test("filter resets", () => assert.equal(filter([0, null, 2], 1)[2], 2));
test("shuffle repeatable", () =>
  assert.deepEqual(shuffle([1, 2, 3], rng(5)), shuffle([1, 2, 3], rng(5))));
test("csv", () =>
  assert.deepEqual(parse(csv([{ x: -1, y: "a,b" }])), [{ x: -1, y: "a,b" }]));
const x = Array.from({ length: 1800 }, (_, i) => wave(c, i / 30)),
  y = x.map((_, i) => 0.5 * wave(c, i / 30 - 0.5));
test("lag", () => assert.equal(correlation(x, y, 30, 2).lag, 0.5));
import { frequency, spectrum, recurrence } from "../analysis.js";
const freq = frequency(x, y, 0.2),
  spec = spectrum(x, y, 0.2);
test("gain", () => assert.ok(Math.abs(freq.gain - 0.5) < 1e-6));
test("phase", () => assert.ok(Math.abs(freq.phase - 36) < 1e-5));
test("PLV", () => assert.ok(freq.PLV > 0.99999));
test("coherence", () => assert.ok(spec.coherence > 0.999));
test("PSD", () =>
  assert.ok(
    Math.abs(
      (spec.spectrum.reduce((s, p) => s + p.PSD, 0) * 30) / 2048 - 0.125,
    ) < 0.001,
  ));
test("CRQA", () => {
  const r = recurrence([0, 1, 2], [0, 1, 2], {
    dim: 1,
    tau: 1,
    radius: 0,
    minD: 2,
    minV: 2,
  });
  assert.equal(r.RR, 1 / 3);
  assert.equal(r.DET, 1);
  assert.equal(r.LAM, 0);
});
import { clock } from "../remote.js";
import { sync } from "../stats.js";
import { archive } from "../files.js";
import { unzipSync, strFromU8 } from "fflate";
test("RTT and offset", () =>
  assert.deepEqual(clock(0, 110, 112, 22), { offset: 100, rtt: 20 }));
test("no pose for empty frame", () =>
  assert.equal(measure([], 640, 480, c).valid, false));
test("Sham records separate from body", () => {
  const trial = {
    c: { ...c, target: "head" },
    frames: [
      { t: 0, angle: 3, x: 1 },
      { t: 0.1, angle: 3, x: 1 },
    ],
    poses: [
      { t: 0, head: 8 },
      { t: 0.1, head: 8 },
    ],
    events: [],
    start: 0,
  };
  assert.equal(sync(trial)[1].y, 8);
  const zip = unzipSync(archive([trial]));
  assert.equal(Object.keys(zip).length, 8);
  assert.equal(parse(strFromU8(zip["1/avatar_sway.csv"]))[0].angle, 3);
  assert.deepEqual(JSON.parse(strFromU8(zip["1/metadata.json"])).c, trial.c);
});
