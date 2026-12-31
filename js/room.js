// A room in 3D: walls with windows and doors, floor, ceiling, sockets, stairs. G comes from geo() in plan.js
import * as THREE from 'three';
import { MEDIA } from './catalog.js';
import { SKIRT, SLAB, inPoly, rectsOf, numbers } from './plan.js';
import { floorTexture, granite, wallTile } from './textures.js';
import { railing, wellRailing, stair } from './fixtures.js';
import { scaled } from './parts.js';

export const box = (x0, y0, z0, x1, y1, z1, mat, shadow = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.castShadow = m.receiveShadow = shadow;
  return m;
};
// Fits the top edge of a box to the roof slope; top(x, z) in coordinates of the parent
export function shear(mesh, top, y1, low = null) {
  const p = mesh.geometry.attributes.position,
    o = mesh.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + o.y,
      t = top(p.getX(i) + o.x, p.getZ(i) + o.z);
    if (Math.abs(y - y1) < 1e-4) p.setY(i, t - o.y);
    else if (low !== null) p.setY(i, t - low - o.y);
  }
  mesh.geometry.computeVertexNormals();
  return mesh;
}
// Own materials per wall: hidden walls no longer write color but still cast shadows.
const STRIP_STYLE = { 'tile-wood': '#80654f', 'tile-dark': '#4d4c4d', 'tile-gray': '#8b867f' };
export const wallMats = (color, floor) => ({
  dark: new THREE.MeshStandardMaterial({ color: '#3b3f46', roughness: 0.6 }),
  wall: new THREE.MeshStandardMaterial({ color, roughness: 0.96 }),
  shell: new THREE.MeshStandardMaterial({ color: '#dfe3ee', roughness: 1 }),
  cap: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  white: new THREE.MeshStandardMaterial({ color: '#fbfbfa', roughness: 0.45 }),
  front: new THREE.MeshStandardMaterial({ color: '#383e42', roughness: 0.55 }),
  stone: granite(),
  strip: new THREE.MeshStandardMaterial({ color: STRIP_STYLE[floor] || '#fbfbfa', roughness: 0.45 }),
  metal: new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.3, metalness: 0.9 }),
  pane: new THREE.MeshStandardMaterial({
    color: '#a9c6de',
    roughness: 0.25,
    emissive: '#7fa6c8',
    emissiveIntensity: 0.25,
  }),
  glass: new THREE.MeshStandardMaterial({ color: '#d8ecff', roughness: 0.05, transparent: true, opacity: 0.28 }),
});

// Frame profile of windows and front door: white inside, the outer k meters anthracite. -z is outside
const profile = (x0, y0, z0, x1, y1, z1, m, k) => [
  box(x0, y0, z0 + k, x1, y1, z1, m.white),
  box(x0, y0, z0, x1, y1, z0 + k, m.front),
];
const turnTo = (o, a) => {
  o.userData.set = (on) => {
    o.rotation.y = on ? a : 0;
  };
  return o;
};
function sash(w, h, dir, m) {
  // Sash with the hinge at the origin; dir = +1 runs toward +u, -1 toward -u
  const g = new THREE.Group(),
    f = 0.055,
    t = 0.05,
    X = (a, b) => (dir > 0 ? [a, b] : [-b, -a]);
  const add = (a, b, y0, y1, mat, z0 = -t, z1 = 0, sh = true) => {
    const [x0, x1] = X(a, b);
    g.add(box(x0, y0, z0, x1, y1, z1, mat, sh));
  };
  for (const [a, b, y0, y1] of [
    [0, f, 0, h],
    [w - f, w, 0, h],
    [f, w - f, 0, f],
    [f, w - f, h - f, h],
  ]) {
    const [x0, x1] = X(a, b);
    g.add(...profile(x0, y0, -t, x1, y1, 0, m, 0.021));
  }
  add(f, w - f, f, h - f, m.glass, -t / 2 - 0.004, -t / 2 + 0.004, false);
  add(w - 0.04, w - 0.018, h / 2 - 0.07, h / 2 + 0.05, m.metal, 0, 0.03);
  return g;
}

// Windows and glazed doors. o: u0, u1, y0, y1, type, fl, start, depth
function windowUnit(o, m) {
  const g = new THREE.Group(),
    r = o.depth,
    f = 0.05,
    d = 0.07,
    deep = o.y0 < 0.05,
    base = o.y0,
    y0 = deep ? base : base + SLAB,
    y1 = o.y1,
    pivots = [];
  if (!deep)
    g.add(
      scaled(box(o.u0, base, -r - d, o.u1, y0, 0, m.stone)),
      scaled(box(o.u0 - 0.03, base, 0, o.u1 + 0.03, y0, 0.03, m.stone)),
    );
  const frame = (a, b, c, e) => g.add(...profile(a, b, -r - d, c, e, -r, m, d / 2));
  frame(o.u0, y0, o.u0 + f, y1);
  frame(o.u1 - f, y0, o.u1, y1);
  frame(o.u0 + f, y0, o.u1 - f, y0 + f);
  frame(o.u0 + f, y1 - f, o.u1 - f, y1);
  const h = y1 - y0 - 2 * f + 0.02,
    mid = (o.u0 + o.u1) / 2;
  const place = (u, w, dir) => {
    const s = sash(w, h, dir, m);
    s.position.set(u, y0 + f - 0.01, -r + 0.012);
    turnTo(s, dir > 0 ? -1.45 : 1.45);
    pivots.push(s);
    g.add(s);
  };
  if (o.type === 'fixed_window')
    g.add(box(o.u0 + f, y0 + f, -r - d / 2 - 0.004, o.u1 - f, y1 - f, -r - d / 2 + 0.004, m.glass, false));
  else if (o.type === 'sliding_door') {
    // fixed part on the left, sliding part on the right
    const w = mid - o.u0 - f + 0.04;
    for (const [k, u] of [
      [0, o.u0 + f],
      [1, mid - 0.04],
    ]) {
      const s = sash(w, h, 1, m);
      s.position.set(u, y0 + f - 0.01, -r + (k ? 0.03 : -0.03));
      if (k) {
        s.userData.set = (on) => {
          s.position.x = on ? o.u0 + f + 0.06 : u;
        };
        pivots.push(s);
      }
      g.add(s);
    }
  } else if (o.type === 'tilt_window') {
    frame(mid - 0.04, y0 + f, mid + 0.04, y1 - f);
    for (const u of [o.u0 + f - 0.01, mid + 0.03]) {
      const s = sash(mid - 0.04 - o.u0 - f + 0.02, h, 1, m);
      s.position.set(u, y0 + f - 0.01, -r + 0.012);
      s.userData.set = (on) => {
        s.rotation.x = on ? 0.16 : 0;
      };
      pivots.push(s);
      g.add(s);
    }
  } else if (o.fl === 2) {
    if (o.type === 'window') frame(mid - 0.04, y0 + f, mid + 0.04, y1 - f);
    const post = o.type === 'window' ? 0.04 : 0.005;
    place(o.u0 + f - 0.01, mid - post - o.u0 - f + 0.02, 1);
    place(o.u1 - f + 0.01, mid - post - o.u0 - f + 0.02, -1);
  } else place(o.start ? o.u0 + f - 0.01 : o.u1 - f + 0.01, o.u1 - o.u0 - 2 * f + 0.02, o.start ? 1 : -1);
  return { g, pivots };
}

function doorUnit(o, t, m) {
  const g = new THREE.Group(),
    l = 0.022,
    c = 0.065,
    { u0, y1: h, start } = o,
    w = o.u1 - u0,
    house = o.type === 'front_door',
    leaves = house ? m.front : m.white,
    back = house ? -Math.max(0.02, o.depth - 0.03) : 0;
  g.add(
    box(u0, 0, -t, u0 + l, h, 0, m.white),
    box(u0 + w - l, 0, -t, u0 + w, h, 0, m.white),
    box(u0, h - l, -t, u0 + w, h, 0, m.white),
  );
  const strip = (z0, z1) =>
    g.add(
      box(u0 - c + l, 0, z0, u0 + l, h + c - l, z1, m.white),
      box(u0 + w - l, 0, z0, u0 + w + c - l, h + c - l, z1, m.white),
      box(u0 + l, h - l, z0, u0 + w - l, h + c - l, z1, m.white),
    );
  if (!house) {
    strip(0, 0.012);
    strip(-t - 0.012, -t);
  }
  if (o.type === 'passage') return { g, pivots: [] };
  const leaf = new THREE.Group(),
    lw = w - 2 * l,
    X = (a, b, y0, y1, z0, z1, mat) =>
      leaf.add(start ? box(a, y0, z0, b, y1, z1, mat) : box(-b, y0, z0, -a, y1, z1, mat));
  X(0, lw, 0.006, h - l, -0.04, 0, leaves);
  if (house) {
    // dark frame outside, white inside with four glass panes above each other
    for (const [a, b, y0, y1] of [
      [u0, u0 + 0.06, 0, h],
      [u0 + w - 0.06, u0 + w, 0, h],
      [u0 + 0.06, u0 + w - 0.06, h - 0.06, h],
    ])
      g.add(box(a, y0, back - 0.085, b, y1, back - 0.044, m.front));
    X(0.01, lw - 0.01, 0.01, h - l - 0.004, 0, 0.004, m.white);
    const c0 = lw / 2,
      n = 4,
      k = (h - 0.6) / n;
    for (let i = 0; i < n; i++) {
      const y = 0.35 + i * k;
      X(c0 - 0.09, c0 + 0.09, y, y + k - 0.1, 0.003, 0.0055, m.pane);
      X(c0 - 0.09, c0 + 0.09, y, y + k - 0.1, -0.0415, -0.039, m.pane);
    }
  }
  for (const s of [1, -1]) {
    const q = (a, b) => (s > 0 ? [a, b] : [-0.04 - b, -0.04 - a]);
    X(lw - 0.075, lw - 0.045, 0.93, 1.13, ...q(0, 0.008), m.metal);
    X(lw - 0.18, lw - 0.05, 1.045, 1.065, ...q(0.035, 0.053), m.metal);
    X(lw - 0.07, lw - 0.05, 1.045, 1.065, ...q(0, 0.05), m.metal);
  }
  leaf.position.set(start ? u0 + l : u0 + w - l, 0, back || 0.014);
  turnTo(leaf, start ? -1.5 : 1.5);
  g.add(leaf);
  return { g, pivots: [leaf] };
}
// Builds an opening in wall coordinates: u along the wall, z = 0 inner edge, wall from -t to 0. If it opens to the other side, it is mirrored
export function buildOpening(h, m) {
  const t = Math.max(0.03, h.thick),
    smooth = /^(door|front_door|passage)$/.test(h.type),
    o = h.inside ? h : { ...h, u0: -h.u1, u1: -h.u0, start: !h.start };
  const unit = smooth ? doorUnit(o, t, m) : windowUnit(o, m);
  if (!h.inside) {
    unit.g.position.z = -t;
    unit.g.rotation.y = Math.PI;
  }
  return unit;
}

function plate(g, o, m) {
  const s = 0.041,
    { y } = o;
  for (let i = 0; i < o.num; i++) {
    const u = o.u + (i - (o.num - 1) / 2) * 0.071;
    g.add(box(u - s, y - s, 0, u + s, y + s, 0.009, m.white));
    if (o.k === 'outlet') {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.002, 28), m.dark);
      c.rotation.x = Math.PI / 2;
      c.position.set(u, y, 0.0095);
      g.add(c);
    } else if (o.k === 'network')
      g.add(
        box(u - 0.019, y - 0.008, 0.009, u - 0.003, y + 0.006, 0.0105, m.dark, false),
        box(u + 0.003, y - 0.008, 0.009, u + 0.019, y + 0.006, 0.0105, m.dark, false),
      );
    else g.add(box(u - 0.032, y - 0.032, 0.009, u + 0.032, y + 0.032, 0.013, m.white));
  }
}
// Wall tiles of an edge, around doors and windows. H = top edge of the wall or cut height, top(u) = height at a position
export function tiles(g, e, m, H) {
  for (const f of e.tiles) {
    const k = `tile ${f.type}`;
    m[k] ||= wallTile(f.type);
    const item = (u0, u1, a, b) => {
      if (u1 - u0 < 0.004 || b - a < 0.004) return;
      const q = scaled(box(u0, a, 0, u1, b, 0.004, m[k]));
      shear(q, (u) => Math.max(a, Math.min(b, e.top(u))), b);
      q.castShadow = false;
      g.add(q);
    };
    const h = Math.min(H, f.h ?? H),
      fill = (u0, u1, a, b) => {
        const l = numbers([u0, u1, ...e.bendAt.filter((u) => u > u0 && u < u1)]);
        for (let i = 1; i < l.length; i++) item(l[i - 1], l[i], a, b);
      };
    let u = f.u0;
    for (const l of [...e.cutouts].sort((a, b) => a.u0 - b.u0)) {
      fill(u, l.u0, 0, h);
      const a = Math.max(l.u0, f.u0),
        b = Math.min(l.u1, f.u1);
      fill(a, b, 0, Math.min(h, l.y0));
      fill(a, b, l.y1, h);
      u = Math.max(u, b);
    }
    fill(u, f.u1, 0, h);
  }
}
export function drawPipes(G) {
  const root = new THREE.Group();
  for (const q of G.pipes) {
    const [, color, r] = MEDIA[q.medium],
      m = new THREE.MeshBasicMaterial({ color: color, toneMapped: false }),
      [x, z] = q.e.pointAt(q.u, 0.014);
    let g = root.children.find((k) => k.userData.e === q.e);
    if (!g) {
      g = new THREE.Group();
      g.userData.e = q.e;
      root.add(g);
    }
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(0.02, q.y1 - q.y0), 14), m);
    c.position.set(x, (q.y0 + q.y1) / 2, z);
    g.add(c);
    if (r < 0.03 && q.y1 < q.e.top(q.u) - 0.05) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r * 1.9, 16, 10), m);
      s.position.set(x, q.y1, z);
      g.add(s);
    }
  }
  return root;
}

// Floor in the shape of the room without the stairwell. UV runs across the bounding rectangle so that the pattern is continuous
export function flooring(G, id) {
  const { W, L, poly, cutouts } = G,
    xs = numbers([...poly.map((p) => p[0]), ...cutouts.flatMap((q) => [q[0], q[2]])]),
    zs = numbers([...poly.map((p) => p[1]), ...cutouts.flatMap((q) => [q[1], q[3]])]),
    pos = [],
    uv = [],
    normals = [];
  for (const q of rectsOf(xs, zs, (x, z) =>
    inPoly(poly, x, z) && !cutouts.some((l) => x > l[0] && x < l[2] && z > l[1] && z < l[3]) ? 'b' : null,
  ))
    for (const [x, z] of [
      [q.x0, q.z0],
      [q.x0, q.z1],
      [q.x1, q.z1],
      [q.x0, q.z0],
      [q.x1, q.z1],
      [q.x1, q.z0],
    ]) {
      pos.push(x, 0, z);
      uv.push(x / W, 1 - z / L);
      normals.push(0, 1, 0);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const f = new THREE.Mesh(
    geo,
    id ? floorTexture(id, W, L) : new THREE.MeshStandardMaterial({ color: '#cfd6ea', roughness: 1 }),
  );
  f.receiveShadow = true;
  return f;
}

export function buildRoom(G) {
  const { W, L, H, r } = G,
    root = new THREE.Group(),
    walls = [],
    pivots = [],
    whiteC = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    glass = new THREE.MeshBasicMaterial({ color: '#8fb1ff' }),
    rot = new THREE.MeshBasicMaterial({ color: '#ff8a6c' });
  // shaft: only visible when looking around in the room. Looking through a stairwell shows a plain wall there instead of sky
  const shaft = new THREE.Group();
  root.add(shaft);
  const n = G.edges.length,
    thick = (e) => (e.open || e.outdoor ? 0 : e.t);

  for (const e of G.edges) {
    if (e.open) continue;
    const g = new THREE.Group(),
      cut = new THREE.Group(),
      t = e.t;
    g.position.set(e.a[0], 0, e.a[1]);
    g.rotation.y = e.rot;
    cut.position.copy(g.position);
    cut.rotation.y = e.rot;
    if (e.outdoor) {
      if (e.railing) {
        const q = railing(e.len);
        q.position.set(e.len / 2, 0, 0.03);
        g.add(q);
        root.add(g);
      }
      continue;
    }
    const m = wallMats(r.walls[e.i] || r.wall, r.flooring),
      prev = G.edges[(e.i + n - 1) % n],
      next = G.edges[(e.i + 1) % n],
      convex = (a, b) => a.d[0] * b.d[1] - a.d[1] * b.d[0] > 0;
    // Close outer corners: only the horizontal walls extend past the corner, and only at convex corners
    const e0 = !e.landscape && convex(prev, e) ? thick(prev) : 0,
      e1 = !e.landscape && convex(e, next) ? thick(next) : 0,
      top = (u) => e.top(Math.max(0, Math.min(e.len, u)));
    const seg = (u0, u1, a, b) => {
      if (u1 - u0 < 0.002 || b - a < 0.002) return;
      const atTop = b > H - 0.001,
        ps = atTop ? numbers([u0, u1, ...e.bendAt.filter((u) => u > u0 && u < u1)]) : [u0, u1];
      for (let i = 1; i < ps.length; i++) {
        const q = box(ps[i - 1], a, -t, ps[i], b, 0, [
          m.wall,
          m.wall,
          atTop ? m.cap : m.wall,
          m.wall,
          m.wall,
          e.own ? m.wall : m.shell,
        ]);
        if (G.slopeAt && atTop) shear(q, (u) => Math.max(a + 0.001, top(u)), b);
        g.add(q);
      }
    };
    // Baseboard only where there is floor, not at the stairwell
    const gapsIn = G.cutouts
      .map(([x0, z0, x1, z1]) =>
        [
          [x0, z0],
          [x1, z0],
          [x1, z1],
          [x0, z1],
        ]
          .filter((p) => Math.abs(e.dist(...p)) < 0.05)
          .map((p) => e.u(...p)),
      )
      .filter((l) => l.length > 1)
      .map((l) => [Math.min(...l), Math.max(...l)]);
    const skirt = (u0, u1) => {
      if (r.outdoor || e.tiles.length) return;
      let u = u0;
      for (const [a, b] of [...gapsIn.sort((p, q) => p[0] - q[0]), [u1, u1]]) {
        const z = Math.min(a, u1);
        if (z - u > 0.01) g.add(box(u, 0, 0, z, SKIRT, 0.014, m.strip));
        u = Math.max(u, b);
      }
    };
    const foot = (u0, u1, mat, z0 = -t, z1 = 0, y = 0.012) =>
      u1 - u0 > 0.001 && cut.add(box(u0, 0.001, z0, u1, y, z1, mat, false));
    let u = -e0,
      su = 0;
    for (const h of [...e.cutouts].sort((a, b) => a.u0 - b.u0)) {
      seg(u, h.u0, 0, H);
      foot(u, h.u0, whiteC);
      seg(h.u0, h.u1, 0, h.y0);
      seg(h.u0, h.u1, h.y1, H);
      u = h.u1;
      if (/^(door|front_door|passage)$/.test(h.type)) foot(h.u0, h.u1, rot);
      else {
        foot(h.u0, h.u1, glass);
        foot(
          h.u0,
          h.u1,
          whiteC,
          h.inside ? -h.depth - 0.05 : -t + h.depth,
          h.inside ? -h.depth : -t + h.depth + 0.05,
          0.016,
        );
      }
      if (h.y0 < 0.05) {
        skirt(su, h.u0 - 0.045);
        su = h.u1 + 0.045;
      }
      const unit = buildOpening(h, m);
      g.add(unit.g);
      pivots.push(...unit.pivots);
    }
    seg(u, e.len + e1, 0, H);
    foot(u, e.len + e1, whiteC);
    skirt(su, e.len);
    tiles(g, e, m, H);
    for (const o of e.sockets) plate(g, o, m);
    root.add(g, cut);
    walls.push({ e, own: e.own, mats: Object.values(m), out: (p) => e.dist(p.x, p.z) < 0 });
  }

  const plinth = flooring(G, null);
  plinth.position.y = -0.004;
  plinth.material.side = THREE.DoubleSide;
  root.add(plinth, flooring(G, r.flooring));
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#fbfbf9', roughness: 1 });
  if (!r.outdoor) {
    const xs = numbers([
        ...G.poly.map((p) => p[0]),
        ...G.ceilings.flatMap((q) => [q[0], q[2]]),
        ...(G.axis === 0 ? G.bendsAt : []),
      ]),
      zs = numbers([
        ...G.poly.map((p) => p[1]),
        ...G.ceilings.flatMap((q) => [q[1], q[3]]),
        ...(G.axis === 1 ? G.bendsAt : []),
      ]);
    const field = (x, z) => (G.slopeAt ? [...G.bendsAt].filter((k) => (G.axis ? z : x) > k).length : 0); // split at the bends of the slope
    for (const q of rectsOf(xs, zs, (x, z) =>
      inPoly(G.poly, x, z) && !G.ceilings.some((l) => x > l[0] && x < l[2] && z > l[1] && z < l[3])
        ? `d${field(x, z)}`
        : null,
    )) {
      const c = box(q.x0, H, q.z0, q.x1, H + 0.2, q.z1, ceilMat);
      if (G.slopeAt) shear(c, (x, z) => G.height(x, z) + 0.2, H + 0.2, 0.2);
      root.add(c);
    }
  }
  const inside = new THREE.MeshBasicMaterial({ color: '#d9d5cc', side: THREE.BackSide });
  for (const [a, b, c, d] of G.cutouts) shaft.add(box(a, -2.8, b, c, 0.001, d, inside, false));
  for (const [a, b, c, d] of G.ceilings) shaft.add(box(a, H - 0.001, b, c, H + 2.8, d, inside, false));
  const fixtures = new THREE.Group();
  root.add(fixtures);
  for (const t of G.stairsUp) {
    const k = stair(t);
    k.position.set(-G.ox, 0, -G.oz);
    fixtures.add(k);
  }
  for (const t of G.stairsDown) {
    const k = stair(t);
    k.position.set(-G.ox, -t.H, -G.oz);
    fixtures.add(k);
    const l = wellRailing(t, (x, z) => inPoly(r.poly, x, z));
    l.position.set(-G.ox, 0, -G.oz);
    fixtures.add(l);
  }
  const pipes = drawPipes(G);
  pipes.visible = false;
  root.add(pipes);

  // A piece of hallway wall behind open room doors
  const halls = G.edges
    .flatMap((e) => e.cutouts.filter((h) => /^(door|passage)$/.test(h.type)).map((h) => ({ e, h })))
    .map(({ e, h }) => {
      // In L-shaped rooms only as wide as it can be without sticking into the room itself
      const mu = (h.u0 + h.u1) / 2,
        extra = (s) => {
          let q = 0;
          while (q < 1.2 && !inPoly(G.poly, ...e.pointAt(mu + s * (q + 0.05), -h.thick - 1.42))) q += 0.05;
          return q;
        };
      const hall = box(
          mu - extra(-1),
          0,
          -h.thick - 1.45,
          mu + extra(1),
          H,
          -h.thick - 1.4,
          new THREE.MeshBasicMaterial({ color: '#d9d5cc' }),
          false,
        ),
        g = new THREE.Group();
      g.position.set(e.a[0], 0, e.a[1]);
      g.rotation.y = e.rot;
      g.add(hall);
      root.add(g);
      return g;
    });

  return {
    root,
    W,
    L,
    H,
    G,
    fixtures,
    pipes,
    setOpen(on) {
      for (const p of pivots) p.userData.set(on);
    },
    // mode 'plan' hides all walls, 'walk' shows all, 'orbit' depends on the camera
    cull(mode, cam) {
      const show = (mats, on) => {
        for (const m of mats) m.colorWrite = m.depthWrite = on;
      };
      for (const w of walls) show(w.mats, mode === 'walk' || (mode === 'orbit' && (w.own || !w.out(cam))));
      show([ceilMat], mode === 'walk');
      for (const g of pipes.children)
        g.visible = mode !== 'orbit' || g.userData.e.own || g.userData.e.dist(cam.x, cam.z) >= 0; // hide together with the wall
      for (const h of [...halls, shaft]) h.visible = mode === 'walk';
    },
    dispose() {
      root.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          if (m?.map && !m.map.userData.shared) m.map.dispose();
          m?.dispose();
        }
      });
      root.removeFromParent();
    },
  };
}
