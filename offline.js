import { $, tr, c, val, analysisControls, graphs } from "./controls.js";
import { chart, plot, format } from "./chart.js";
import { read, download, csv } from "./files.js";
import { analyze } from "./analysis.js";
import { mean, sd } from "./stats.js";
export function offline() {
  $("root").innerHTML =
    '<h1>Data Analysis</h1><div class="layout"><div><section><input type=file multiple accept=".csv,.zip,.json" id="load"><select id="pick"></select><p>' +
    tr(
      "同期CSV・ZIP・同期配列JSON。グラフをドラッグして区間選択。",
      "Load synchronized CSV, ZIP or JSON rows. Drag across the chart to select an interval.",
    ) +
    '</p><canvas id="chart"></canvas><pre id="results"></pre><div id="plots"></div></section></div><aside><button id="go">Analyze</button> <button id="export">↓ CSV</button><div id="settings"></div><div id="graphs"></div><pre id="groups"></pre></aside></div>';
  analysisControls();
  graphs();
  val("span", "All");
  let sets = [],
    results = [],
    start,
    rows;
  function png(id) {
    const b = document.createElement("button");
    b.textContent = "↓ PNG";
    b.onclick = () => $(id).toBlob((blob) => download(id + ".png", blob));
    return b;
  }
  $("chart").after(png("chart"));
  $("load").onchange = async (e) => {
    try {
      for (const file of e.target.files)
        for (const data of await read(file)) {
          if (
            !Array.isArray(data) ||
            !data.length ||
            data.length > 100000 ||
            !data.every((r) => Number.isFinite(r.t))
          )
            throw Error("Expected synchronized 30 Hz rows");
          const { participant_id, condition, source } = data[0];
          $("pick").add(
            new Option(
              [participant_id, condition, source].join(" / "),
              String(sets.length),
            ),
          );
          sets.push(data);
        }
      choose();
    } catch (err) {
      $("results").textContent = err.message;
    }
  };
  function choose() {
    rows = sets[+$("pick").value];
    val("hz", +rows[0].hz || 0.2);
    val("to", rows.at(-1).t);
    val("from", 0);
    run();
  }
  $("pick").onchange = choose;
  const time = (e) =>
    Math.max(
      0,
      Math.min(
        1,
        (e.clientX - $("chart").getBoundingClientRect().left) /
          $("chart").clientWidth,
      ),
    ) * rows.at(-1).t;
  $("chart").onpointerdown = (e) => {
    if (rows) {
      start = time(e);
      $("chart").setPointerCapture(e.pointerId);
    }
  };
  $("chart").onpointerup = (e) => {
    if (rows) {
      val("from", Math.min(start, time(e)));
      val("to", Math.max(start, time(e)));
      run();
    }
  };
  $("go").onclick = run;
  $("graphs").onchange = run;
  $("export").onclick = () => download("analysis.csv", csv(results));
  function run() {
    if (!rows) return;
    chart($("chart"), rows);
    $("plots").replaceChildren();
    results = sets.map((set, i) => {
      const { condition, participant_id, source } = set[0];
      const part = set.filter((r) => r.t >= c.from && r.t <= c.to);
      const {
        curve,
        spectrum,
        phases,
        plot: matrix,
        ...summary
      } = analyze(part, { ...c, hz: set === rows ? c.hz : set[0].hz || c.hz });
      if (set === rows) {
        $("results").textContent =
          format(summary) +
          " · Gain " +
          ({ x: set[0].stimulus_unit, y: set[0].unit, angle: "deg" }[
            c.second
          ] || "?") +
          "/" +
          ({ x: set[0].stimulus_unit, y: set[0].unit, angle: "deg" }[c.first] ||
            "?") +
          "\n" +
          tr(
            "欠損・短区間では一部の指標を省略",
            "Some metrics omitted for gaps or short records",
          );
        function figure(title) {
          const el = document.createElement("canvas");
          el.id = "fig" + $("plots").childElementCount;
          $("plots").append(title, el, png(el.id));
          return el;
        }
        for (const [label, a, k] of [
          ["Correlation · lag s", curve, "r"],
          ["Amplitude · Hz", spectrum, "amplitude"],
          ["PSD · Hz", spectrum, "PSD"],
          ["Coherence · Hz", spectrum, "msc"],
          ["Phase ° · cycle", phases, null],
        ]) {
          if (a?.some((r) => Number.isFinite(k ? r[k] : r)))
            plot(figure(label), [
              {
                a: k ? a.map((r) => r[k]) : a,
                label: k || "°",
                color: c.blue,
                domain:
                  k === "r"
                    ? [a[0].lag, a.at(-1).lag]
                    : k
                      ? [0, a.at(-1).f]
                      : [1, a.length],
              },
            ]);
        }
        if (matrix) {
          const el = figure("Recurrence · samples"),
            n = (el.width = el.height = Math.sqrt(matrix.length)),
            g = el.getContext("2d");
          g.fillStyle = c.green;
          matrix.forEach((v, j) => {
            if (v) g.fillRect(j % n, Math.floor(j / n), 1, 1);
          });
        }
      }
      return {
        condition,
        participant_id,
        source,
        target: set[0].target,
        unit: set[0].unit,
        stimulus_unit: set[0].stimulus_unit,
        index: i,
        settings: JSON.stringify({
          ...c,
          hz: set === rows ? c.hz : set[0].hz || c.hz,
          filter: "first order forward/backward",
        }),
        ...summary,
      };
    });
    const groups = Object.groupBy(results, (r) =>
      [r.source, r.condition, r.target, r.unit, r.stimulus_unit].join(" / "),
    );
    $("groups").textContent = Object.entries(groups)
      .map(
        ([name, items]) =>
          name +
          " · n=" +
          items.length +
          "\n" +
          [
            "SD",
            "RMS",
            "peak",
            "lag",
            "gain",
            "phase",
            "coherence",
            "PLV",
            "RR",
            "DET",
            "LAM",
            "Lmean",
            "Lmax",
          ]
            .map((k) => {
              const v = items.map((r) => r[k]).filter(Number.isFinite);
              return v.length
                ? k + " " + mean(v).toFixed(3) + " ± " + sd(v).toFixed(3)
                : "";
            })
            .filter(Boolean)
            .join("\n"),
      )
      .join("\n\n");
    if (sets.length > 1) {
      const el = document.createElement("canvas");
      el.id = "compare";
      $("plots").append("Individual y · Z", el, png("compare"));
      const end = Math.max(...sets.map((s) => s.at(-1).t));
      plot(
        el,
        sets.map((s, i) => {
          const b = s.map((r) => r.y).filter(Number.isFinite),
            m = mean(b),
            d = sd(b) || 1;
          return {
            a: s.map((r) => (Number.isFinite(r.y) ? (r.y - m) / d : null)),
            axis: s.map((r) => r.t / end),
            label: s[0].participant_id,
            color: "hsl(" + i * 97 + " 80% 70%)",
          };
        }),
      );
    }
  }
}
