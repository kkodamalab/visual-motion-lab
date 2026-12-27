export const $ = (id) => document.getElementById(id);
export const en = localStorage.language === "en";
export const tr = (ja, eng) => (en ? eng : ja);
export const c = {};
export const val = (key, v) => {
  c[key] = v;
  const e = $(key);
  if (e) e[e.type === "checkbox" ? "checked" : "value"] = v;
};
export function group(parent, title, schema, open = false) {
  const d = document.createElement("details");
  d.open = open;
  d.innerHTML = "<summary>" + title + "</summary>";
  for (const [key, [name, init, min, max, step = "any"]] of Object.entries(
    schema,
  )) {
    const options = Array.isArray(init);
    const input = document.createElement(options ? "select" : "input");
    input.id = key;
    if (options) for (const item of init) input.add(new Option(item, item));
    else if (typeof init === "number") {
      input.type = "number";
      input.min = min;
      input.max = max;
      input.step = step;
    } else
      input.type =
        typeof init === "boolean"
          ? "checkbox"
          : init.startsWith("#")
            ? "color"
            : "text";
    const label = document.createElement("label");
    label.append(name.split("|")[+en] || name, input);
    d.append(label);
    input.onchange = () =>
      val(
        key,
        input.type === "number"
          ? Math.max(
              min,
              Math.min(
                max,
                step === 1 ? Math.round(+input.value) : +input.value,
              ),
            )
          : input.type === "checkbox"
            ? input.checked
            : input.value,
      );
  }
  $(parent).append(d);
  for (const [key, [, init]] of Object.entries(schema))
    val(key, Array.isArray(init) ? init[0] : init);
}
export function captureControls(phone) {
  group(
    "capture",
    tr("カメラ・推定", "Camera & pose"),
    {
      ...(!phone
        ? { source: ["入力|Source", ["Simulation", "PC", "USB", "Remote"]] }
        : {}),
      device: ["機器|Device", [""]],
      facing: ["レンズ|Lens", ["environment", "user"]],
      model: ["モデル|Model", ["lite", "full", "heavy"]],
      fps: ["目標|Target FPS", 25, 5, 30, 1],
      preview: ["映像|Preview", true],
      estimate: ["推定|Estimate", true],
    },
    true,
  );
}
export function experiment() {
  group(
    "settings",
    tr("試行", "Trial"),
    {
      protocol: ["構成|Protocol", ["Single", "Block", "Free"]],
      avatar: [
        "アバター|Avatar",
        ["None", "Real", "Sham", "Delayed", "Amplified"],
      ],
      scene: ["空間|Scene", ["Dots", "Wire", "Room", "Static"]],
      direction: ["方向|Direction", ["AP", "ML", "Vertical", "Roll", "Static"]],
      hz: ["周波数 Hz|Frequency Hz", 0.2, 0.05, 2],
      amp: ["振幅 vu / °|Amplitude vu / °", 1, 0.01, 1.5],
      duration: ["試行 s|Duration s", 60, 10, 300],
      countdown: ["準備 s|Countdown s", 5, 0, 10],
    },
    true,
  );
  group("settings", tr("撮影・校正", "Calibration"), {
    view: ["撮影方向|View", ["Side", "Front"]],
    target: [
      "対象|Target",
      [
        "bodyAngle",
        "trunkAngle",
        "head",
        "shoulder",
        "hip",
        "trunk",
        "headFoot",
        "hipFoot",
      ],
    ],
    height: ["身長 cm|Height cm", 0, 0, 250],
    seconds: ["立位 s|Stand s", 5, 3, 10],
    vertical: ["垂直線 °|Vertical °", 0, -90, 90],
    sign: ["正方向 ±1|Sign ±1", 1, -1, 1, 1],
    threshold: ["信頼度|Confidence", 0.5, 0, 1],
    planar: ["同一平面|Same plane", false],
    cm: ["基準長 cm|Reference cm", 0, 0, 500],
    pixels: ["画像長 px|Image px", 100, 1, 10000],
    flip: ["鏡像|Mirror preview", false],
  });
  group("settings", tr("刺激の詳細", "Stimulus"), {
    pattern: [
      "波形|Pattern",
      ["Sine", "Constant", "Triangle", "Multi", "Random", "Static"],
    ],
    speed: ["等速 vu/s · °/s|Constant vu/s · °/s", 0.5, 0.01, 10],
    phase: ["位相 °|Phase °", 0, -360, 360],
    count: ["点数|Dots", 1500, 1, 20000, 1],
    size: ["半径 px|Radius px", 2, 0.1, 12],
    color: ["色|Color", "#cedbe7"],
    bg: ["背景|Background", "#070d14"],
    fov: ["FOV °", 82, 35, 145],
    depth: ["奥行 vu|Depth vu", 14, 4, 80, 1],
    contrast: ["コントラスト|Contrast", 0.85, 0, 1],
    seed: ["Seed", 42, 0, 999999, 1],
  });
  group("settings", "Sham · Delayed · Amplified", {
    tilt: ["傾斜 °|Tilt °", 3, 0, 10],
    offset: ["位相 °|Phase °", 0, -180, 180],
    sync: ["同期ゲイン|Sync gain", 1, 0, 3],
    polarity: ["同相 +1 / 逆相 −1|Polarity ±1", 1, -1, 1, 1],
    follow: ["追従 ms|Follow ms", 0, 0, 3000],
    wobble: ["揺らぎ °|Wobble °", 0, 0, 3],
    shamSeed: ["Sham seed", 1, 0, 99999, 1],
    delay: ["遅延 ms|Delay ms", 500, 0, 3000],
    gain: ["増幅率|Gain", 1.5, 0, 3],
  });
  group("settings", tr("身体表示", "Appearance"), {
    style: ["形状|Style", ["Stick", "Solid"]],
    scale: ["サイズ ×|Scale ×", 0.8, 0.1, 2],
    left: ["X %", 50, 0, 100],
    top: ["Y %", 15, -100, 100],
    yaw: ["視点回転 °|Yaw °", 0, -180, 180],
    mirror: ["鏡像|Mirror", false],
    ink: ["身体色|Ink", "#ccf179"],
    opacity: ["不透明度|Opacity", 1, 0, 1],
    line: ["線幅 px|Width px", 4, 1, 20],
    shadow: ["影|Shadow", true],
    fixed: ["足首固定|Anchor feet", true],
  });
  group("settings", "Simulation", {
    response: ["応答 °|Response °", 0.5, 0, 15],
    lag: ["遅延 s|Lag s", 0.5, 0, 5],
    shift: ["位相 °|Phase °", 0, -180, 180],
    noise: ["雑音 °|Noise °", 0, 0, 10],
    trend: ["傾向 °/s|Trend °/s", 0, -1, 1],
    missing: ["欠損率|Missing", 0, 0, 1],
    rate: ["Hz", 30, 5, 60, 1],
    latency: ["通信 ms|Latency ms", 0, 0, 2000],
    variation: ["ジッター ms|Jitter ms", 0, 0, 1000],
  });
  group("settings", tr("記録・ブロック", "Record & block"), {
    id: ["匿名 ID|Anonymous ID", "P01"],
    session: ["Session", "S01"],
    trial: ["試行番号|Trial", 1, 1, 99999, 1],
    condition: ["条件|Condition", "Moving"],
    notes: ["備考|Notes", ""],
    rest: ["休憩 s|Rest s", 30, 0, 120],
    repeat: ["反復|Repeat", 1, 1, 20, 1],
    randomize: ["無作為化|Shuffle", false],
    orderSeed: ["Order seed", 5, 0, 99999, 1],
  });
}
export function graphs() {
  group("graphs", tr("グラフ設定", "Graph settings"), {
    span: ["時間 s|Window s", ["30", "5", "10", "20", "60", "All"]],
    display: ["表示|Display", ["Z", "Relative", "Raw", "Filtered"]],
    separate: ["個別|Separate", false],
    showV: ["速度|Velocity", false],
    blue: ["刺激|Stimulus", "#55acff"],
    green: ["身体|Body", "#48e4a3"],
    purple: ["アバター|Avatar", "#c892ff"],
  });
}
export function analysisControls() {
  group(
    "settings",
    tr("区間・解析", "Interval & analysis"),
    {
      from: ["開始 s|Start s", 0, 0, 30000],
      to: ["終了 s|End s", 300, 0, 30000],
      hz: ["Hz", 0.2, 0.05, 2],
      first: ["X", ["x", "y", "angle"]],
      second: ["Y", ["y", "angle", "x"]],
      search: ["Lag ±s (0 auto)", 0, 0, 10],
      detrend: ["トレンド除去|Detrend", ["Off", "Mean", "Linear"]],
      low: ["LP Hz (0 off)", 0, 0, 14],
      high: ["HP Hz (0 off)", 0, 0, 14],
      outlier: ["除外 SD|Reject SD", 0, 0, 10],
    },
    true,
  );
  group("settings", "CRQA", {
    dim: ["Dimension", 2, 1, 10, 1],
    tau: ["Delay (samples)", 1, 1, 100, 1],
    metric: ["Distance", ["Euclidean", "Max"]],
    standard: ["Z-score", true],
    radius: ["Radius", 0.2, 0, 100],
    fixedRR: ["Fixed RR", false],
    rr: ["RR %", 5, 0, 100],
    minD: ["Min diagonal", 2, 1, 100, 1],
    minV: ["Min vertical", 2, 1, 100, 1],
  });
}
