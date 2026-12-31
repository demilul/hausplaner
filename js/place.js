// What something can stand on or hang from. Pure math without 3D, all sizes in cm.
import { ON_WALL, SMALL, CARRIES } from './catalog.js';
import { cells, halfExtent, inside, local, sillSpot } from './checks.js';
import { geo } from './plan.js';

const STANDS_ON_TOP = new Set(['computer', 'monitor_arm', 'monitor', 'tv']);
const COMPARTMENTS = new Set(['cube_cabinet', 'bookcase']);
const BOARDS = new Set(['wall_shelf']);
const r1 = (n) => Math.round(n * 10) / 10;

export const isSmall = (it) => SMALL.has(it.type);
// Puts itself on top of furniture when dragged
export const sits = (it) => STANDS_ON_TOP.has(it.type) || (isSmall(it) && Math.max(it.w, it.d) <= 40);

// Standing surfaces of a piece of furniture as heights above the floor
export function surfaces(o) {
  const top = r1(o.y + o.h);
  if (COMPARTMENTS.has(o.type)) {
    const ys = new Set([top]);
    for (let x = -o.w / 2 + 5; x < o.w / 2; x += 20) for (const k of cells(o, x)) ys.add(k.y);
    return [...ys].sort((a, b) => a - b);
  }
  return CARRIES.has(o.type) || BOARDS.has(o.type) ? [top] : [];
}

// All heights at which it could stand in its place, from bottom to top
export function levels(it, items) {
  const out = [];
  for (const o of items) {
    if (o === it || o.id === it.id || !inside(o, it.x / 100, it.z / 100)) continue;
    if (BOARDS.has(o.type) ? !isSmall(it) : !(CARRIES.has(o.type) && (o.y < 1 || COMPARTMENTS.has(o.type)))) continue;
    const [lx] = local(o, it.x / 100, it.z / 100);
    if (COMPARTMENTS.has(o.type)) {
      if (isSmall(it)) for (const k of cells(o, lx * 100)) out.push({ y: k.y, o, i: 0, cell: k });
      out.push({ y: r1(o.y + o.h), o, i: 0 });
      continue;
    }
    surfaces(o).forEach((y, i) => out.push({ y, o, i }));
  }
  return out.sort((a, b) => a.y - b.y);
}

// Matching height: close to the previous one, from the floor the highest that is easy to reach
export function rest(it, items, y0) {
  const lv = levels(it, items);
  if (!lv.length) return null;
  if (y0 > 1) return lv.reduce((a, b) => (Math.abs(b.y - y0) < Math.abs(a.y - y0) ? b : a));
  const low = lv.filter((l) => l.y <= 125);
  return low.length ? low[low.length - 1] : lv[0];
}

// Puts it on the surface and moves it between the posts or side panels in a compartment
export function settle(it, l) {
  it.y = l ? l.y : 0;
  if (!l?.cell) return;
  const o = l.o,
    a = (o.r * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    k = Math.max(it.w, it.d) / 2;
  const [u, v] = local(o, it.x / 100, it.z / 100).map((n) => n * 100),
    lo = -o.d / 2 + 1,
    hi = o.d / 2 - 1;
  const clamp = (n, p, q) => (p > q ? (p + q) / 2 : Math.min(q, Math.max(p, n)));
  const x = clamp(u, l.cell.x0 + 2 + k, l.cell.x1 - 2 - k),
    z = clamp(v, lo + k, hi - k);
  it.x = r1(o.x + x * c - z * s);
  it.z = r1(o.z + x * s + z * c);
}

// Wall-mounted furniture always hangs flat on the nearest wall. Every wall has a rotation r: 0 top, 90 right, 180 bottom, 270 left on the plan
const walls = () => geo().edges.filter((e) => !e.open && !e.railing);
// Distance to the wall line; if the furniture is off to the side of the wall, it counts as farther away
function distance(it, e) {
  const u = e.u(it.x / 100, it.z / 100),
    v = e.dist(it.x / 100, it.z / 100),
    beside = Math.max(0, -u, u - e.len);
  return (Math.abs(v) + (v < -0.4 ? 5 : 0) + beside * 3) * 100;
}
export function hang(it, room) {
  const now = ((it.r % 360) + 360) % 360,
    list = walls().map((e) => [distance(it, e), e]);
  let best = list.reduce((a, b) => (b[0] < a[0] ? b : a));
  const same = list.filter((l) => l[1].r === now).reduce((a, b) => (!a || b[0] < a[0] ? b : a), null);
  if (same && same[0] < best[0] + 12) best = same;
  it.r = best[1].r;
  toWall(it, best[1]);
}
function toWall(it, e) {
  if (e.landscape) it.x = r1((e.a[0] + e.n[0] * (it.d / 200)) * 100);
  else it.z = r1((e.a[1] + e.n[1] * (it.d / 200)) * 100);
}
export function againstWall(it, room, r) {
  const e = walls()
    .filter((k) => k.r === r)
    .reduce((a, b) => (!a || distance(it, b) < distance(it, a) ? b : a), null);
  if (e) toWall(it, e);
}
// Edges to snap to while moving, in cm, as far as the wall is next to the furniture
export function snapAll(it, room, axis) {
  const h = halfExtent(it),
    hu = axis === 'x' ? h.z : h.x,
    hv = (axis === 'x' ? h.x : h.z) * 100;
  return walls()
    .filter(
      (e) =>
        e.landscape === (axis === 'x') &&
        e.u(it.x / 100, it.z / 100) + hu > 0.01 &&
        e.u(it.x / 100, it.z / 100) - hu < e.len - 0.01,
    )
    .map((e) => (axis === 'x' ? e.a[0] * 100 + e.n[0] * hv : e.a[1] * 100 + e.n[1] * hv));
}
// Pushes furniture out of wall projections back into the room
export function pushOut(it, room) {
  const G = geo(),
    w = room.w,
    l = room.l;
  for (let n = 0; n < 4; n++) {
    const h = halfExtent(it),
      hx = h.x * 100,
      hz = h.z * 100;
    const q = G.result
      .map((a) => a.map((v) => v * 100))
      .find(
        (a) => it.x - hx < a[2] - 0.05 && it.x + hx > a[0] + 0.05 && it.z - hz < a[3] - 0.05 && it.z + hz > a[1] + 0.05,
      );
    if (!q) return;
    const ways = [
      [q[0] - hx, it.z],
      [q[2] + hx, it.z],
      [it.x, q[1] - hz],
      [it.x, q[3] + hz],
    ].filter(([x, z]) => x >= hx - 0.05 && x <= w - hx + 0.05 && z >= hz - 0.05 && z <= l - hz + 0.05);
    if (!ways.length) return;
    const b = ways.reduce((a, c) =>
      Math.hypot(c[0] - it.x, c[1] - it.z) < Math.hypot(a[0] - it.x, a[1] - it.z) ? c : a,
    );
    it.x = r1(b[0]);
    it.z = r1(b[1]);
  }
}
export { sillSpot };
