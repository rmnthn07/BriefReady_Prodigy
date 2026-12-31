import { KEYFRAMES, POINTS } from "./scribble-data";

/** Catmull-Rom spline through POINTS, stretched to the viewport. */
export function buildPath(w: number, h: number) {
  const p = POINTS.map(([x, y]) => [(x * w) / 1280, (y * h) / 798]);
  const mirror = (a: number[], b: number[]) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const q = [mirror(p[0], p[1]), ...p, mirror(p[p.length - 1], p[p.length - 2])];
  let d = `M${p[0]}`;
  for (let i = 1; i < q.length - 2; i++) {
    const [a, b, c, e] = q.slice(i - 1, i + 3);
    d += `C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} `;
    d += `${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c}`;
  }
  return d;
}

export function sample(t: number) {
  const next = KEYFRAMES.findIndex((k) => k[0] >= t);
  const j = next === -1 ? KEYFRAMES.length - 1 : Math.max(next, 1);
  const a = KEYFRAMES[j - 1], b = KEYFRAMES[j];
  const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  const mix = (i: number) => a[i] + (b[i] - a[i]) * f;
  return { tail: mix(1), head: mix(2), width: mix(3) };
}
