// Checks the furnishing: what blocks, covers, overlaps or does not fit. Pure math without 3D, all furniture sizes in cm.
import { SLAB, geo, inPoly } from './plan.js';
import { SMALL, PLANTS } from './catalog.js';

const rad = (d) => (d * Math.PI) / 180;

// Half extent of the rotated furniture along the room axes, in meters
export function halfExtent(it) {
  if (it.type === 'round_sofa') return { x: it.w / 200, z: it.w / 200 }; // round, always the same width when rotated
  const c = Math.abs(Math.cos(rad(it.r))),
    s = Math.abs(Math.sin(rad(it.r))),
    w = it.w / 200,
    d = it.d / 200;
  return { x: c * w + s * d, z: s * w + c * d };
}

// Corner sofas: depth of the normal part and width of the chaise as a share of depth and width
export const SLEEPER_SOFA = { seat: 0.6, chaise: 0.36 },
  CORNER_SOFA = { seat: 0.64, chaise: 0.4 };

// Cabinets: compartment grid in cm, open compartments without a door. o.columns and o.row_heights (shares from the bottom) replace the grid of about 60 × 64 cm,
// o.undivided = no dividers. cells() returns the open compartments at position lx
export function grid(o) {
  const hs =
    Array.isArray(o.row_heights) && o.row_heights.length && o.row_heights.every((n) => n > 0)
      ? o.row_heights.slice(0, 12)
      : null;
  const cols = Math.min(12, Math.max(1, Math.round(o.columns || o.w / 60))),
    rows = hs ? hs.length : Math.max(1, Math.round(o.h / 64)),
    sum = hs ? hs.reduce((a, b) => a + b) : rows;
  const y0 = [0];
  for (let j = 0; j < rows; j++) y0.push(y0[j] + ((hs ? hs[j] : 1) / sum) * o.h);
  return { cols, rows, cw: o.w / cols, y0, open: new Set(Array.isArray(o.open) ? o.open : []) };
}
// Bookcase: compartments from top to bottom, y = top edge of the shelf board and gap = clear height in cm
export function shelfCompartments(o) {
  const pf = o.foot_height > 0,
    hs =
      Array.isArray(o.row_heights) && o.row_heights.length
        ? o.row_heights.slice(0, 12).map((n) => (n > 0 ? +n : 1))
        : [1, 1, 1, 1, 1, 1],
    t = pf ? 2 : 1.8,
    bottom = pf ? Math.min(40, o.foot_height) + 5 : 8,
    top = o.h - (pf ? 7.7 : 1.8),
    sum = hs.reduce((a, b) => a + b, 0);
  let y = top;
  return hs.map((v) => {
    const f = (v / sum) * (top - bottom);
    y -= f;
    return { y: y + t, gap: f - t };
  });
}
export function cells(o, lx) {
  if (o.type === 'bookcase')
    return Math.abs(lx) > o.w / 2
      ? []
      : shelfCompartments(o)
          .reverse()
          .map((f) => ({ y: Math.round((o.y + f.y) * 10) / 10, x0: -o.w / 2 + 2, x1: o.w / 2 - 2, gap: f.gap }));
  const k = grid(o),
    col = Math.floor((lx + o.w / 2) / k.cw),
    out = [];
  if (col >= 0 && col < k.cols)
    for (let j = 0; j < k.rows; j++)
      if (k.open.has(j * k.cols + col))
        out.push({
          y: Math.round((o.y + k.y0[j] + (j ? 0.9 : 1.8)) * 10) / 10,
          x0: o.undivided ? -o.w / 2 : -o.w / 2 + col * k.cw,
          x1: o.undivided ? o.w / 2 : -o.w / 2 + (col + 1) * k.cw,
          gap: k.y0[j + 1] - k.y0[j] - 2.8,
        });
  return out;
}

// Space on the window sill for small pots when they are pushed past the wall into the window
export function sillSpot(it, room) {
  const s = Math.max(it.w, it.d) / 2,
    x = it.x / 100,
    z = it.z / 100;
  if (!SMALL.has(it.type) || s > 12) return null;
  for (const f of geo().window) {
    const u = f.e.u(x, z) * 100,
      v = f.e.dist(x, z) * 100,
      a = f.u0 * 100,
      b = f.u1 * 100;
    if (f.type !== 'window' || v >= 2 || v < -60 || u <= a || u >= b) continue;
    const [px, pz] = f.e.pointAt(Math.min(b - s, Math.max(a + s, u)) / 100, -0.09);
    return { x: Math.round(px * 100), z: Math.round(pz * 100), y: Math.round((f.y0 + SLAB) * 100) };
  }
  return null;
}
// Curtains and string lights hang in front of the window and are allowed to
const IN_FRONT_OF_WINDOW = new Set(['rug', 'curtain', 'string_lights']);
const inWindow = (it, room) => (it.y || 0) > 80 && !!sillSpot(it, room);

// Occupied areas: a corner sofa takes only its L, the whole rectangle when pulled out; leaf tips may touch
export function bodies(it) {
  if (PLANTS.has(it.type)) return [{ ...it, w: it.w * 0.75, d: it.d * 0.75 }];
  if (!/^(sleeper_sofa|corner_sofa)$/.test(it.type) || it.bed) return [it];
  const a = rad(it.r),
    c = Math.cos(a),
    s = Math.sin(a),
    T = it.type === 'sleeper_sofa' ? SLEEPER_SOFA : CORNER_SOFA,
    sd = it.d * T.seat,
    cw = it.w * T.chaise;
  const part = (lx, lz, w, d) => ({ ...it, type: 'sofa', x: it.x + lx * c - lz * s, z: it.z + lx * s + lz * c, w, d });
  return [part(0, (sd - it.d) / 2, it.w, sd), part(((it.left ? -1 : 1) * (it.w - cw)) / 2, 0, cw, it.d)];
}

// Point (m) in furniture coordinates; rotation is clockwise seen from above
export const inside = (it, x, z, pad = 0) => bodies(it).some((b) => inRect(b, x, z, pad));
export function local(it, x, z) {
  const a = rad(it.r),
    dx = x - it.x / 100,
    dz = z - it.z / 100;
  return [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];
}
function inRect(it, x, z, pad) {
  const [lx, lz] = local(it, x, z);
  return Math.abs(lx) < it.w / 200 - pad && Math.abs(lz) < it.d / 200 - pad;
}

const corners = (it) => {
  const a = rad(it.r),
    c = Math.cos(a),
    s = Math.sin(a),
    w = it.w / 200 - 0.005,
    d = it.d / 200 - 0.005;
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x, z]) => [it.x / 100 + x * c - z * s, it.z / 100 + x * s + z * c]);
};

// There is room under tables: only the top counts there
const low = (it) => (it.y || 0) + (DESK.test(it.type) ? Math.max(0, it.h - 8) : it.type === 'monitor_arm' ? 10 : 0); // The screen floats on its arm

function overlap(a, b) {
  if ((a.y || 0) + a.h <= low(b) + 0.5 || (b.y || 0) + b.h <= low(a) + 0.5) return false;
  return bodies(a).some((p) => bodies(b).some((q) => cross(p, q)));
}
function cross(a, b) {
  const A = corners(a),
    B = corners(b);
  for (const it of [a, b])
    for (const t of [rad(it.r), rad(it.r) + Math.PI / 2]) {
      const n = [Math.cos(t), Math.sin(t)],
        p = (q) => q.map(([x, z]) => x * n[0] + z * n[1]),
        pa = p(A),
        pb = p(B);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  return true;
}

function hitsSector(it, { x: cx, z: cz, r, a0, a1 }, poly) {
  for (let i = 0; i <= 24; i++)
    for (let k = 1; k <= 16; k++) {
      const a = a0 + ((a1 - a0) * i) / 24,
        q = (r * k) / 16,
        x = cx + Math.cos(a) * q,
        z = cz + Math.sin(a) * q;
      if (inside(it, x, z, 0.01) && inPoly(poly, x, z)) return true;
    }
  return false;
}

const CHAIR = /^(office_chair|chair|piano_bench)$/,
  DESK = /^(desk|standing_desk|dining_table|piano)$/;
const pairOk = (a, b) =>
  a.type === 'rug' ||
  b.type === 'rug' ||
  (a.type === 'monitor_arm' && b.type === 'monitor_arm') ||
  (CHAIR.test(a.type) && DESK.test(b.type)) ||
  (CHAIR.test(b.type) && DESK.test(a.type));

// Open compartment holding something small: clear height to the next board, otherwise null
function slot(p, o) {
  if (!SMALL.has(p.type) || !/^(cube_cabinet|bookcase)$/.test(o.type) || !inside(o, p.x / 100, p.z / 100)) return null;
  return cells(o, local(o, p.x / 100, p.z / 100)[0] * 100).find((k) => Math.abs(k.y - p.y) < 1)?.gap ?? null;
}

// Tall furniture up to 1 m in front of the AC unit stands in the airflow
function inAirflow(it, ac) {
  if ((it.y || 0) + it.h <= ac.y - 15 || (it.y || 0) >= ac.y + ac.h) return false;
  const a = rad(ac.r),
    c = Math.cos(a),
    s = Math.sin(a);
  for (let i = 0; i <= 10; i++)
    for (let k = 0; k <= 12; k++) {
      const u = (i / 10 - 0.5) * (ac.w / 100),
        v = ac.d / 200 + 0.02 + (k / 12) * 0.98;
      if (inside(it, ac.x / 100 + u * c - v * s, ac.z / 100 + u * s + v * c)) return true;
    }
  return false;
}

// Bounding rectangle of every occupied part, in m
const bounds = (it) =>
  bodies(it).map((b) => {
    const h = halfExtent(b);
    return [b.x / 100 - h.x, b.z / 100 - h.z, b.x / 100 + h.x, b.z / 100 + h.z];
  });
const hits = (it, list, e = 0.01) =>
  bounds(it).some((a) => list.some((b) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e));

// Returns a list of hints per furniture id
export function check(items, room) {
  const G = geo(),
    { W, L } = G,
    out = new Map();
  const note = (id, t) => out.set(id, [...(out.get(id) || []), t]);
  items.forEach((it, i) => {
    const y = it.y || 0,
      top = y + it.h,
      half = halfExtent(it),
      cx = it.x / 100,
      cz = it.z / 100;
    const air = G.slopeAt
      ? Math.min(...corners(it).map(([a, b]) => G.height(Math.max(0, Math.min(W, a)), Math.max(0, Math.min(L, b))))) *
        100
      : room.h;
    if (!G.r.outdoor && top > air + 0.1)
      note(
        it.id,
        `${Math.round((top - air) * 10) / 10} cm taller than ${G.slopeAt ? 'the sloped ceiling at this spot' : 'the room'}`,
      );
    if (half.x * 2 > W + 0.001 || half.z * 2 > L + 0.001) note(it.id, 'does not fit between the walls this way');
    const sill = inWindow(it, room);
    if (!IN_FRONT_OF_WINDOW.has(it.type))
      for (const t of new Set(
        G.swing
          .filter(
            (s) =>
              (s.door ? y < s.y1 * 100 : !sill && top > (s.y0 + SLAB) * 100 && y < s.y1 * 100) &&
              hitsSector(it, s, G.poly),
          )
          .map((s) => s.text),
      ))
        note(it.id, t);
    const e = 0.01;
    if (sill) note(it.id, 'stands in the window, move it before opening');
    if (
      !sill &&
      half.x * 2 <= W &&
      half.z * 2 <= L &&
      (cx - half.x < -e || cz - half.z < -e || cx + half.x > W + e || cz + half.z > L + e || hits(it, G.result))
    )
      note(it.id, 'sticks into the wall');
    if (y < 200 && G.blocked.length && hits(it, G.blocked)) note(it.id, 'stands in the stair area');
    if (!PLANTS.has(it.type) && !DESK.test(it.type) && !CHAIR.test(it.type) && !IN_FRONT_OF_WINDOW.has(it.type))
      for (const n of new Set(
        G.sockets
          .filter(
            (o) =>
              o.y * 100 > y &&
              o.y * 100 < top &&
              inside(it, ...o.e.pointAt(Math.min(o.e.len - 0.04, Math.max(0.04, o.u)), 0.04)),
          )
          .map((o) => o.name),
      ))
        note(it.id, `covers ${n}`);
    if (it.type === 'computer') {
      if (y < 1) note(it.id, 'stands on the floor');
      const a = rad(it.r),
        q = it.w / 200 + 0.3,
        gx = cx - Math.cos(a) * q,
        gz = cz - Math.sin(a) * q; // 30 cm in front of the glass side
      if (!inPoly(G.poly, gx, gz)) note(it.id, 'glass side faces the wall');
    }
    if (items.some((o) => o.type === 'ac_unit' && o !== it && inAirflow(it, o)))
      note(it.id, 'stands in the airflow of the AC');
    for (let k = i + 1; k < items.length; k++) {
      const b = items[k];
      if (pairOk(it, b)) continue;
      const gap = slot(it, b) ?? slot(b, it);
      if (gap !== null) {
        const p = SMALL.has(it.type) ? it : b;
        if (p.h > gap) note(p.id, 'too tall for this shelf compartment');
        continue;
      }
      if (overlap(it, b)) {
        note(it.id, `overlaps with ${b.name}`);
        note(b.id, `overlaps with ${it.name}`);
      }
    }
  });
  return out;
}
