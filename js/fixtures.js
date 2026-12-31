// Kitchen, bathroom, utilities, stairs and railings. Plain shapes in meters, the back faces -z at rotation 0.
import * as THREE from 'three';
import { B, C, R, add, mat, metal, rod, scaled, wood } from './parts.js';
import { front, handle } from './classics.js';
import { wallTile } from './textures.js';

const white = () => mat('#f7f8f8', { roughness: 0.25 }),
  lacquer = (c = '#f3f1ea') => mat(c, { roughness: 0.45 }),
  chrome = () => metal('#c3c7cd');

const build = {
  // Base cabinets with framed fronts. frontSide/backSide = [start, widths, type]
  kitchen(g, q) {
    const m = lacquer(q.c),
      dk = mat('#26272a', { roughness: 0.45, metalness: 0.4 }),
      t = 0.038,
      y0 = 0.1,
      zv = q.d / 2 - 0.03,
      H = q.h - t - y0,
      b0 = q.backSide ? -zv : -q.d / 2,
      deep = zv - b0;
    B(g, m, 0, y0, (zv + b0) / 2, q.w - 0.02, H, deep - 0.02);
    B(g, m, 0, 0, (zv + b0) / 2, q.w - 0.03, y0, deep - 0.1);
    const rowOf = ([x0, widths, type], z, um) => {
      const k = new THREE.Group();
      if (um) k.rotation.y = Math.PI;
      g.add(k);
      let x = x0;
      for (const b of widths) {
        const mx = (x + b / 2) * (um ? -1 : 1),
          parts = type === 'drawer' ? [0.36, 0.36, 0.28] : type === 'both' ? [0.8, 0.2] : [1];
        let y = y0;
        for (const a of parts) {
          front(k, m, mx, y + 0.002, z, b - 0.004, a * H - 0.004, true);
          handle(k, dk, mx, y + a * H - 0.05, z + 0.009, 0.16);
          y += a * H;
        }
        x += b;
      }
    };
    if (q.frontSide) rowOf(q.frontSide, zv - 0.01);
    if (q.backSide) rowOf(q.backSide, zv - 0.01, true);
    const top = wood(q.worktop);
    if (q.sink == null) B(g, top, 0, q.h - t, 0, q.w, t, q.d);
    else {
      // Farmhouse sink with a visible front, 80 cm wide
      const s = q.sink,
        sw = 0.8,
        v = white(),
        l = -q.w / 2,
        r = q.w / 2;
      B(g, top, (l + s - sw / 2) / 2, q.h - t, 0, s - sw / 2 - l, t, q.d);
      if (r - s - sw / 2 > 0.005) B(g, top, (s + sw / 2 + r) / 2, q.h - t, 0, r - s - sw / 2, t, q.d);
      B(g, top, s, q.h - t, -q.d / 2 + 0.05, sw, t, 0.1);
      B(g, v, s, q.h - 0.2, 0.07, sw, 0.2, q.d - 0.14);
      for (const e of [-1, 1]) B(g, mat('#cfd4d6', { roughness: 0.3 }), s + e * 0.19, q.h, 0.05, 0.34, 0.002, 0.34);
      rowOf([s - sw / 2, [0.4, 0.4], 'door'], zv - 0.01);
      for (const [x0, x1] of [
        [l, s - sw / 2],
        [s + sw / 2, r],
      ])
        if (x1 - x0 > 0.12) {
          const k = Math.max(1, Math.round((x1 - x0) / 0.6));
          rowOf([x0, Array(k).fill((x1 - x0) / k), 'both'], zv - 0.01);
        }
      const c = chrome();
      rod(g, c, [s, q.h, -0.2], [s, q.h + 0.4, -0.2], 0.013);
      rod(g, c, [s, q.h + 0.4, -0.2], [s, q.h + 0.4, 0], 0.011);
      rod(g, c, [s, q.h + 0.4, 0], [s, q.h + 0.22, 0], 0.015);
    }
    if (q.cooktop != null) {
      const hz = q.d > 0.7 ? 0.18 : 0;
      B(g, mat('#131417', { roughness: 0.12 }), q.cooktop, q.h, hz, 0.8, 0.005, 0.5);
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          C(g, mat('#3b3d42', { roughness: 0.3 }), q.cooktop + x * 0.2, q.h + 0.005, hz + z * 0.12, 0.09, 0.0008);
    }
  },
  tall_cabinet(g, q) {
    const m = lacquer(q.c),
      dk = mat('#26272a', { roughness: 0.45, metalness: 0.4 }),
      z = q.d / 2 - 0.02,
      f = (y, h, gy) => {
        front(g, m, 0, y + 0.002, z, q.w - 0.004, h - 0.004, true);
        handle(g, dk, 0, gy, z + 0.009, 0.18);
      };
    B(g, m, 0, 0.08, -0.015, q.w - 0.002, q.h - 0.08, q.d - 0.04);
    B(g, m, 0, 0, -0.04, q.w - 0.01, 0.08, q.d - 0.08);
    if (!q.oven) {
      f(0.08, 0.8, 0.84);
      f(0.88, q.h - 0.88, 0.92);
      return;
    }
    f(0.08, 0.3, 0.33);
    f(0.38, 0.25, 0.59);
    const s = metal('#b9bcc0'),
      y = 0.66;
    B(g, s, 0, y, z, q.w - 0.01, 0.59, 0.02);
    B(g, mat('#121316', { roughness: 0.12 }), 0, y + 0.02, z + 0.011, q.w - 0.05, 0.42, 0.003);
    rod(g, s, [-0.22, y + 0.45, z + 0.045], [0.22, y + 0.45, z + 0.045], 0.008);
    B(g, mat('#121316'), 0, y + 0.505, z + 0.011, 0.14, 0.045, 0.002);
    f(1.28, 0.42, 1.33);
    f(1.7, q.h - 1.7, 1.75);
  },
  // Top on the wall with two drawers below (carcass) or nothing; h = top edge of the top
  washbasin(g, q) {
    const isWood = q.edge,
      t = isWood ? 0.045 : 0.04,
      c = chrome(),
      v = white();
    if (q.basin === 'square') {
      const e = 0.07;
      B(g, v, 0, q.h - e, 0, q.w, e, q.d);
      B(g, mat('#dde2e4', { roughness: 0.2 }), 0, q.h, 0.04, q.w * 0.74, 0.0015, q.d * 0.56);
    } else B(g, isWood ? wood(q.worktop) : mat(q.worktop, { roughness: 0.55 }), 0, q.h - t, 0, q.w, t, q.d);
    if (q.carcass) {
      const k = wood(q.carcass),
        y1 = q.h - (q.basin === 'square' ? 0.07 : t),
        kh = 0.5;
      B(g, mat('#1d1a18'), 0, y1 - kh, -0.01, q.w - 0.03, kh, q.d - 0.05);
      for (const s of [-1, 1]) B(g, k, s * (q.w / 2 - 0.018), y1 - kh, -0.006, 0.018, kh, q.d - 0.03);
      B(g, k, 0, y1 - kh, -0.006, q.w - 0.02, 0.018, q.d - 0.03);
      for (const i of [0, 1]) B(g, k, 0, y1 - kh + i * 0.25 + 0.002, q.d / 2 - 0.018, q.w - 0.018, 0.228, 0.02);
    }
    if (q.basin === 'round') {
      const r = q.br,
        p = [
          [r * 0.45, 0],
          [r * 0.8, 0.045],
          [r, 0.13],
          [r - 0.012, 0.13],
          [r * 0.76, 0.055],
          [0.001, 0.02],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        b = new THREE.Mesh(new THREE.LatheGeometry(p, 48), v);
      v.side = THREE.DoubleSide;
      b.position.set(0, q.h, 0.03);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
      const ax = isWood ? -q.w / 2 + 0.08 : 0,
        az = isWood ? -q.d / 2 + 0.1 : -q.d / 2 + 0.045;
      rod(g, c, [ax, q.h, az], [ax, q.h + 0.27, az], 0.018);
      rod(g, c, [ax, q.h + 0.25, az], [isWood ? ax + 0.16 : 0, q.h + 0.23, isWood ? 0.0 : az + 0.13], 0.012);
      if (isWood) {
        rod(g, c, [0, q.h - t, 0.03], [0, q.h - 0.24, 0.03], 0.02);
        rod(g, c, [0, q.h - 0.2, 0.03], [0, q.h - 0.2, -q.d / 2], 0.014);
      }
    } else {
      rod(g, c, [0, q.h, -q.d * 0.38], [0, q.h + 0.13, -q.d * 0.38], 0.016);
      rod(g, c, [0, q.h + 0.12, -q.d * 0.38], [0, q.h + 0.1, -q.d * 0.1], 0.012);
    }
  },
  // Back on the wall: rail, shower head and hose, plus the niche as a dark area
  shower(g, q) {
    const c = chrome(),
      x = q.w * 0.2;
    rod(g, c, [x, 1.0, 0.03], [x, q.h - 0.05, 0.03], 0.01);
    rod(g, c, [x, 1.72, 0.04], [x - 0.02, 1.86, 0.2], 0.012);
    const k = C(g, c, 0, 0, 0, 0.055, 0.02);
    k.position.set(x - 0.02, 1.87, 0.22);
    k.rotation.x = 0.5;
    B(g, c, -q.w * 0.12, 1.02, 0, 0.12, 0.12, 0.03);
    add(
      g,
      new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-q.w * 0.12, 1.02, 0.03),
          new THREE.Vector3(x * 0.4, 0.1, 0.09),
          new THREE.Vector3(x, 1.72, 0.04),
        ),
        30,
        0.007,
        8,
      ),
      c,
      0,
      0,
      0,
    );
    B(g, mat('#2b2c2e', { roughness: 0.6 }), -q.w * 0.32, 1.28, -q.d / 2 + 0.001, 0.2, 0.3, 0.004);
  },
  glass(g, q) {
    const m = mat('#dcebf0', { transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1, depthWrite: false }),
      c = chrome();
    B(g, m, 0, 0.03, 0, q.w, q.h - 0.03, 0.008).castShadow = false;
    for (const s of [-1, 1]) B(g, c, s * (q.w / 2 - 0.006), 0.03, 0, 0.012, q.h - 0.03, 0.016);
    B(g, c, 0, 0.03, 0, q.w, 0.016, 0.016);
    if (q.door) B(g, c, q.w * 0.36, 1, 0, 0.03, 0.08, 0.06);
  },
  toilet(g, q) {
    const m = white();
    R(g, m, 0, 0.1, -0.03, q.w * 0.92, q.h - 0.12, q.d - 0.06, 0.12);
    R(g, m, 0, q.h - 0.045, 0, q.w, 0.045, q.d, 0.022);
    if (q.keyBtn) B(g, white(), 0, q.keyBtn, -q.d / 2 - 0.1, 0.24, 0.008, 0.14);
    else B(g, white(), 0, 0.92, -q.d / 2 + 0.006, 0.24, 0.16, 0.012);
  },
  tub(g, q) {
    const m = white(),
      t = 0.06;
    B(g, m, 0, 0, 0, q.w, 0.14, q.d);
    for (const s of [-1, 1]) {
      B(g, m, 0, 0, s * (q.d / 2 - t / 2), q.w, q.h, t);
      B(g, m, s * (q.w / 2 - t / 2), 0, 0, t, q.h, q.d);
    }
    if (q.fl) {
      const f = wallTile(q.fl);
      scaled(B(g, f, 0, 0, q.d / 2 + 0.004, q.w, q.h - 0.03, 0.012));
      for (const s of [-1, 1]) scaled(B(g, f, s * (q.w / 2 + 0.002), 0, 0, 0.012, q.h - 0.03, q.d));
    }
    C(g, chrome(), -q.w * 0.35, 0.14, 0, 0.03, 0.004);
  },
  flooring(g, q) {
    if (q.fl) {
      scaled(B(g, wallTile(q.fl), 0, 0.002, 0, q.w, q.h, q.d));
      if (q.groove) B(g, mat('#3a3a3b', { metalness: 0.4 }), 0, q.h + 0.002, q.groove, q.w - 0.06, 0.002, 0.06);
      return;
    }
    B(g, mat('#e3e7ea', { roughness: 0.3 }), 0, 0.002, 0, q.w, q.h, q.d);
    C(g, chrome(), 0, q.h + 0.002, 0, 0.05, 0.002);
  },
  heating(g, q) {
    const m = white();
    for (const x of [-1, 1]) rod(g, m, [x * (q.w / 2 - 0.02), 0, 0], [x * (q.w / 2 - 0.02), q.h, 0], 0.016);
    for (let i = 0; i <= 16; i++)
      if (i % 6 !== 5)
        rod(
          g,
          m,
          [-q.w / 2 + 0.02, 0.05 + (i / 16) * (q.h - 0.1), 0.012],
          [q.w / 2 - 0.02, 0.05 + (i / 16) * (q.h - 0.1), 0.012],
          0.011,
        );
  },
  boiler(g, q) {
    C(g, mat('#f2f3f3', { roughness: 0.35 }), 0, 0.04, 0, q.w / 2, q.h - 0.04, q.w / 2, 48);
    C(g, metal('#4b4e54'), 0, 0, 0, q.w / 2 - 0.03, 0.04);
  },
  wm(g, q) {
    const v = white();
    B(g, v, 0, 0, 0, q.w, q.h, q.d - 0.02);
    for (const [r, t, c] of [
      [0.21, 0.03, '#f4f5f5'],
      [0.155, 0.034, '#3c4048'],
    ]) {
      const k = C(g, mat(c, { roughness: 0.2 }), 0, 0, 0, r, t);
      k.rotation.x = Math.PI / 2;
      k.position.set(0, q.h * 0.46, q.d / 2 - 0.01 + t / 2);
    }
    B(g, mat('#e3e6e8'), 0, q.h - 0.13, q.d / 2 - 0.009, q.w - 0.03, 0.1, 0.004);
    B(g, mat('#2a2c30'), 0.12, q.h - 0.1, q.d / 2 - 0.006, 0.08, 0.035, 0.004);
  },
  railing(g, q) {
    const m = q.darker ? mat('#2a2b2e', { roughness: 0.5, metalness: 0.4 }) : metal('#a7adb6'),
      n = Math.max(1, Math.round(q.w / 0.12));
    for (let i = 0; i <= n; i++)
      B(g, m, -q.w / 2 + (i / n) * q.w, 0, 0, i % 8 && i < n ? 0.012 : 0.03, q.h - 0.02, 0.012);
    B(g, q.darker ? wood('#5f4230') : m, 0, q.h - 0.03, 0, q.w, 0.04, 0.045);
    B(g, m, 0, 0.08, 0, q.w, 0.02, 0.02);
  },
};

// The same parts as furniture types for the catalog. Extra fields: sink and cooktop = position in cm from the center (leave out = none), worktop = color of the worktop
const parts = (w, ideal) => {
    const n = Math.max(1, Math.round(w / ideal));
    return Array(n).fill(w / n);
  },
  hex = (c, f) => (/^#[0-9a-f]{6}$/i.test(c) ? c : f),
  cm = (v, w) => (Number.isFinite(v) ? Math.max(-w / 2 + 0.42, Math.min(w / 2 - 0.42, v / 100)) : null);
export const buildFixtures = {
  kitchen_counter(g, w, d, h, c, it) {
    const sink = cm(it.sink, w),
      cooktop = cm(it.cooktop, w);
    build.kitchen(g, {
      w,
      d,
      h,
      c,
      worktop: hex(it.worktop, '#96704c'),
      sink,
      cooktop,
      frontSide: sink == null ? [-w / 2, parts(w, 0.6), 'both'] : null,
      sides: sink,
    });
  },
  kitchen_island(g, w, d, h, c, it) {
    build.kitchen(g, {
      w,
      d,
      h,
      c,
      worktop: hex(it.worktop, '#96704c'),
      sink: null,
      cooktop: it.cooktop === undefined ? 0 : cm(it.cooktop, w),
      frontSide: [-w / 2, parts(w, 0.6), 'drawer'],
      backSide: [-w / 2, parts(w, 0.6), 'door'],
    });
  },
  tall_kitchen_cabinet(g, w, d, h, c, it) {
    build.tall_cabinet(g, { w, d, h, c, oven: it.oven !== false && h > 1.9 });
  },
  wall_cabinet(g, w, d, h, c) {
    const m = lacquer(c),
      n = parts(w, 0.6),
      dk = mat('#26272a', { roughness: 0.45, metalness: 0.4 });
    B(g, m, 0, 0, -0.01, w, h, d - 0.02);
    n.forEach((b, i) => {
      const x = -w / 2 + (i + 0.5) * b;
      front(g, m, x, 0.002, d / 2 - 0.009, b - 0.004, h - 0.004, true);
      handle(g, dk, x + (i % 2 ? -1 : 1) * (b / 2 - 0.045), 0.14, d / 2, 0.14, true);
    });
  },
  toilet(g, w, d, h) {
    build.toilet(g, { w, d, h });
  },
  washbasin(g, w, d, h, c, it) {
    build.washbasin(g, {
      w,
      d,
      h,
      worktop: hex(it.worktop, '#f7f8f8'),
      carcass: c,
      basin: it.basin === 'square' ? 'square' : 'round',
      br: Math.min(0.21, w * 0.3, d * 0.42),
    });
  },
  bathtub(g, w, d, h) {
    build.tub(g, { w, d, h });
  },
  // Entrance at the front, glass on the right and on half of the front; it.glass = false leaves out the panels
  shower_cabin(g, w, d, h, c, it) {
    build.flooring(g, { w, d, h: 0.03 });
    const k = new THREE.Group();
    k.position.z = -d / 2 + 0.02;
    g.add(k);
    build.shower(k, { w: Math.min(0.9, w), d: 0.04, h });
    if (it.glass === false) return;
    const s = new THREE.Group();
    s.position.x = (it.left ? -1 : 1) * (w / 2 - 0.008);
    s.rotation.y = Math.PI / 2;
    g.add(s);
    build.glass(s, { w: d, h: h - 0.05 });
    const v = new THREE.Group();
    v.position.set((it.left ? -1 : 1) * w * 0.25, 0, d / 2 - 0.008);
    g.add(v);
    build.glass(v, { w: w / 2, h: h - 0.05 });
  },
  towel_radiator(g, w, d, h) {
    build.heating(g, { w, d, h });
  },
  washing_machine(g, w, d, h) {
    build.wm(g, { w, d, h });
  },
  water_tank(g, w, d, h) {
    build.boiler(g, { w, d, h });
  },
};
export function railing(w, h = 0.95) {
  const g = new THREE.Group();
  build.railing(g, { w, d: 0.05, h, darker: true });
  return g;
}

// Stairs in house coordinates, y = 0 is the floor of the lower level. direction = where the first step leads.
// Own axes: a runs in the walking direction, b across it to the right
export function stairSize(t) {
  const [d, s, o] = {
      top: [
        [0, -1],
        [1, 0],
        [t.x0, t.z1],
      ],
      right: [
        [1, 0],
        [0, 1],
        [t.x0, t.z0],
      ],
      bottom: [
        [0, 1],
        [-1, 0],
        [t.x1, t.z0],
      ],
      left: [
        [-1, 0],
        [0, -1],
        [t.x1, t.z1],
      ],
    }[t.direction],
    landscape = d[0] !== 0;
  const LL = landscape ? t.x1 - t.x0 : t.z1 - t.z0,
    BB = landscape ? t.z1 - t.z0 : t.x1 - t.x0,
    n = t.steps || Math.max(3, Math.round(t.H / 0.18)),
    h = t.H / n,
    P = (a, b) => [o[0] + d[0] * a + s[0] * b, o[1] + d[1] * a + s[1] * b],
    steps = [];
  const R = (a0, a1, b0, b1, k) => {
    const [x0, z0] = P(a0, b0),
      [x1, z1] = P(a1, b1);
    steps.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y: k * h });
  };
  let away;
  if (t.type === 'straight') {
    const m = n - 1,
      l = LL / m;
    for (let i = 0; i < m; i++) R(i * l, (i + 1) * l, 0, BB, i + 1);
    away = [
      { a0: 0, a1: LL, b: BB - 0.04, y0: h, y1: (m + 1) * h },
      { a0: 0, a1: LL, b: 0.04, y0: h, y1: (m + 1) * h },
    ];
  } else {
    // Up on one half, across a landing, back on the other. Turning left means the first flight is on the right
    const b = (BB - 0.1) / 2,
      deep = Math.min(b, LL * 0.45),
      m1 = Math.floor((n - 2) / 2),
      m2 = n - 2 - m1,
      l = (LL - deep) / Math.max(m1, m2),
      right = t.turn !== 'right',
      B1 = right ? [BB - b, BB] : [0, b],
      B2 = right ? [0, b] : [BB - b, BB],
      a0 = LL - deep - m1 * l;
    for (let i = 0; i < m1; i++) R(a0 + i * l, a0 + (i + 1) * l, ...B1, i + 1);
    R(LL - deep, LL, 0, BB, m1 + 1);
    for (let i = 0; i < m2; i++) R(LL - deep - (i + 1) * l, LL - deep - i * l, ...B2, m1 + 2 + i);
    away = [
      { a0, a1: LL - deep, b: right ? BB - b : b, y0: h, y1: (m1 + 1) * h },
      { a0: LL - deep, a1: LL - deep - m2 * l, b: right ? b : BB - b, y0: (m1 + 2) * h, y1: n * h },
    ];
  }
  return { P, steps, away, h, LL, BB, n };
}
export function stair(t) {
  const { P, steps, away, h } = stairSize(t),
    g = new THREE.Group(),
    isWood = wood('#8a6248'),
    plaster = mat('#f0efeb', { roughness: 0.9 }),
    m = mat('#2a2b2e', { roughness: 0.5, metalness: 0.4 });
  for (const s of steps) {
    const cx = (s.x0 + s.x1) / 2,
      cz = (s.z0 + s.z1) / 2,
      w = s.x1 - s.x0,
      d = s.z1 - s.z0;
    B(g, isWood, cx, s.y - 0.04, cz, w, 0.04, d);
    const u = Math.max(0, s.y - 0.04 - h * 1.6);
    B(g, plaster, cx, u, cz, w - 0.002, s.y - 0.04 - u, d - 0.002);
  }
  // Railing along the flights
  for (const l of away) {
    const at = (k, dy) => {
        const [x, z] = P(l.a0 + (l.a1 - l.a0) * k, l.b);
        return [x, l.y0 + (l.y1 - l.y0) * k + dy, z];
      },
      len = Math.abs(l.a1 - l.a0),
      n = Math.max(1, Math.round(len / 0.14));
    rod(g, isWood, at(0, 0.9), at(1, 0.9), 0.021);
    for (let i = 0; i <= n; i++) rod(g, m, at(i / n, i % n ? 0.02 : -0.02), at(i / n, 0.9), 0.006);
  }
  return g;
}
// Railing around the stairwell on the level above, the exit stays open. inside(x, z) tells whether there is floor
export function wellRailing(t, inside) {
  const { P, LL, BB } = stairSize(t),
    g = new THREE.Group(),
    halfWall = (BB - 0.1) / 2,
    exitEdge = t.type === 'straight' ? null : t.turn !== 'right' ? [halfWall, BB] : [0, BB - halfWall];
  const sides = [
    [
      [0, 0],
      [LL, 0],
      [0, -1],
    ],
    [
      [0, BB],
      [LL, BB],
      [0, 1],
    ],
    ...(t.type === 'straight'
      ? [
          [
            [0, 0],
            [0, BB],
            [-1, 0],
          ],
        ]
      : [
          [
            [0, exitEdge[0]],
            [0, exitEdge[1]],
            [-1, 0],
          ],
          [
            [LL, 0],
            [LL, BB],
            [1, 0],
          ],
        ]),
  ];
  for (const [a, b, n] of sides) {
    const [mx, mz] = P((a[0] + b[0]) / 2 + n[0] * 0.15, (a[1] + b[1]) / 2 + n[1] * 0.15);
    if (!inside(mx, mz)) continue;
    const p = P(a[0] + n[0] * 0.03, a[1] + n[1] * 0.03),
      q = P(b[0] + n[0] * 0.03, b[1] + n[1] * 0.03),
      k = railing(Math.hypot(q[0] - p[0], q[1] - p[1]));
    k.position.set((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2);
    if (Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0])) k.rotation.y = Math.PI / 2;
    g.add(k);
  }
  return g;
}
