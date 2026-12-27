import {
  $,
  tr,
  en,
  c,
  val,
  captureControls,
  experiment,
  graphs,
} from "./controls.js";
import { rng, render, stimulus } from "./motion.js";
import { measure, simulate, now, camera, detector, dummy } from "./pose.js";
import { avatar, draw } from "./avatar.js";
import { basic, mean, shuffle, sync } from "./stats.js";
import { frequency } from "./analysis.js";
import { archive, download, csv } from "./files.js";
import { chart, format } from "./chart.js";
import { link } from "./remote.js";
import { offline } from "./offline.js";
const root = $("root"),
  mode = location.search.slice(1),
  phone = mode === "remote";
document.documentElement.lang = en ? "en" : "ja";
$("lang").onclick = () => {
  localStorage.language = en ? "ja" : "en";
  location.reload();
};
const button = (id, name) => '<button id="' + id + '">' + name + "</button>";
const bars = (...items) => '<div class="bar">' + items.join("") + "</div>";
const safe = tr(
  "転倒に備え安全な場所で、必要に応じて付き添いを。めまい・ふらつき・気分不良時は直ちに停止。",
  "Clear a safe space. Use a spotter as needed. Stop immediately if dizzy, unsteady or unwell.",
);
if (!mode) {
  root.innerHTML =
    '<div class="home"><small>PERCEPTION　/　VISUAL–POSTURAL COUPLING</small><h1>Visual Motion Lab</h1></div><div class="cards">' +
    [
      [
        "classic.html",
        "Visual Motion Lab",
        tr(
          "従来版 · ドット刺激と3D探索",
          "Classic · dot motion and 3D exploration",
        ),
      ],
      [
        "?room",
        "Moving Room Experiment",
        tr("仮想の部屋・姿勢計測・アバター", "Room motion, pose and avatars"),
      ],
      [
        "?analysis",
        "Data Analysis",
        tr("記録の再解析と条件比較", "Review trials and compare conditions"),
      ],
      [
        "?remote",
        "Remote Camera",
        tr("スマートフォンで姿勢を送信", "Send pose from a phone"),
      ],
    ]
      .map(
        ([url, name, note], i) =>
          '<a class="card" href="' +
          url +
          '"><small>0' +
          (i + 1) +
          "　↗</small><h3>" +
          name +
          "</h3><p>" +
          note +
          "</p></a>",
      )
      .join("") +
    "</div>";
} else if (mode === "analysis") offline();
else setup();
function setup() {
  root.innerHTML =
    "<h1>" +
    (phone ? "Remote Camera" : "Moving Room Experiment") +
    '</h1><div class="layout"><div id="primary"></div><aside><section><output id="status"></output><div style="position:relative"><video muted playsinline></video><canvas id="skeleton" style="position:absolute;inset:0;background:none"></canvas></div><fieldset id="capture"></fieldset>' +
    bars(
      button("on", "Camera ON"),
      button("off", "OFF"),
      button("pair", phone ? "Connect" : "QR"),
      button("unlink", "Disconnect"),
    ) +
    '<output id="network"></output><canvas id="qr" hidden></canvas><p>' +
    tr(
      "送信は姿勢33点と時刻・機器情報のみ。同じWi-FiでIDを照合。",
      "Only pose, timestamps and camera metadata are sent. Match IDs on the same Wi-Fi.",
    ) +
    '</p></section><fieldset id="settings"></fieldset><div id="block"></div></aside></div>';
  captureControls(phone);
  if (phone) Object.assign(c, { threshold: 0.5, vertical: 0, sign: 1 });
  const video = document.querySelector("video"),
    sk = $("skeleton"),
    status = $("status");
  let epoch = 0,
    stream,
    model,
    peer,
    frame = 0,
    latest,
    base,
    reference,
    calibration,
    active,
    start,
    stage = "",
    queue = [],
    trials = [],
    order = [],
    index = 0,
    plan = [],
    history = [],
    rand,
    pending = [],
    next = 0,
    camFPS = 0,
    poseFPS = 0,
    images = 0,
    poses = 0,
    lastRate = now(),
    lastVideo = -1,
    lastPose = 0,
    paint = 0,
    lastChart = 0,
    lastStats = 0,
    previous,
    scene;
  function event(type, detail = "") {
    active?.events.push({ time: now(), type, detail });
  }
  function fail(e) {
    status.textContent = "⚠ " + e;
    event("error", String(e));
  }
  function clearBase() {
    base = reference = calibration = undefined;
    history = [];
    if ($("cal"))
      $("cal").textContent = tr(
        "未校正 · カメラ移動後は再校正",
        "Uncalibrated · repeat after moving camera",
      );
  }
  function receive(p) {
    if (!c.estimate) return;
    const time = p.pcCapture ?? p.capture;
    if (!base && !calibration && !phone && p.points?.length) {
      const first = measure(p.points, p.w, p.h, c);
      if (first.valid) {
        reference =
          c.source === "Simulation" ? dummy(0, c.view === "Side") : p.points;
        base = measure(reference, p.w, p.h, c).raw;
        if (active) {
          active.base = base;
          active.reference = reference;
          event("auto baseline");
        }
        $("cal").textContent = "Auto · 1";
      }
    }
    const body = measure(p.points, p.w, p.h, c, base);
    latest = {
      ...p,
      ...body,
      rawTarget: body.raw?.[c.target],
      t: (time - start) / 1000,
    };
    if (calibration && body.valid) calibration.push(latest);
    if (active && latest.t >= 0) {
      if (active.poses.at(-1)?.t >= latest.t) {
        event("out-of-order");
        return;
      }
      if (latest.rtt > 100 || latest.jitter > 25 || latest.loss > 0.05)
        active.networkWarning = true;
      active.poses.push(latest);
      history.push(latest);
      while (history.length > 1 && latest.t - history[0].t > 4) history.shift();
    }
    if (!phone && c.source === "Remote") {
      camFPS = p.cameraFPS;
      poseFPS = p.poseFPS;
    }
    if (c.preview && p.points?.length) {
      sk.width = p.w;
      sk.height = p.h;
      draw(sk.getContext("2d"), p, {
        left: 50,
        top: 0,
        yaw: 0,
        scale: 1,
        opacity: 1,
        line: 3,
        ink: "#bef476",
      });
    } else sk.width = sk.width;
  }
  function disconnect() {
    if (c.source === "Remote") latest = null;
    peer?.close();
    peer = null;
    $("qr").hidden = true;
    $("network").textContent = "Offline";
    event("disconnect");
  }
  $("unlink").onclick = disconnect;
  function pair() {
    disconnect();
    try {
      if (!phone) {
        clearBase();
        $("qr").hidden = false;
      }
      peer = link(
        phone,
        (s) => ($("network").textContent = s),
        $("qr"),
        (p) => {
          if (c.source === "Remote") receive(p);
        },
        event,
      );
    } catch (e) {
      $("network").textContent =
        tr("PCの新しいQRから開いてください ", "Scan a fresh PC QR ") +
        e.message;
    }
  }
  $("pair").onclick = pair;
  if (phone) {
    $("primary").innerHTML =
      "<p>" +
      tr(
        "PCのRemoteでQRを表示して読み取り、ID確認後にCamera ON。",
        "Scan the PC Remote QR, verify the ID and select Camera ON.",
      ) +
      "</p>";
    if (location.hash) pair();
  }
  function off() {
    epoch++;
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    stream = null;
    model?.close();
    model = null;
    sk.width = sk.width;
    camFPS = poseFPS = 0;
    latest = null;
    event("camera off");
    status.textContent = "OFF";
  }
  $("off").onclick = off;
  async function devices() {
    const options = (
      (await navigator.mediaDevices?.enumerateDevices()) || []
    ).filter((d) => d.kind === "videoinput");
    $("device").replaceChildren(
      new Option("Auto", ""),
      ...options.map(
        (d, i) => new Option(d.label || "Camera " + (i + 1), d.deviceId),
      ),
    );
    $("device").value = c.device;
  }
  async function on() {
    off();
    clearBase();
    if (!phone && ["Simulation", "Remote"].includes(c.source)) return;
    const attempt = epoch;
    try {
      status.textContent = "Camera …";
      const live = await camera(video, c.device, c.facing);
      if (epoch !== attempt) {
        live.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = live;
      preview();
      await devices();
      event("camera on");
      status.textContent = "MediaPipe …";
      const current = stream,
        m = await detector(c.model);
      if (epoch !== attempt || current !== stream) {
        m.close();
        return;
      }
      model = m;
      status.textContent = "Ready";
      lastVideo = -1;
    } catch (e) {
      fail(e);
    }
  }
  $("on").onclick = on;
  function preview() {
    video.hidden = !c.preview || !stream;
    sk.hidden = !c.preview;
    video.style.transform = sk.style.transform = c.flip ? "scaleX(-1)" : "";
    sk.style.position = video.hidden ? "relative" : "absolute";
    if (!c.preview) sk.width = sk.width;
  }
  $("capture").addEventListener("change", (e) => {
    const k = e.target.id;
    if (k === "source") {
      off();
      disconnect();
      clearBase();
      if (c.source === "Remote") pair();
    }
    if (["model", "device", "facing"].includes(k) && stream) on();
    if (!c.estimate) {
      latest = null;
      sk.width = sk.width;
    }
    preview();
  });
  function tick() {
    requestAnimationFrame(tick);
    if (stream && video.readyState >= 2 && video.currentTime !== lastVideo) {
      lastVideo = video.currentTime;
      images++;
      const capture = now();
      if (model && c.estimate && capture - lastPose >= 1000 / c.fps - 2) {
        lastPose = capture;
        try {
          const result = model.detectForVideo(video, performance.now());
          poses++;
          const p = {
            frame: ++frame,
            capture,
            inference: now(),
            points: result.landmarks[0] || [],
            world: result.worldLandmarks[0] || [],
            w: video.videoWidth,
            h: video.videoHeight,
            facing:
              stream.getVideoTracks()[0].getSettings().facingMode || c.facing,
            cameraFPS: camFPS,
            poseFPS,
          };
          receive(p);
          if (phone) peer?.send(p);
        } catch (e) {
          fail(e);
          model = null;
        }
      }
    }
    if (!phone) run();
    const time = now(),
      dt = time - lastRate;
    if (dt >= 1000) {
      if (stream) {
        camFPS = (images * 1000) / dt;
        poseFPS = (poses * 1000) / dt;
      }
      if (model || (!phone && ["Simulation", "Remote"].includes(c.source)))
        status.textContent =
          (c.source || "Camera") +
          " · " +
          (c.estimate ? (latest?.valid ? "Pose ✓" : "⚠ No pose") : "Pose OFF") +
          " · " +
          camFPS.toFixed(1) +
          " / " +
          poseFPS.toFixed(1) +
          " fps";
      if (!phone)
        $("fpsOut").textContent =
          "Canvas " + ((paint * 1000) / dt).toFixed(1) + " fps";
      paint = images = poses = 0;
      lastRate = time;
      preview();
    }
  }
  preview();
  requestAnimationFrame(tick);
  if (phone) return;
  $("primary").innerHTML =
    '<canvas id="scene"></canvas>' +
    bars(
      button("start", "▶ Start"),
      button("stop", "■ Stop"),
      button("full", "⛶ Stimulus Only"),
      '<b id="clock">Ready</b>',
    ) +
    "<p>" +
    safe +
    "　Esc / " +
    tr("刺激タップで停止", "Tap scene to stop") +
    "</p><section>" +
    bars(
      '<b id="fpsOut"></b>',
      button("baseline", tr("立位計測", "Calibrate")),
      '<output id="cal"></output>',
    ) +
    '<canvas id="chart"></canvas><p id="legend"></p><pre id="metrics"></pre><div id="graphs"></div></section>' +
    bars(
      button("zip", "↓ ZIP"),
      button("save", "↓ CSV"),
      button("erase", tr("記録クリア", "Clear records")),
      '<output id="records"></output>',
    );
  scene = $("scene");
  experiment();
  graphs();
  clearBase();
  $("block").innerHTML =
    '<fieldset id="plans"><details><summary>Block · Presets</summary><ol id="list"></ol>' +
    bars(
      button("add", "＋"),
      button("store", "↓ JSON"),
      '<input type=file id="restore" accept=".json">',
      button("reset", "Reset"),
    ) +
    "</details></fieldset>";
  function limits() {
    $("speed").disabled = c.pattern !== "Constant";
    $("hz").disabled = c.pattern === "Constant";
    $("pair").disabled = c.source !== "Remote" || !!stage;
    $("on").disabled = ["Simulation", "Remote"].includes(c.source) || !!stage;
  }
  limits();
  root.addEventListener("change", limits);
  const defaults = { ...c };
  plan = ["None", "None", "Real", "Sham", "Delayed", "Amplified"].map(
    (avatar, i) => ({
      avatar,
      direction: i ? "AP" : "Static",
      condition: (i ? "Moving" : "Static") + " × " + avatar,
    }),
  );
  function apply(obj) {
    for (const k in obj)
      if (k in defaults && typeof obj[k] === typeof defaults[k]) {
        val(k, obj[k]);
        $(k).onchange();
      }
  }
  function list() {
    $("list").replaceChildren();
    plan.forEach((item, i) => {
      const li = document.createElement("li");
      li.textContent = item.condition + " ";
      for (const [name, fn] of [
        ["✓", () => apply(item)],
        [
          "↑",
          () => {
            if (i) plan.splice(i - 1, 0, ...plan.splice(i, 1));
          },
        ],
        ["↓", () => plan.splice(i + 1, 0, ...plan.splice(i, 1))],
        ["×", () => plan.splice(i, 1)],
      ]) {
        const b = document.createElement("button");
        b.textContent = name;
        b.onclick = () => {
          fn();
          list();
        };
        li.append(b);
      }
      $("list").append(li);
    });
  }
  list();
  $("add").onclick = () => {
    plan.push(
      Object.fromEntries(
        Object.entries(c).filter(
          ([k]) =>
            ![
              "protocol",
              "trial",
              "id",
              "session",
              "source",
              "device",
              "model",
              "view",
              "vertical",
              "sign",
              "planar",
              "cm",
              "pixels",
            ].includes(k),
        ),
      ),
    );
    list();
  };
  $("store").onclick = () =>
    download("conditions.json", JSON.stringify({ c, plan }));
  $("restore").onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      apply(data.c);
      plan = data.plan;
      list();
      clearBase();
    } catch (e) {
      fail(e);
    }
  };
  $("reset").onclick = () => {
    off();
    disconnect();
    apply(defaults);
    clearBase();
  };
  $("settings").addEventListener("change", (e) => {
    const k = e.target.id;
    if (["sign", "polarity"].includes(k) && !c[k]) val(k, 1);
    if (["vertical", "sign", "view", "cm", "pixels", "planar"].includes(k))
      clearBase();
    event("setting", k + "=" + c[k]);
  });
  $("baseline").onclick = () => {
    if (stage || calibration) return;
    clearBase();
    const samples = (calibration = []);
    $("cal").textContent = "…";
    setTimeout(() => {
      if (calibration !== samples) return;
      calibration = null;
      if (samples.length < 5) {
        $("cal").textContent = "⚠ No pose";
        return;
      }
      base = Object.fromEntries(
        Object.keys(samples[0].raw).map((k) => [
          k,
          mean(samples.map((p) => p.raw[k])),
        ]),
      );
      reference = samples[0].points;
      $("cal").textContent = "✓ n=" + samples.length;
    }, c.seconds * 1000);
  };
  function lock(b) {
    for (const k of [
      "capture",
      "settings",
      "plans",
      "baseline",
      "start",
      "erase",
      "on",
      "pair",
      "lang",
    ])
      $(k).disabled = b;
    if (b && c.protocol === "Free") $("settings").disabled = false;
    $("protocol").disabled = b;
  }
  function schedule(rest) {
    index++;
    val("trial", order[index].trial);
    apply(order[index]);
    start = now() + 1000 * (rest + c.countdown);
    stage = "waiting";
    previous = null;
  }
  $("start").onclick = () => {
    if (stage || calibration || !confirm(safe)) return;
    queue =
      c.protocol === "Block"
        ? Array.from({ length: c.repeat }, () => plan).flat()
        : [{}];
    if (!queue.length) return fail("Empty block");
    if (c.randomize) queue = shuffle(queue, rng(c.orderSeed));
    order = queue.map((p, i) => ({ ...p, trial: c.trial + i }));
    index = -1;
    lock(true);
    schedule(0);
  };
  function finish(cancel) {
    if (active) {
      event(cancel ? "stop" : "end");
      trials.push(active);
      active = null;
      $("records").textContent = trials.length + " trials";
    }
    if (!cancel && index + 1 < order.length) {
      schedule(c.rest);
      return;
    }
    stage = "";
    lock(false);
    limits();
    $("clock").textContent = "Stopped";
    history = [];
    pending = [];
    exit();
    render(scene, c, 0);
  }
  function exit() {
    scene.classList.remove("full");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  $("stop").onclick = scene.onclick = () => finish(true);
  $("full").onclick = () => {
    scene.classList.add("full");
    scene.requestFullscreen?.().catch(() => {});
  };
  document.onfullscreenchange = () => {
    if (!document.fullscreenElement) scene.classList.remove("full");
  };
  document.onkeydown = (e) => {
    if (e.key === "Escape") finish(true);
    if (e.code === "Space" && e.target === document.body) {
      e.preventDefault();
      stage ? finish(true) : $("start").click();
    }
  };
  document.onvisibilitychange = () => {
    if (active) active.warning = true;
    event(document.visibilityState);
  };
  window.onbeforeunload = (e) => {
    if (stage || trials.length) {
      e.preventDefault();
      e.returnValue = true;
    }
  };
  $("zip").onclick = () => {
    if (trials.length) download("experiment.zip", archive(trials));
  };
  $("save").onclick = () => {
    if (trials.length)
      download("synchronized_timeseries.csv", csv(sync(trials.at(-1))));
  };
  $("erase").onclick = () => {
    if (confirm("Clear?")) {
      trials = [];
      $("records").textContent = "0";
    }
  };
  function run() {
    const time = now(),
      t = (time - start) / 1000;
    paint++;
    if (!stage || t < 0) {
      if (stage)
        $("clock").textContent =
          (t < -c.countdown ? "Rest " : "… ") + Math.ceil(-t);
      if (c.source === "Simulation" && calibration)
        receive({
          points: dummy(0, c.view === "Side"),
          capture: time,
          w: 640,
          h: 480,
        });
      render(scene, c, 0);
      return;
    }
    if (!active) {
      stage = "record";
      history = [];
      pending = [];
      next = 0;
      rand = rng(c.seed);
      active = {
        c: { ...c },
        base,
        reference,
        start,
        order,
        events: [],
        poses: [],
        frames: [],
      };
      event("trial start");
      event("stimulus start");
    }
    if (c.protocol !== "Free" && t >= c.duration) {
      finish(false);
      return;
    }
    if (c.source === "Simulation" && c.estimate) {
      if (next < t - 0.25) next = t;
      while (next <= t) {
        const capture = start + next * 1000,
          delay = Math.max(0, c.latency + c.variation * (rand() * 2 - 1));
        pending.push({
          frame: ++frame,
          capture,
          inference: capture,
          pcCapture: capture,
          received: capture + delay,
          latency: delay,
          points: rand() < c.missing ? [] : simulate(c, next, rand),
          w: 640,
          h: 480,
          cameraFPS: c.rate,
          poseFPS: c.rate,
        });
        next += 1 / c.rate;
      }
      while (pending[0]?.received <= time) {
        receive(pending.shift());
      }
      camFPS = poseFPS = c.rate;
    }
    const s = stimulus(c, t),
      g = render(scene, c, s.x),
      av = avatar(c, t, history, reference);
    draw(g, av, c);
    const dt = previous == null ? 0 : time - previous;
    previous = time;
    if (dt > 50) {
      event("frame gap", dt);
      active.warning = true;
    }
    active.frames.push({
      ...s,
      generated: time,
      drawn: now(),
      dt,
      avatar: c.avatar,
      angle: av?.angle,
      delay: av?.delay,
      displacement: av
        ? measure(av.points, av.w, av.h, {
            ...c,
            threshold: 0,
            vertical: 0,
            sign: 1,
            planar: false,
          }).headFoot
        : null,
    });
    if (time - lastChart > 200) {
      lastChart = time;
      $("clock").textContent =
        t.toFixed(1) +
        " s " +
        (c.protocol === "Free" ? "" : " / −" + Math.ceil(c.duration - t));
      const span = c.span === "All" ? t : Math.max(30, +c.span);
      const rows = sync(
        {
          ...active,
          frames: active.frames.slice(-Math.ceil(180 * span)),
          poses: active.poses.slice(-Math.ceil(70 * span)),
        },
        30,
        t - span,
      ).slice(-Math.ceil(span * 30));
      chart($("chart"), c.span === "All" ? rows : rows.slice(-30 * c.span));
      $("legend").textContent =
        "x · " +
        (c.direction === "Roll" ? "°" : "vu") +
        "　y · " +
        c.target +
        " " +
        (c.target.endsWith("Angle") ? "°" : c.planar && c.cm ? "cm" : "px") +
        "　Avatar · °　" +
        (c.source === "Simulation" ? "SYNTHETIC / 合成" : "");
      if (time - lastStats > 1000) {
        lastStats = time;
        const part = rows.slice(-900),
          stats = basic(part, c);
        $("metrics").textContent =
          (active.warning ? "⚠ frame gap " : "") +
          (part.length < Math.min(900, 60 / c.hz) || !stats.n
            ? tr("計算待ち", "Waiting")
            : format({
                ...stats,
                ...frequency(
                  part.map((r) => r.x),
                  part.map((r) => r.y),
                  c.hz,
                ),
              }));
      }
    }
  }
}
