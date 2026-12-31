// Turns the project file (cm) into the geometry of the house (m). Pure math without 3D, also runs in Node.
// Plan from above: x to the right, z down. Rooms are polygons of horizontal and vertical edges, clockwise from the top left corner.
// Wall 0 is the first edge. For a rectangle: 0 top, 1 right, 2 bottom, 3 left. Left and right on a wall always apply standing in the room, facing the wall.
import { WALL_ITEMS } from './catalog.js';

export const SLAB = 0.02,
  SKIRT = 0.055,
  REVEAL = 0.21;
// These lists always belong to the loaded project; setPlan() refills them
export const LEVELS = [],
  STOREY = {},
  ROOMS = [],
  ROOM = {},
  STAIRS = [],
  NEIGHBORS = [];
export const house = { north: 0, location: { lat: 51, lon: 10 }, roof: null, T: 0.36, facade: '#f4f3ee' };

const round = (v) => Math.round(v * 1e4) / 1e4;
export const numbers = (l) => [...new Set(l.map(round))].sort((a, b) => a - b);
export function inPoly(poly, x, z) {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) on = !on;
  }
  return on;
}
export const boundingRect = (p) => {
  const x = p.map((q) => q[0]),
    z = p.map((q) => q[1]);
  return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)];
};
export const area = (p) =>
  Math.abs(
    p.reduce((a, [x, z], i) => {
      const [u, w] = p[(i + 1) % p.length];
      return a + x * w - u * z;
    }, 0),
  ) / 2;

// Splits an area into rectangles: type(x, z) gives a key or null for every cell, equal neighbors are merged
export function rectsOf(xs, zs, type) {
  const drawers = [],
    out = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    let p = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const k = type((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
      if (k == null || k === false) p = null;
      else if (p && p.k === k) p.x1 = xs[i + 1];
      else drawers.push((p = { x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1], k }));
    }
  }
  for (const r of drawers) {
    const u = out.find((q) => q.k === r.k && q.x0 === r.x0 && q.x1 === r.x1 && q.z1 === r.z0);
    if (u) u.z1 = r.z1;
    else out.push(r);
  }
  return out;
}

function edgesOf(poly) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      d = [Math.sign(round(b[0] - a[0])), Math.sign(round(b[1] - a[1]))],
      n = [-d[1] || 0, d[0]];
    return { i, a, b, len, d, n, pointAt: (u, v = 0) => [a[0] + d[0] * u + n[0] * v, a[1] + d[1] * u + n[1] * v] };
  });
}
// What is behind a wall at position u: thickness t to the next room (to, edge) or to the outside
function behind(r, e, u) {
  const [px, pz] = e.pointAt(u);
  let best = null;
  for (const q of ROOMS)
    if (q.f === r.f)
      for (const k of q.edges) {
        if (k.n[0] !== -e.n[0] || k.n[1] !== -e.n[1]) continue;
        const t = -((k.a[0] - px) * e.n[0] + (k.a[1] - pz) * e.n[1]),
          v = (px - k.a[0]) * k.d[0] + (pz - k.a[1]) * k.d[1];
        if (t < -0.005 || t > 2 * house.T || v < 0 || v > k.len || (q === r && t < 0.02)) continue;
        if (!best || t < best.t) best = { t: Math.max(0, t), to: q.id, edge: k, v };
      }
  return best || { t: r.outdoor ? 0 : house.T, to: '', edge: null, v: 0 };
}
// Is the point part of a wall of this level? Outer walls surround the rooms with thickness T, between nearby rooms everything is wall
function inWall(f, x, z) {
  const T = house.T,
    da = ROOMS.filter((r) => r.f === f);
  if (da.some((r) => inPoly(r.poly, x, z))) return false;
  return da.some(
    (r) =>
      !r.outdoor &&
      r.edges.some((e) => {
        const u = (x - e.a[0]) * e.d[0] + (z - e.a[1]) * e.d[1],
          v = (x - e.a[0]) * e.n[0] + (z - e.a[1]) * e.n[1];
        return v <= 0 && v >= -T && u >= -T && u <= e.len + T;
      }),
  );
}

let geos = new Map(),
  active = '';
export const setActive = (id) => {
  active = id;
};

// Takes over a checked project (see format.js)
export function setPlan(p) {
  for (const l of [LEVELS, ROOMS, STAIRS, NEIGHBORS]) l.length = 0;
  for (const o of [STOREY, ROOM]) for (const k of Object.keys(o)) delete o[k];
  geos = new Map();
  Object.assign(house, {
    north: p.north,
    location: { lat: p.location.lat, lon: p.location.lon },
    T: p.outer_wall / 100,
    facade: p.facade,
  });
  let y = 0;
  p.levels.forEach((g, i) => {
    if (i) y += (p.levels[i - 1].height + p.levels[i - 1].slab) / 100;
    const s = { id: g.id, i, name: g.name, short: g.short, y: round(y), h: g.height / 100, slab: g.slab / 100 };
    LEVELS.push(s);
    STOREY[g.id] = s;
  });
  for (const r of p.rooms) {
    const poly = r.corners.map(([x, z]) => [x / 100, z / 100]),
      q = {
        id: r.id,
        f: r.level,
        name: r.name,
        poly,
        outdoor: !!r.outdoor,
        flooring: r.flooring,
        wall: r.wall_color,
        walls: r.walls || {},
        tiles: r.tiles || null,
        edges: edgesOf(poly),
        open: [],
        parts: [],
      };
    q.qm = area(poly);
    ROOMS.push(q);
    ROOM[r.id] = q;
  }
  for (const s of LEVELS) {
    const da = ROOMS.filter((r) => r.f === s.id && !r.outdoor),
      b = da.map((r) => boundingRect(r.poly)),
      T = house.T;
    s.outside = b.length
      ? [
          Math.min(...b.map((q) => q[0])) - T,
          Math.min(...b.map((q) => q[1])) - T,
          Math.max(...b.map((q) => q[2])) + T,
          Math.max(...b.map((q) => q[3])) + T,
        ]
      : null;
  }
  for (const n of p.neighbors)
    NEIGHBORS.push({
      x0: n.x / 100,
      x1: (n.x + n.width) / 100,
      z0: n.z / 100,
      z1: (n.z + n.length) / 100,
      eaves: Math.min(n.eaves, n.ridge_height - 1) / 100,
      ridgeY: n.ridge_height / 100,
      ridge: n.ridge,
    });
  for (const t of p.stairs) {
    const f = STOREY[t.level],
      top = LEVELS[f.i + 1];
    if (!top) continue;
    STAIRS.push({
      ...t,
      f: f.id,
      to: top.id,
      x0: t.x / 100,
      z0: t.z / 100,
      x1: (t.x + t.width) / 100,
      z1: (t.z + t.length) / 100,
      H: top.y - f.y,
    });
  }
  for (const w of p.wall_items) {
    const r = ROOM[w.room],
      e = r.edges[w.wall],
      type = WALL_ITEMS[w.type];
    if (!type.opening) {
      r.parts.push(w);
      continue;
    }
    const b = w.width / 100,
      u0 = w.pos / 100,
      m = u0 + b / 2,
      h = behind(r, e, m),
      P = e.pointAt(u0),
      Q = e.pointAt(u0 + b, -h.t);
    const o = {
      w,
      id: w.id,
      type: w.type,
      x0: Math.min(P[0], Q[0]),
      z0: Math.min(P[1], Q[1]),
      x1: Math.max(P[0], Q[0]),
      z1: Math.max(P[1], Q[1]),
      y0: w.bottom / 100,
      y1: (w.bottom + w.height) / 100,
      wide: b,
      thick: h.t,
      fl: w.panes || 1,
      inItems: w.opens !== 'outside',
      left: w.hinge !== 'right',
    };
    s2(r, e.i, { o, u0, u1: u0 + b, primary: true, inside: o.inItems, start: o.left });
    if (h.edge)
      s2(ROOM[h.to], h.edge.i, {
        o,
        u0: h.v - b / 2,
        u1: h.v + b / 2,
        primary: false,
        inside: !o.inItems,
        start: !o.left,
      });
  }
  const top = LEVELS.at(-1),
    d = p.roof;
  house.roof = null;
  if (top?.outside && d.type !== 'none') {
    const axis = d.ridge === 'x' ? 1 : 0,
      result = d.habitable && d.type !== 'flat',
      T = result ? house.T : 0,
      D = {
        type: d.type,
        axis,
        k: d.type === 'flat' ? 0 : Math.tan((d.pitch * Math.PI) / 180),
        lo: top.outside[axis] + T,
        hi: top.outside[axis + 2] - T,
        habitable: result,
        flip: !!d.flip,
        above: d.overhang / 100,
        thick: 0.24,
        color: d.color,
        f: top.id,
      };
    D.base = result ? d.knee_wall / 100 : top.h + (d.type === 'flat' ? 0 : top.slab);
    D.middle = (D.lo + D.hi) / 2;
    house.roof = D;
  }
}
const s2 = (r, i, s) => {
  (r.open[i] ||= []).push(s);
};

// Underside of the roof above the floor of the top level at x, z
export function roofUnderside(x, z) {
  const D = house.roof,
    v = D.axis ? z : x,
    a = v - D.lo,
    b = D.hi - v;
  return D.base + D.k * (D.type === 'gable' ? Math.min(a, b) : D.flip ? b : a);
}
export const slopeAt = (f) => !!house.roof?.habitable && house.roof.f === f;
// Positions along the roof axis where the underside of the roof changes at height cap or at the ridge
export function bendsAt(cap) {
  const D = house.roof,
    s = (cap - D.base) / D.k,
    l = [];
  if (!(D.k > 0)) return l;
  if (D.type === 'gable') {
    l.push(D.middle);
    if (s > 0 && s < (D.hi - D.lo) / 2) l.push(D.lo + s, D.hi - s);
  } else if (s > 0 && s < D.hi - D.lo) l.push(D.flip ? D.hi - s : D.lo + s);
  return l;
}

const linesOf = (f, axis, extra = []) => {
  const T = house.T;
  return numbers([
    ...ROOMS.filter((r) => r.f === f).flatMap((r) =>
      r.poly.flatMap((p) => (r.outdoor ? [p[axis]] : [p[axis] - T, p[axis], p[axis] + T])),
    ),
    ...extra,
  ]);
};
const allOpenings = (f) =>
  ROOMS.filter((r) => r.f === f).flatMap((r) =>
    r.open
      .flat()
      .filter((s) => s?.primary)
      .map((s) => s.o),
  );
// Walls of a level seen from above as rectangles; k = 'w' or the opening that sits there
export function wallRects(f, cap = 0) {
  const oe = allOpenings(f),
    kn = slopeAt(f) ? bendsAt(cap) : [],
    a = house.roof?.axis;
  return rectsOf(
    linesOf(f, 0, [...oe.flatMap((o) => [o.x0, o.x1]), ...(a === 0 ? kn : [])]),
    linesOf(f, 1, [...oe.flatMap((o) => [o.z0, o.z1]), ...(a === 1 ? kn : [])]),
    (x, z) => (inWall(f, x, z) ? oe.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) || 'w' : null),
  );
}
// Footprint of a level with walls, optionally with balconies, without the stairwells. extra = overhang
export function footprint(fs, { outdoor = false, cutouts = [], extra = 0 } = {}) {
  const da = ROOMS.filter((r) => fs.includes(r.f) && (outdoor || !r.outdoor)),
    T = house.T,
    inWalls = (x, z) =>
      da.some((r) => inPoly(r.poly, x, z)) ||
      da.some(
        (r) =>
          !r.outdoor &&
          r.edges.some((e) => {
            const u = (x - e.a[0]) * e.d[0] + (z - e.a[1]) * e.d[1],
              v = (x - e.a[0]) * e.n[0] + (z - e.a[1]) * e.n[1];
            return v <= 0 && v >= -T - extra && u >= -T - extra && u <= e.len + T + extra;
          }),
      );
  const L = (a) =>
    numbers([
      ...da.flatMap((r) => r.poly.flatMap((p) => (r.outdoor ? [p[a]] : [p[a] - T - extra, p[a], p[a] + T + extra]))),
      ...cutouts.flatMap((q) => [q[a], q[a + 2]]),
    ]);
  return rectsOf(L(0), L(1), (x, z) =>
    cutouts.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]) ? null : inWalls(x, z) ? 'g' : null,
  ).map((r) => [r.x0, r.z0, r.x1, r.z1]);
}
export const stairwell = (t) => [t.x0, t.z0, t.x1, t.z1];

// A room in its own coordinates: origin = top left corner of its bounding rectangle
export function geo(id = active) {
  if (geos.has(id)) return geos.get(id);
  const r = ROOM[id];
  if (!r) return null;
  const s = STOREY[r.f],
    [ox, oz, x1, z1] = boundingRect(r.poly),
    W = x1 - ox,
    L = z1 - oz,
    poly = r.poly.map(([x, z]) => [x - ox, z - oz]),
    roof = slopeAt(r.f) && !r.outdoor;
  const height = roof ? (x, z) => Math.max(0.05, Math.min(s.h, roofUnderside(x + ox, z + oz))) : () => s.h,
    kn = roof
      ? bendsAt(s.h)
          .map((v) => v - (house.roof.axis ? oz : ox))
          .filter((v) => v > 0.005 && v < (house.roof.axis ? L : W) - 0.005)
      : [];
  const xs0 = [0, W, ...(house.roof?.axis === 0 ? kn : [])],
    zs0 = [0, L, ...(house.roof?.axis === 1 ? kn : [])],
    H = roof ? Math.max(...xs0.flatMap((x) => zs0.map((z) => height(x, z)))) : s.h;
  const edges = edgesOf(poly).map((e) => {
    const R = r.edges[e.i],
      p = [0.04, 0.2, 0.4, 0.5, 0.6, 0.8, 0.96].map((k) => behind(r, R, e.len * k)),
      solid = p.filter((q) => q.t >= 0.02 || !q.to),
      d = solid.length ? solid.reduce((a, b) => (b.t < a.t ? b : a)) : p[0],
      own = d.to === id;
    Object.assign(e, {
      t: own ? d.t / 2 : d.t,
      to: d.to,
      own,
      landscape: !e.d[0],
      open: !solid.length,
      railing: r.outdoor && !d.to && s.i > 0,
      outdoor: r.outdoor && !d.to,
      rot: Math.atan2(-e.d[1], e.d[0]),
      r: ((Math.round((Math.atan2(-e.n[0], e.n[1]) * 180) / Math.PI) % 360) + 360) % 360,
      cutouts: [],
      sockets: [],
      pipes: [],
    });
    e.u = (x, z) => (x - e.a[0]) * e.d[0] + (z - e.a[1]) * e.d[1];
    e.dist = (x, z) => (x - e.a[0]) * e.n[0] + (z - e.a[1]) * e.n[1];
    // Height of the wall along u, plus the positions where the slope bends
    e.top = (u) => height(...e.pointAt(u));
    e.bendAt =
      roof && (house.roof.axis ? e.landscape : !e.landscape)
        ? kn.map((v) => (house.roof.axis ? e.u(0, v) : e.u(v, 0))).filter((u) => u > 0.005 && u < e.len - 0.005)
        : [];
    return e;
  });
  const swing = [];
  for (const e of edges)
    for (const q of r.open[e.i] || []) {
      const o = q.o,
        outdoor = Math.min(e.top(Math.max(0, q.u0)), e.top(Math.min(e.len, q.u1))) - 0.02,
        h = {
          ...o,
          id: o.id,
          u0: q.u0,
          u1: q.u1,
          y0: o.y0,
          y1: Math.max(o.y0 + 0.1, Math.min(o.y1, outdoor)),
          inside: q.inside,
          primary: q.primary,
          start: q.start,
          depth: Math.max(0.02, Math.min(REVEAL, o.thick - 0.09)),
        };
      e.cutouts.push(h);
      if (!q.inside) continue;
      const A = Math.atan2(e.d[1], e.d[0]),
        name = { window: 'the window', patio_door: 'the patio door', front_door: 'the front door' }[o.type];
      const add = (u, back, rad, start) => {
        const [x, z] = e.pointAt(u, -back);
        swing.push({
          x,
          z,
          r: rad,
          a0: start ? A : A + Math.PI,
          a1: A + Math.PI / 2,
          y0: back ? o.y0 : 0,
          y1: h.y1,
          door: !back,
          text: name ? `blocks ${name} from opening` : 'stands in the swing area of the door',
        });
      };
      if (o.type === 'door' || o.type === 'front_door') add(q.start ? h.u0 : h.u1, 0, o.wide, q.start);
      else if (o.type === 'window' || o.type === 'patio_door') {
        if (o.fl === 2) {
          add(h.u0 + 0.05, h.depth, o.wide / 2 - 0.09, true);
          add(h.u1 - 0.05, h.depth, o.wide / 2 - 0.09, false);
        } else add(q.start ? h.u0 + 0.05 : h.u1 - 0.05, h.depth, o.wide - 0.1, q.start);
      }
    }
  const sockets = [],
    pipes = [];
  for (const w of r.parts) {
    const e = edges[w.wall],
      u = w.pos / 100,
      [x, z] = e.pointAt(u);
    if (w.type === 'pipe') {
      const q = { w, e, u, medium: w.medium, y0: w.bottom / 100, y1: Math.min(w.top / 100, e.top(u)), name: w.name };
      e.pipes.push(q);
      pipes.push(q);
      continue;
    }
    const q = {
      w,
      k: w.type,
      e,
      u,
      x,
      z,
      y: w.bottom / 100,
      num: w.count || 1,
      name: { outlet: 'an outlet', network: 'the network socket', light_switch: 'the light switch' }[w.type],
    };
    e.sockets.push(q);
    sockets.push(q);
  }
  if (r.tiles)
    for (const e of edges)
      if (!e.open && !r.outdoor)
        e.tiles = [{ type: r.tiles.type, u0: 0, u1: e.len, h: r.tiles.height ? r.tiles.height / 100 : undefined }];
  for (const e of edges) e.tiles ||= [];
  // Gaps in the bounding rectangle that nothing may stick into
  const xs = numbers(poly.map((q) => q[0])),
    zs = numbers(poly.map((q) => q[1])),
    result = rectsOf(xs, zs, (x, z) => (inPoly(poly, x, z) ? null : 'a')).map((q) => [q.x0, q.z0, q.x1, q.z1]);
  const hits = (t) =>
      t.x0 < x1 - 0.02 &&
      t.x1 > ox + 0.02 &&
      t.z0 < z1 - 0.02 &&
      t.z1 > oz + 0.02 &&
      inPoly(r.poly, (Math.max(t.x0, ox) + Math.min(t.x1, x1)) / 2, (Math.max(t.z0, oz) + Math.min(t.z1, z1)) / 2),
    R = (t) => [Math.max(0, t.x0 - ox), Math.max(0, t.z0 - oz), Math.min(W, t.x1 - ox), Math.min(L, t.z1 - oz)];
  const up = STAIRS.filter((t) => t.f === r.f && hits(t)),
    down = STAIRS.filter((t) => t.to === r.f && hits(t));
  const G = {
    id,
    r,
    f: r.f,
    ox,
    oz,
    W,
    L,
    H,
    poly,
    edges,
    swing,
    sockets,
    pipes,
    result,
    height,
    slopeAt: roof,
    bendsAt: kn,
    axis: house.roof?.axis,
    stairsUp: up,
    stairsDown: down,
    cutouts: down.map(R),
    ceilings: up.map(R),
    blocked: [...up, ...down].map(R),
    window: edges.flatMap((e) =>
      e.cutouts.filter((h) => /window|patio_door|sliding_door/.test(h.type)).map((h) => ({ ...h, e })),
    ),
    isRect: poly.length === 4,
  };
  geos.set(id, G);
  return G;
}
// Sizes in cm for the furniture math
export const roomSize = (id) => {
  const G = geo(id);
  return { w: round(G.W * 100), l: round(G.L * 100), h: round(G.H * 100) };
};

// Basic errors in the plan, in words: overlapping rooms, openings that do not fit their wall, stairs outside
export function planErrors() {
  const out = [],
    say = (room, text) => out.push({ room, text });
  ROOMS.forEach((r, i) => {
    const e = 0.004,
      [x0, z0, x1, z1] = boundingRect(r.poly);
    for (const q of ROOMS.slice(i + 1)) {
      if (q.f !== r.f) continue;
      const b = boundingRect(q.poly);
      if (b[0] >= x1 - e || b[2] <= x0 + e || b[1] >= z1 - e || b[3] <= z0 + e) continue;
      const l = (a) => numbers([...r.poly, ...q.poly].map((p) => p[a])),
        xs = l(0),
        zs = l(1);
      if (
        rectsOf(xs, zs, (x, z) => (inPoly(r.poly, x, z) && inPoly(q.poly, x, z) ? 'x' : null)).some(
          (k) => k.x1 - k.x0 > e && k.z1 - k.z0 > e,
        )
      )
        say(r.id, `“${r.name}” and “${q.name}” overlap`);
    }
    r.edges.forEach((k, n) => {
      const l = (r.open[n] || []).slice().sort((a, b) => a.u0 - b.u0);
      for (const s of l)
        if (s.primary && (s.u0 < -0.001 || s.u1 > k.len + 0.001))
          say(
            r.id,
            `${WALL_ITEMS[s.o.type].name} in “${r.name}”, wall ${n}, extends past the wall (wall ${Math.round(k.len * 100)} cm, opening ${Math.round(s.u0 * 100)} to ${Math.round(s.u1 * 100)} cm)`,
          );
      for (let j = 1; j < l.length; j++)
        if (l[j].u0 < l[j - 1].u1 - 0.001 && l[j].o.y0 < l[j - 1].o.y1 && l[j].o.y1 > l[j - 1].o.y0)
          say(
            r.id,
            `Two openings in “${r.name}”, wall ${n}, overlap: ${WALL_ITEMS[l[j - 1].o.type].name} and ${WALL_ITEMS[l[j].o.type].name}`,
          );
    });
    for (const w of r.parts)
      if (w.pos / 100 > r.edges[w.wall].len + 0.001)
        say(r.id, `${WALL_ITEMS[w.type].name} in “${r.name}”, wall ${w.wall}, is outside the wall`);
  });
  for (const t of STAIRS)
    for (const [f, where] of [
      [t.f, 'bottom'],
      [t.to, 'top'],
    ])
      if (
        ![
          [t.x0, t.z0],
          [t.x1, t.z0],
          [t.x0, t.z1],
          [t.x1, t.z1],
        ].every(([x, z]) =>
          ROOMS.some(
            (r) =>
              r.f === f &&
              !r.outdoor &&
              inPoly(r.poly, x + Math.sign((t.x0 + t.x1) / 2 - x) * 0.01, z + Math.sign((t.z0 + t.z1) / 2 - z) * 0.01),
          ),
        )
      )
        say('', `The stairs “${t.id}” are not fully inside a room at the ${where} (${STOREY[f].name})`);
  return out;
}
export const compassName = (grad) =>
  ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][
    Math.round((((grad % 360) + 360) % 360) / 45) % 8
  ];
// Compass direction of a wall; r = rotation of the wall (0 top, 90 right, 180 bottom, 270 left)
export const wallDirection = (r) => compassName(house.north + r);
