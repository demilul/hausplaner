// Position of the sun by date and time, and the times when the sun really shines into a room. Pure math without 3D.
// house.north = compass direction of the top of the plan (0 = north, 90 = east). Times are in the time zone of the computer.
import { LEVELS, NEIGHBORS, ROOM, STOREY, footprint, house, slopeAt, compassName } from './plan.js';

const RAD = Math.PI / 180,
  sin = (d) => Math.sin(d * RAD),
  cos = (d) => Math.cos(d * RAD);
export const timeAt = (day, min) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, min).getTime();
};
// Height above the horizon and compass direction in degrees (Astronomical Almanac approximation, better than 0.1°), with refraction
export function sunPosition(t, location = house.location) {
  const n = t / 864e5 + 2440587.5 - 2451545,
    g = 357.528 + 0.9856003 * n,
    l = 280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g),
    e = 23.439 - 4e-7 * n;
  const decl = Math.asin(sin(e) * sin(l)) / RAD,
    ra = Math.atan2(cos(e) * sin(l), cos(l)) / RAD,
    hour = 280.46062 + 360.98564737 * n + location.lon - ra;
  const h = Math.asin(sin(location.lat) * sin(decl) + cos(location.lat) * cos(decl) * cos(hour)) / RAD,
    az =
      Math.atan2(-sin(hour) * cos(decl), sin(decl) * cos(location.lat) - cos(decl) * sin(location.lat) * cos(hour)) /
      RAD;
  return { h: h > -1 ? h + 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60 : h, az: (az + 360) % 360 };
}
// Direction to the sun in house coordinates
export const direction = ({ h, az }) => [sin(az - house.north) * cos(h), sin(h), -cos(az - house.north) * cos(h)];
export const compass = compassName;

// Convex solids as half-spaces [nx, ny, nz, d] with n·p <= d
const box = (x0, x1, y0, y1, z0, z1) => [
  [-1, 0, 0, -x0],
  [1, 0, 0, x1],
  [0, -1, 0, -y0],
  [0, 1, 0, y1],
  [0, 0, -1, -z0],
  [0, 0, 1, z1],
];
const axes = (a, s, y) => (a ? [0, y, s] : [s, y, 0]);
function gable(n) {
  const a = n.ridge === 'x' ? 1 : 0,
    lo = a ? n.z0 : n.x0,
    hi = a ? n.z1 : n.x1,
    m = (lo + hi) / 2,
    k = (n.ridgeY - n.eaves) / (m - lo);
  return [
    ...box(n.x0, n.x1, -1, n.ridgeY, n.z0, n.z1),
    [...axes(a, k, 1), n.ridgeY + k * m],
    [...axes(a, -k, 1), n.ridgeY - k * m],
  ];
}
let solidsKey = null,
  solids = [];
// Own house (levels and roof) and neighboring houses
function obstacles() {
  const key = JSON.stringify([LEVELS, NEIGHBORS, house, Object.values(ROOM).map((r) => r.poly)]);
  if (key === solidsKey) return solids;
  solidsKey = key;
  solids = NEIGHBORS.map(gable);
  const D = house.roof;
  // Underside of the roof as a half-space: side 0 rises with the axis, side 1 falls. fromY = offset upward
  const y0 = LEVELS.at(-1)?.y || 0,
    uk = (side, fromY) => [...axes(D.axis, side ? D.k : -D.k, 1), y0 + D.base + fromY + D.k * (side ? D.hi : -D.lo)],
    sides = D && (D.type === 'gable' ? [0, 1] : [D.flip ? 1 : 0]);
  for (const s of LEVELS)
    for (const [x0, z0, x1, z1] of footprint([s.id]))
      solids.push([
        ...box(x0, x1, s.y, s.y + s.h + (slopeAt(s.id) ? 9 : s.slab), z0, z1),
        ...(slopeAt(s.id) ? sides.map((q) => uk(q, 0)) : []),
      ]);
  if (D && D.k > 0) {
    const [a0, b0, a1, b1] = LEVELS.at(-1).outside,
      u = D.above,
      x = D.axis ? [a0 - u, a1 + u] : [D.lo - (D.habitable ? house.T : 0) - u, D.hi + (D.habitable ? house.T : 0) + u],
      z = D.axis ? [D.lo - (D.habitable ? house.T : 0) - u, D.hi + (D.habitable ? house.T : 0) + u] : [b0 - u, b1 + u];
    for (const q of sides) {
      const l = [...(D.axis ? z : x)];
      if (D.type === 'gable') l[q ? 0 : 1] = D.middle;
      const bottom = uk(q, 0).map((v) => -v);
      solids.push([...box(...(D.axis ? x : l), y0 - 9, y0 + 40, ...(D.axis ? l : z)), bottom, uk(q, D.thick)]);
    }
  }
  return solids;
}
function hits(p, d, k) {
  let t0 = 0.02,
    t1 = 200;
  for (const [x, y, z, w] of k) {
    const n = x * d[0] + y * d[1] + z * d[2],
      r = w - x * p[0] - y * p[1] - z * p[2];
    if (Math.abs(n) < 1e-9) {
      if (r < 0) return false;
    } else if (n > 0) t1 = Math.min(t1, r / n);
    else t0 = Math.max(t0, r / n);
    if (t0 >= t1) return false;
  }
  return true;
}
// Points on the panes (on the floor for a patio) from which the sun must be visible
function samples(G) {
  const y0 = STOREY[G.f].y,
    out = [];
  if (G.r.outdoor) {
    for (const x of [0.1, 0.3, 0.5, 0.7, 0.9])
      for (const z of [0.15, 0.5, 0.85]) out.push({ p: [G.ox + x * G.W, y0 + 0.05, G.oz + z * G.L] });
    return out;
  }
  for (const f of G.window) {
    const to = f.e.to;
    if (to && !ROOM[to].outdoor) continue;
    const depth = f.inside ? f.depth : f.thick - f.depth;
    for (const a of [0.1, 0.3, 0.5, 0.7, 0.9])
      for (const c of [0.12, 0.5, 0.88]) {
        const u = f.u0 + a * (f.u1 - f.u0),
          y = f.y0 + c * (f.y1 - f.y0),
          [x, z] = f.e.pointAt(u, -depth);
        out.push({ p: [G.ox + x, y0 + y, G.oz + z], u, y, f, deep: f.thick - depth });
      }
  }
  return out;
}
function outdoor(q, d, there) {
  let p = q.p;
  if (q.f) {
    const { n, d: lengthwise } = q.f.e,
      outItems = -(n[0] * d[0] + n[1] * d[2]);
    if (outItems < 0.02) return false;
    const s = q.deep / outItems,
      u = q.u + s * (lengthwise[0] * d[0] + lengthwise[1] * d[2]),
      y = q.y + s * d[1];
    if (u < q.f.u0 || u > q.f.u1 || y > q.f.y1) return false;
    p = [p[0] + s * d[0] - n[0] * 0.01, p[1] + s * d[1], p[2] + s * d[2] - n[1] * 0.01];
  }
  return !there.some((c) => hits(p, d, c));
}
// Time spans [from, to] in minutes when direct sun reaches the room on this day
export function sunTimes(G, day) {
  const P = samples(G),
    there = obstacles(),
    out = [];
  let on = null;
  for (let m = 0; m <= 1440; m += 5) {
    const s = sunPosition(timeAt(day, m)),
      d = s.h > 0.5 && direction(s),
      shines = !!d && P.filter((q) => outdoor(q, d, there)).length >= 2;
    if (shines) on ??= m;
    else if (on !== null) {
      out.push([on, m]);
      on = null;
    }
  }
  if (on !== null) out.push([on, 1440]);
  // Gaps of a few minutes are only the shadow of an edge
  return out
    .reduce((l, [a, e]) => {
      if (l.length && a - l.at(-1)[1] <= 15) l.at(-1)[1] = e;
      else l.push([a, e]);
      return l;
    }, [])
    .filter(([a, e]) => e - a >= 10);
}
