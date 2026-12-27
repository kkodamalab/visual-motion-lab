import Papa from "papaparse";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { sync, basic } from "./stats.js";
export const csv = (rows) =>
  !rows.some((r) => Object.keys(r).length)
    ? ""
    : Papa.unparse(rows, {
        columns: [...new Set(rows.flatMap(Object.keys))],
        escapeFormulae: true,
      });
export const parse = (text) =>
  Papa.parse(text, { header: true, dynamicTyping: true, skipEmptyLines: true })
    .data;
export function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function archive(trials) {
  let files = {};
  trials.forEach(({ frames, poses, ...meta }, i) => {
    const rows = sync({ ...meta, frames, poses }),
      summary = basic(rows, meta.c);
    delete summary.curve;
    function add(name, data) {
      files[i + 1 + "/" + name] = strToU8(
        typeof data === "string" ? data : csv(data),
      );
    }
    add(
      "stimulus_timeseries.csv",
      frames.map(({ angle, delay, displacement, ...s }) => s),
    );
    add(
      "avatar_sway.csv",
      frames.map(({ t, angle, delay, displacement, avatar }) => ({
        t,
        angle,
        delay,
        displacement,
        avatar,
      })),
    );
    add(
      "body_sway.csv",
      poses.map(({ points, world, raw, ...s }) => ({
        ...s,
        raw: JSON.stringify(raw),
      })),
    );
    add(
      "pose_landmarks.csv",
      poses.map(({ t, frame, points, world }) => ({
        t,
        frame,
        points: JSON.stringify(points),
        world: JSON.stringify(world),
      })),
    );
    add("synchronized_timeseries.csv", rows);
    add("trial_summary.csv", [summary]);
    add("experiment_events.csv", meta.events);
    add(
      "metadata.json",
      JSON.stringify(
        {
          ...meta,
          version: "2.0.0",
          rate: 30,
          interpolation: "linear <=200 ms",
          axis: "image x right, y down, sign applied; AP positive approaching; tilt deg; x virtual units or Roll deg; t seconds; epoch ms",
          distance: meta.c.planar && meta.c.cm ? "cm" : "px",
        },
        null,
        2,
      ),
    );
  });
  return zipSync(files, { level: 1 });
}
export async function read(file) {
  if (file.name.endsWith(".zip"))
    return Object.entries(
      unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (f) =>
          f.name.endsWith("synchronized_timeseries.csv") &&
          f.originalSize < 50000000,
      }),
    ).map(([, data]) => parse(strFromU8(data)));
  return [
    file.name.endsWith(".json")
      ? JSON.parse(await file.text())
      : parse(await file.text()),
  ];
}
