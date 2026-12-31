// Furniture models. The back faces -z, sizes in meters
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shelfCompartments } from './checks.js';
import { rnd, mat, wood, metal, fabric, add, B, R, C, rod, shine, bulb } from './parts.js';

const HEX = /^#[0-9a-f]{6}$/i,
  color = (c, f) => (HEX.test(c) ? c : f),
  darken = (c, k) => new THREE.Color(c).multiplyScalar(k);
const numbers = (l, f) => (Array.isArray(l) && l.length ? l.slice(0, 12).map((n) => (n > 0 ? +n : 1)) : f);
const black = () => mat('#1c1d20', { roughness: 0.5, metalness: 0.4 });

// Front with a raised frame, as on country-style doors
export function front(g, m, x, y, z, w, h, frame) {
  if (!frame) {
    B(g, m, x, y, z, w, h, 0.018);
    return;
  }
  const b = Math.min(0.06, w * 0.22, h * 0.3);
  B(g, m, x, y, z - 0.003, w, h, 0.012);
  for (const s of [-1, 1]) {
    B(g, m, x + (s * (w - b)) / 2, y, z, b, h, 0.018);
    B(g, m, x, s < 0 ? y : y + h - b, z, w - 2 * b, b, 0.018);
  }
}
// Handle bar, horizontal or vertical
export function handle(g, m, x, y, z, len, up) {
  const a = len / 2,
    r = 0.005,
    v = 0.026;
  if (up) {
    rod(g, m, [x, y - a, z + v], [x, y + a, z + v], r);
    for (const s of [-1, 1]) rod(g, m, [x, y + s * a * 0.88, z], [x, y + s * a * 0.88, z + v], r * 0.9);
  } else {
    rod(g, m, [x - a, y, z + v], [x + a, y, z + v], r);
    for (const s of [-1, 1]) rod(g, m, [x + s * a * 0.88, y, z], [x + s * a * 0.88, y, z + v], r * 0.9);
  }
}
// Pleated fabric as a vertical panel
function folds(g, m, x, y, z, w, h, deep, n) {
  const geo = new THREE.PlaneGeometry(w, h, n * 6, 1),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setZ(i, Math.sin((p.getX(i) / w + 0.5) * n * Math.PI * 2) * deep * (p.getY(i) > 0 ? 0.75 : 1));
  geo.computeVertexNormals();
  const k = add(g, geo, m, x, y + h / 2, z);
  return k;
}
// Hanging jacket or sweater: shoulders, body, two sleeves
function garment(g, m, x, y, z, w, h, thick, landscape) {
  const k = new THREE.Group();
  k.position.set(x, y, z);
  if (landscape) k.rotation.y = Math.PI / 2;
  g.add(k);
  R(k, m, 0, -h, 0, w * 0.72, h, thick, 0.03);
  for (const s of [-1, 1]) {
    const a = R(k, m, s * w * 0.42, -h * 0.78, 0, w * 0.17, h * 0.76, thick * 0.8, 0.025);
    a.rotation.z = s * 0.13;
  }
}

const BOOK = [
  '#26282d',
  '#1f2126',
  '#33363d',
  '#e6e2d8',
  '#d9d4c6',
  '#f0ede6',
  '#8a3a36',
  '#5e2a30',
  '#2f5470',
  '#5b8aa3',
  '#3d6a5f',
  '#5f7550',
  '#bd9a4c',
  '#b56a3c',
  '#4c3f60',
  '#8b877e',
  '#b8a98f',
  '#453730',
  '#e6e2d8',
  '#6d7178',
];
// Corduroy: fine ribs, n per meter or per face
let ribs;
function cord(c, n) {
  if (!ribs) {
    const k = document.createElement('canvas');
    k.width = 32;
    k.height = 4;
    const q = k.getContext('2d'),
      v = q.createLinearGradient(0, 0, 32, 0);
    v.addColorStop(0, '#dad6cd');
    v.addColorStop(0.3, '#ffffff');
    v.addColorStop(0.7, '#ffffff');
    v.addColorStop(1, '#dad6cd');
    q.fillStyle = v;
    q.fillRect(0, 0, 32, 4);
    ribs = new THREE.CanvasTexture(k);
    ribs.wrapS = ribs.wrapT = THREE.RepeatWrapping;
    ribs.colorSpace = THREE.SRGBColorSpace;
    ribs.anisotropy = 8;
  }
  const t = ribs.clone();
  t.repeat.set(n, 1);
  return mat(c, { roughness: 1, map: t });
}
let checks;
function checkCloth() {
  if (!checks) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const q = c.getContext('2d');
    q.fillStyle = '#eef0ea';
    q.fillRect(0, 0, 256, 256);
    for (const [a, b, f] of [
      [20, 34, 'rgba(95,112,104,.42)'],
      [70, 6, 'rgba(95,112,104,.5)'],
      [88, 6, 'rgba(95,112,104,.5)'],
      [150, 20, 'rgba(130,146,138,.35)'],
      [205, 5, 'rgba(95,112,104,.45)'],
    ]) {
      q.fillStyle = f;
      q.fillRect(a, 0, b, 256);
      q.fillRect(0, a, 256, b);
    }
    checks = new THREE.CanvasTexture(c);
    checks.wrapS = checks.wrapT = THREE.RepeatWrapping;
    checks.repeat.set(5, 5);
    checks.colorSpace = THREE.SRGBColorSpace;
  }
  return checks.clone();
}

export const buildClassics = {
  upholstered_bed(g, w, d, h, c) {
    const f = fabric(c),
      seamLine = mat(darken(c, 0.72), { roughness: 1 }),
      kh = 0.12,
      fh = h * 0.5,
      sh = Math.min(0.56, h * 0.54),
      iw = w - 0.1;
    R(g, f, 0, 0, -d / 2 + kh / 2, w, h, kh, 0.04);
    R(g, f, 0, 0.02, d / 2 - 0.06, w - 0.02, fh - 0.02, 0.12, 0.035);
    for (const s of [-1, 1]) R(g, f, s * (w / 2 - 0.05), 0.04, 0, 0.09, sh - 0.22, d - 0.16, 0.03);
    for (let i = 1; i < 6; i++) {
      B(g, seamLine, -w / 2 + (i / 6) * w, 0.03, d / 2 + 0.0005, 0.004, fh - 0.08, 0.002);
      B(g, seamLine, -w / 2 + (i / 6) * w, sh, -d / 2 + kh + 0.0005, 0.004, h - sh - 0.05, 0.002);
    }
    R(g, fabric('#e9e7e1'), 0, 0.2, 0.01, iw, sh - 0.2, d - 0.26, 0.05);
    const cloth = fabric('#ffffff');
    cloth.map = checkCloth();
    R(g, cloth, 0, sh - 0.1, d * 0.12, w + 0.02, 0.17, d * 0.62, 0.07);
    for (const s of [-1, 1]) {
      const k = R(g, fabric('#a9b49d'), s * iw * 0.25, sh + 0.02, -d / 2 + 0.36, iw * 0.42, 0.15, 0.44, 0.07);
      k.rotation.x = 0.34;
    }
  },
  // it.drawers = drawers per row from the top, it.row_heights = height ratio of the rows, it.doors = doors instead of drawers, it.handle = knob, recess or gap, it.foot_height in cm, it.wood = grain
  dresser(g, w, d, h, c, it) {
    const m = it.wood ? wood(c) : mat(c, { roughness: 0.45 }),
      side = it.wood ? wood(c, true) : m,
      dk = mat(darken(c, 0.35)),
      knob = mat(color(it.knob_color, '#1d1c1c'), { roughness: 0.4 });
    const foot_height = Math.min(40, Math.max(0, it.foot_height || 0)) / 100,
      t = 0.022,
      above = it.handle === 'knob' ? 0.012 : 0,
      y0 = foot_height || 0.03,
      H = h - t - y0,
      bw = w - 2 * above,
      zf = d / 2 - 0.01 - above,
      fm = HEX.test(it.foot_color) ? wood(it.foot_color) : side;
    B(g, m, 0, h - t, 0, w, t, d);
    B(g, dk, 0, y0, -0.012, bw - 2 * t, H, d - 0.036);
    for (const s of [-1, 1]) {
      B(g, side, s * (bw / 2 - t / 2), y0, -above / 2, t, H, d - above);
      if (foot_height)
        for (const q of [-1, 1]) B(g, fm, s * (bw / 2 - 0.045), 0, q * (d / 2 - 0.05), 0.04, foot_height, 0.04);
    }
    if (foot_height) B(g, side, 0, y0 - 0.001, zf - 0.02, bw - 0.05, 0.02, 0.02);
    else B(g, m, 0, 0, -0.02, bw - 0.02, y0, d - 0.05);
    const iw = bw - (it.handle === 'knob' ? 2 * t : 0),
      n = Math.round(it.doors || 0);
    if (n > 0) {
      for (let i = 0; i < Math.min(8, n); i++) {
        const x = -iw / 2 + ((i + 0.5) * iw) / n;
        B(g, side, x, y0 + 0.02, zf, iw / n - 0.006, H - 0.026, 0.018);
        B(g, knob, x + (i % 2 ? -1 : 1) * (iw / n / 2 - 0.05), y0 + H * 0.62, zf + 0.012, 0.022, 0.022, 0.02);
      }
      return;
    }
    // it.middle = drawers in the middle, one door each on the left and right
    if (it.middle > 0) {
      const k = Math.min(8, Math.round(it.middle)),
        b = iw / 3,
        f = (x, y, w2, h2, gx, gy) => {
          B(g, m, x, y + 0.003, zf, w2 - 0.006, h2 - 0.006, 0.018);
          const q = add(g, new THREE.SphereGeometry(0.012, 16, 12), knob, gx, gy, zf + 0.02);
          q.castShadow = false;
        };
      for (const s of [-1, 1]) f(s * b, y0, b, H, s * (b / 2 + 0.03), y0 + H * 0.6);
      for (let i = 0; i < k; i++) f(0, y0 + (i * H) / k, b, H / k, 0, y0 + ((i + 0.5) * H) / k);
      return;
    }
    const drawers = numbers(it.drawers, [2, 1, 1, 1, 1]),
      hs = numbers(
        it.row_heights,
        drawers.map(() => 1),
      ),
      sum = drawers.reduce((a, _, i) => a + (hs[i] || 1), 0),
      gap = it.handle === 'gap' || !it.handle ? 0.022 : 0.006;
    let y = y0 + H;
    drawers.forEach((k, j) => {
      const rh = ((hs[j] || 1) / sum) * H;
      y -= rh;
      for (let i = 0; i < Math.min(6, k); i++) {
        const bx = iw / k,
          x = -iw / 2 + (i + 0.5) * bx;
        B(g, m, x, y + 0.003, zf, bx - 0.005, rh - gap, 0.018);
        if (it.handle === 'knob')
          for (const s of bx > 0.6 ? [-1, 1] : [0])
            add(g, new THREE.SphereGeometry(0.014, 16, 12), knob, x + s * bx * 0.33, y + rh / 2, zf + 0.022);
        if (it.handle === 'recess') {
          const q = C(g, dk, 0, 0, 0, bx * 0.24, 0.002);
          q.scale.z = 0.16;
          q.rotation.x = Math.PI / 2;
          q.position.set(x, y + rh - gap - 0.004, zf + 0.0092);
        }
      }
    });
  },
  // it.doors = door widths in cm from the left, it.handle_sides = handle side per door (r or l), it.handle = rail or handle_bar, it.frame = country-style doors, it.top = height of the upper doors in cm
  wardrobe(g, w, d, h, c, it) {
    const m = it.wood ? wood(c, true) : mat(c, { roughness: 0.5 }),
      dk = mat(darken(c, 0.4)),
      tt = numbers(it.doors, [50, 50, 50, 50, 50]),
      sum = tt.reduce((a, b) => a + b),
      so = it.top ? 0.02 : 0.06,
      gm = it.handle === 'handle_bar' ? mat('#2a2b2e', { roughness: 0.4, metalness: 0.5 }) : metal('#c4c7cb'),
      top = Math.max(0, Math.min(it.top || 0, 100)) / 100;
    B(g, m, 0, 0, -0.012, w, h, d - 0.024);
    B(g, dk, 0, so, d / 2 - 0.0125, w - 0.01, h - so - 0.01, 0.003);
    let x = -w / 2;
    tt.forEach((q, i) => {
      const b = (q / sum) * w,
        mx = x + b / 2,
        right = (it.handle_sides || '')[i] ? it.handle_sides[i] === 'r' : i % 2 === 0,
        gx = mx + (right ? 1 : -1) * (b / 2 - 0.045),
        z = d / 2 - 0.009;
      const parts = top
        ? [
            [so, h - top - so],
            [h - top, top],
          ]
        : [[so, h - so]];
      parts.forEach(([y, hh], j) => {
        if (it.frame && it.crossbar) {
          front(g, m, mx, y + 0.002, z, b - 0.005, (hh - 0.004) * 0.45, true);
          front(g, m, mx, y + 0.002 + (hh - 0.004) * 0.45, z, b - 0.005, (hh - 0.004) * 0.55, true);
        } else front(g, m, mx, y + 0.002, z, b - 0.005, hh - 0.004, it.frame);
        if (it.handle === 'handle_bar')
          handle(g, gm, gx, j ? y + hh * 0.5 : y + Math.min(hh * 0.45, 1.05), z + 0.009, 0.13, true);
        else handle(g, gm, gx, y + Math.min(hh * 0.46, 1.08), z + 0.009, 0.62, true);
      });
      x += b;
    });
  },
  wall_tv(g, w, d, h, c) {
    B(g, mat('#26272b'), 0, h * 0.2, -d / 2 + (d - 0.03) / 2, w * 0.4, h * 0.6, d - 0.03);
    B(g, mat(c, { roughness: 0.4 }), 0, 0, d / 2 - 0.016, w, h, 0.03);
    B(g, mat('#07080a', { roughness: 0.12 }), 0, 0.012, d / 2, w - 0.014, h - 0.02, 0.002);
  },
  tv(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.35 }),
      y = 0.06;
    const f = C(g, m, 0, 0, 0, 0.5, 0.012, 0.5, 40);
    f.scale.set(w * 0.5, 1, d);
    B(g, m, 0, 0.01, 0, 0.08, 0.08, 0.05);
    R(g, m, 0, y, 0, w, h - y, Math.min(0.075, d * 0.5), 0.012);
    B(g, mat('#07080a', { roughness: 0.12 }), 0, y + 0.05, Math.min(0.075, d * 0.5) / 2, w - 0.06, h - y - 0.08, 0.002);
  },
  // Tube frame with two levels of clothes, fixed to the wall at the top
  clothes_rail(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.55, metalness: 0.5 }),
      r = 0.014,
      zv = d / 2 - 0.06,
      n = w > 1.2 ? 3 : 2,
      y1 = h * 0.86,
      y2 = h * 0.44,
      k = rnd(11);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.04 + (i / (n - 1)) * (w - 0.08);
      C(g, m, x, 0, zv, 0.04, 0.012);
      rod(g, m, [x, 0, zv], [x, h - 0.02, zv], r);
      for (const y of [h - 0.03, y1]) {
        rod(g, m, [x, y, zv], [x, y, -d / 2], r);
        const f = C(g, m, 0, 0, 0, 0.038, 0.01);
        f.rotation.x = Math.PI / 2;
        f.position.set(x, y, -d / 2 + 0.005);
      }
    }
    for (const y of [y1, y2]) rod(g, m, [-w / 2 + 0.04, y, zv], [w / 2 - 0.04, y, zv], r);
    for (const [y, colors, long] of [
      [
        y1,
        [
          '#e9e3d6',
          '#efeae0',
          '#cbb9a4',
          '#8d9a78',
          '#e4d27a',
          '#7d6a99',
          '#eceae4',
          '#77797d',
          '#b8bcc4',
          '#4c5268',
          '#7a3037',
          '#23252b',
        ],
        0.62,
      ],
      [y2, ['#432638', '#55565a', '#6a5a4c', '#2a2d38', '#232a3c', '#1f2126'], 0.78],
    ]) {
      const N = Math.floor((w - 0.16) / 0.055);
      for (let i = 0; i < N; i++) {
        const h2 = Math.min(y - 0.12, long * (0.86 + k() * 0.22));
        garment(
          g,
          fabric(colors[Math.floor((1 - (i + 0.5) / N) * colors.length)]),
          -w / 2 + 0.09 + i * 0.055,
          y - 0.05,
          zv,
          Math.min(0.42, d),
          h2,
          0.04,
          true,
        );
      }
    }
  },
  clothes_rack(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.5, metalness: 0.4 }),
      a = 0.012;
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) B(g, m, s * (w / 2 - a), 0, z * (d / 2 - a), 2 * a, h * (z < 0 ? 1 : 0.86), 2 * a);
      B(g, m, s * (w / 2 - a), 0.03, 0, 2 * a, 2 * a, d - 0.04);
    }
    for (const [y, z] of [
      [h - 0.03, -1],
      [h * 0.86 - 0.03, 1],
      [0.03, -1],
    ])
      B(g, m, 0, y, z * (d / 2 - a), w, 2 * a, 2 * a);
    R(g, fabric('#2c2d31'), 0, h * 0.42, -d / 2 + a, w * 0.72, h * 0.59, 0.05, 0.02);
    R(g, fabric('#3d3431'), 0.02, h * 0.34, d / 2 - a, w * 0.7, h * 0.54, 0.05, 0.02);
  },
  // it.shape = round, arch or square, it.frame = frame width in cm (0 = frameless)
  mirror(g, w, d, h, c, it) {
    const glass = mat('#d3dade', { roughness: 0.06, metalness: 0.85 }),
      b = Math.max(0, Math.min(10, it.frame ?? 0.8)) / 100,
      m = it.wood ? wood(c) : mat(c, { roughness: 0.4 });
    const shape = (x, y) => {
      const s = new THREE.Shape();
      if (it.shape === 'square') {
        s.moveTo(-x, -y);
        s.lineTo(x, -y);
        s.lineTo(x, y);
        s.lineTo(-x, y);
        s.closePath();
      } else if (it.shape === 'arch') {
        s.moveTo(-x, -y);
        s.lineTo(x, -y);
        s.lineTo(x, y - x);
        s.absarc(0, y - x, x, 0, Math.PI, false);
        s.closePath();
      } else s.absellipse(0, 0, x, y, 0, Math.PI * 2, false, 0);
      return s;
    };
    const p = add(
      g,
      new THREE.ExtrudeGeometry(shape(w / 2 - b * 0.5, h / 2 - b * 0.5), {
        depth: 0.004,
        bevelEnabled: false,
        curveSegments: 48,
      }),
      glass,
      0,
      h / 2,
      b ? -d / 2 + 0.008 : d / 2 - 0.005,
    );
    p.castShadow = false;
    if (b) {
      const s = shape(w / 2, h / 2);
      s.holes.push(new THREE.Path(shape(w / 2 - b, h / 2 - b).getPoints(48)));
      add(g, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 48 }), m, 0, h / 2, -d / 2);
    }
  },
  // it.jackets = colors of the jackets from the left
  coat_rack(g, w, d, h, c, it) {
    const m = wood(c),
      n = 5;
    B(g, m, 0, h - 0.09, -d / 2 + 0.011, w, 0.08, 0.022);
    for (let i = 0; i < n; i++)
      rod(
        g,
        m,
        [-w / 2 + ((i + 0.5) / n) * w, h - 0.055, -d / 2 + 0.02],
        [-w / 2 + ((i + 0.5) / n) * w, h - 0.035, -d / 2 + 0.09],
        0.009,
      );
    const j = Array.isArray(it.jackets) ? it.jackets.slice(0, 6) : [],
      k = rnd(5);
    j.forEach((f, i) =>
      garment(
        g,
        fabric(color(f, '#444444')),
        -w / 2 + ((i + 0.5) / j.length) * w,
        h - 0.05,
        -d / 2 + 0.11 + (i % 2) * 0.03,
        Math.min(0.42, (w / j.length) * 1.5),
        (h - 0.06) * (0.82 + k() * 0.18),
        0.11,
      ),
    );
  },
  shoe_rack(g, w, d, h, c) {
    const m = wood(c, true),
      s = metal('#b9bcc2'),
      k = rnd(9),
      f = ['#2b2b2e', '#d8d6d0', '#33302e', '#8b8d90', '#1f2023', '#7a6248'];
    for (const x of [-1, 1]) B(g, m, x * (w / 2 - 0.012), 0, 0, 0.024, h, d);
    for (const y of [0.1, h * 0.72]) {
      for (const z of [-0.35, 0.05, 0.42]) rod(g, s, [-w / 2 + 0.02, y, z * d], [w / 2 - 0.02, y, z * d], 0.006);
      const n = Math.floor((w - 0.06) / 0.2);
      for (let i = 0; i < n; i++) {
        const q = fabric(f[Math.floor(k() * 6)]);
        for (const e of [-1, 1]) {
          const x = -w / 2 + 0.03 + (i + 0.5) * ((w - 0.06) / n) + e * 0.045;
          R(g, q, x, y + 0.008, 0.01, 0.075, 0.05, 0.27, 0.022);
          R(g, q, x, y + 0.03, -0.075, 0.07, 0.07, 0.1, 0.022);
        }
      }
    }
  },
  basket(g, w, d, h, c, it) {
    const top = fabric(color(it.top, '#ebe7de')),
      bottom = fabric(c),
      r = Math.min(w, d) / 2,
      n = Math.max(6, Math.round(h / 0.014)),
      s = r / 0.5;
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.5) / n) * h,
        q = add(
          g,
          new THREE.TorusGeometry(0.47 * (0.84 + 0.16 * (y / h)), h / n / s / 1.7, 8, 36),
          y > h * 0.5 ? top : bottom,
          0,
          y,
          0,
        );
      q.rotation.x = Math.PI / 2;
      q.scale.set(s, s, s);
    }
    C(g, bottom, 0, 0, 0, r * 0.8, 0.01);
  },
  // Chaise on the right seen from the front, on the left with it.left. Width and depth as in checks.js (CORNER_SOFA)
  corner_sofa(g, w, d, h, c, it) {
    const f = fabric(c),
      s = it.left ? -1 : 1,
      sd = Math.min(d, d * 0.64),
      cw = w * 0.4,
      hs = 0.42,
      z0 = -d / 2,
      m = black();
    R(g, f, 0, 0.14, z0 + sd / 2, w, 0.15, sd, 0.06);
    R(g, f, (-s * cw) / 2 + 0.0, 0.26, z0 + 0.12 + (sd - 0.12) / 2, w - cw - 0.02, hs - 0.24, sd - 0.12, 0.07);
    R(g, f, s * (w - cw) * 0.5, 0.14, 0, cw, 0.15, d, 0.06);
    R(g, f, s * (w - cw) * 0.5, 0.26, 0.05, cw - 0.02, hs - 0.24, d - 0.12, 0.07);
    R(g, f, 0, 0.28, z0 + 0.12, w - 0.12, h - 0.38, 0.2, 0.09);
    for (const e of [-1, 1]) {
      const a = R(g, f, e * (w / 2 - 0.09), 0.28, z0 + 0.36, 0.17, h * 0.38, 0.6, 0.08);
      a.rotation.z = -e * 0.12;
    }
    const n = 3;
    for (let i = 0; i < n; i++) {
      const k = R(g, f, -w / 2 + 0.2 + ((i + 0.5) * (w - 0.4)) / n, hs, z0 + 0.32, (w - 0.42) / n, h - hs, 0.2, 0.09);
      k.rotation.x = -0.16;
    }
    for (const [x, z, k] of [
      [-s * w * 0.36, z0 + 0.46, '#d8c3a8'],
      [s * w * 0.4, z0 + 0.5, '#d9d2c5'],
      [s * w * 0.14, z0 + 0.46, '#8a6a55'],
    ]) {
      const q = R(g, fabric(k), x, hs + 0.02, z, 0.42, 0.4, 0.14, 0.065);
      q.rotation.set(-0.35, x * 0.12, 0);
    }
    R(g, fabric('#cfc4b8'), s * (w - cw) * 0.5, hs + 0.006, d / 2 - 0.42, cw + 0.03, 0.035, 0.8, 0.016);
    for (const [x, z] of [
      [-w / 2 + 0.16, z0 + 0.1],
      [w / 2 - 0.16, z0 + 0.1],
      [-s * (w / 2 - 0.16), z0 + sd - 0.12],
      [s * (w / 2 - 0.16), d / 2 - 0.12],
    ])
      rod(g, m, [x, 0.15, z], [x * 1.02, 0, z], 0.011);
  },
  coffee_table(g, w, d, h, c) {
    const m = wood(c),
      dk = mat(darken(c, 0.5));
    B(g, m, 0, h - 0.025, 0, w, 0.025, d);
    B(g, m, 0, h - 0.15, 0, w - 0.05, 0.125, d - 0.04);
    B(g, dk, 0, h - 0.14, d / 2 - 0.019, w - 0.12, 0.003, 0.004);
    B(g, m, 0, 0.11, 0, w - 0.05, 0.02, d - 0.04);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) B(g, m, x * (w / 2 - 0.024), 0, z * (d / 2 - 0.024), 0.045, h - 0.02, 0.045);
  },
  // Top with an irregular edge on hairpin legs
  // it.row_heights = height ratio of the shelves from the top, it.fill = share of books per shelf from the top (negative: aligned right), it.foot_height in cm with sturdy corner posts
  bookcase(g, w, d, h, c, it) {
    const m = it.wood ? wood(c) : mat(c, { roughness: 0.5 }),
      sm = it.wood ? wood(c, true) : m,
      foot_height = Math.max(0, Math.min(40, it.foot_height || 0)) / 100,
      pf = foot_height > 0,
      t = pf ? 0.02 : 0.018,
      s0 = pf ? foot_height + 0.05 : 0.08,
      k = pf ? 0.012 : 0,
      W = w - 2 * k,
      tt = pf ? 0.022 : t;
    B(g, m, 0, h - tt, 0, w, tt, d);
    B(g, sm, 0, s0, -d / 2 + 0.006, W - 0.01, h - s0 - tt, 0.006);
    for (const s of [-1, 1])
      B(g, sm, s * (W / 2 - t / 2), pf ? foot_height : 0, 0, t, h - tt - (pf ? foot_height : 0), d - 0.02);
    if (pf) {
      for (const s of [-1, 1])
        for (const q of [-1, 1]) B(g, sm, s * (W / 2 - 0.022), 0, q * (d / 2 - 0.03), 0.044, h - tt, 0.032);
      B(g, m, 0, h - tt - 0.055, d / 2 - 0.026, W - 0.08, 0.055, 0.018);
      B(g, m, 0, foot_height, d / 2 - 0.026, W - 0.08, 0.05, 0.018);
    } else B(g, m, 0, 0, d / 2 - 0.03, W - 2 * t, s0, 0.016);
    const fill = Array.isArray(it.fill) ? it.fill : [],
      iw = W - 2 * t,
      r = rnd(Math.round(w * 997 + (it.x || 0) * 13 + (it.z || 0) * 7) + 5),
      geos = [],
      f = new THREE.Color();
    shelfCompartments({ ...it, w: w * 100, d: d * 100, h: h * 100 }).forEach((q0, j) => {
      const y = q0.y / 100 - t,
        compartment = q0.gap / 100 + t;
      B(g, m, 0, y, 0.003, iw, t, d - 0.03);
      const n = Math.max(-1, Math.min(1, +fill[j] || 0));
      if (!n) return;
      let x = n > 0 ? -iw / 2 + 0.01 : iw / 2 - 0.01 - iw * -n;
      const endAt = n > 0 ? -iw / 2 + iw * n - 0.012 : iw / 2 - 0.01,
        outdoor = compartment - t;
      let series = 0,
        sh = 0,
        sb = 0,
        sf = null;
      while (x < endAt) {
        if (series-- <= 0) {
          series = r() < 0.22 ? 3 + r() * 5 : 0;
          sh = Math.min(outdoor - 0.025, 0.18 + r() * 0.09);
          sb = 0.014 + r() * 0.026;
          sf = BOOK[Math.floor(r() * BOOK.length)];
        }
        if (x + sb > endAt + 0.006) break;
        const deep = Math.min(d - 0.07, 0.13 + r() * 0.05),
          q = new THREE.BoxGeometry(sb - 0.0015, sh, deep),
          p = q.attributes.position;
        q.translate(x + sb / 2, y + t + sh / 2, d / 2 - 0.045 - deep / 2);
        f.set(sf).multiplyScalar(0.85 + r() * 0.3);
        const col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const top = q.attributes.normal.getY(i) > 0.5;
          col.set(top ? [0.82, 0.78, 0.68] : [f.r, f.g, f.b], i * 3);
        }
        q.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geos.push(q);
        x += sb;
      }
    });
    if (geos.length) {
      add(g, mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 0, 0, 0);
      for (const q of geos) q.dispose();
    }
  },
  // Swivel sofa: round seat, backrest as a three-quarter ring, two cushions
  round_sofa(g, w, d, h, c) {
    const r = w / 2,
      hs = Math.min(0.42, h * 0.58),
      f = cord(c, 42),
      side = cord(c, 130),
      thick = 0.17,
      a = 0.16;
    C(g, mat('#2a2a2c'), 0, 0, 0, r * 0.7, 0.06);
    add(g, new THREE.CylinderGeometry(r - 0.01, r - 0.03, 0.17, 64), side, 0, 0.14, 0);
    add(g, new THREE.CylinderGeometry(r - 0.035, r - 0.01, 0.035, 64, 1), f, 0, hs - 0.0175, 0);
    add(
      g,
      new THREE.CylinderGeometry(r - 0.01, r - 0.01, hs - 0.27, 64, 1, true),
      side,
      0,
      (hs - 0.035 + 0.235) / 2,
      0,
    );
    const s = new THREE.Shape();
    s.absarc(0, 0, r, -a, Math.PI + a, false);
    s.absarc(0, 0, r - thick, Math.PI + a, -a, true);
    s.closePath();
    const q = add(
      g,
      new THREE.ExtrudeGeometry(s, {
        depth: h - hs - 0.05,
        bevelEnabled: true,
        bevelSize: 0.02,
        bevelThickness: 0.03,
        bevelOffset: -0.02,
        bevelSegments: 4,
        curveSegments: 40,
      }),
      fabric(c),
      0,
      hs - 0.0,
      0,
    );
    q.rotation.x = -Math.PI / 2;
    for (const e of [-1, 1]) {
      const k = R(g, fabric(c), e * (r - thick - 0.09), hs - 0.01, -0.06, 0.15, 0.27, 0.4, 0.07);
      k.rotation.z = e * -0.22;
      k.rotation.y = e * -0.25;
    }
  },
  half_round_pouf(g, w, d, h, c) {
    const shape = (r) => {
      const s = new THREE.Shape(),
        z = d - 0.0;
      s.moveTo(-r, d / 2 - 0.02);
      s.quadraticCurveTo(0, d / 2 - 0.16, r, d / 2 - 0.02);
      for (let i = 0; i <= 32; i++) {
        const t = (i / 32) * Math.PI;
        s.lineTo(Math.cos(t) * r, d / 2 - 0.02 - Math.sin(t) * (z - 0.03) * (r / (w / 2)));
      }
      return s;
    };
    const f = cord(c, 1 / 0.03),
      item = (y, hh, r) => {
        const e = add(
          g,
          new THREE.ExtrudeGeometry(shape(r), {
            depth: hh - 0.03,
            bevelEnabled: true,
            bevelSize: 0.012,
            bevelThickness: 0.015,
            bevelOffset: -0.012,
            bevelSegments: 3,
            curveSegments: 24,
          }),
          f,
          0,
          y + 0.015,
          0,
        );
        e.rotation.x = -Math.PI / 2;
      };
    item(0.05, h * 0.42, w / 2);
    item(0.05 + h * 0.42, h * 0.58 - 0.05, w / 2);
    for (const s of [-1, 1]) C(g, black(), s * w * 0.28, 0, 0, 0.02, 0.06);
  },
  // Magnetic board with neutral notes
  pinboard(g, w, d, h, c) {
    const e = 0.035,
      s = new THREE.Shape(),
      x = w / 2,
      y = h;
    s.moveTo(-x + e, 0);
    s.lineTo(x - e, 0);
    s.quadraticCurveTo(x, 0, x, e);
    s.lineTo(x, y - e);
    s.quadraticCurveTo(x, y, x - e, y);
    s.lineTo(-x + e, y);
    s.quadraticCurveTo(-x, y, -x, y - e);
    s.lineTo(-x, e);
    s.quadraticCurveTo(-x, 0, -x + e, 0);
    add(
      g,
      new THREE.ExtrudeGeometry(s, {
        depth: d - 0.006,
        bevelEnabled: true,
        bevelSize: 0.003,
        bevelThickness: 0.003,
        bevelOffset: -0.003,
        bevelSegments: 2,
      }),
      mat(c, { roughness: 0.18 }),
      0,
      0,
      -d / 2 + 0.003,
    );
    for (const [u, v, b, l, f] of [
      [-0.4, 0.86, 0.1, 0.07, '#dfe6ea'],
      [-0.27, 0.7, 0.09, 0.13, '#cfd3d6'],
      [-0.14, 0.6, 0.1, 0.15, '#c8b39a'],
      [0.05, 0.84, 0.1, 0.16, '#c25a50'],
      [0.02, 0.55, 0.09, 0.14, '#d99a5b'],
      [0.16, 0.66, 0.08, 0.13, '#9fbf97'],
      [0.07, 0.36, 0.09, 0.13, '#d9c4cf'],
      [-0.24, 0.3, 0.1, 0.08, '#4a4d52'],
      [-0.42, 0.48, 0.06, 0.09, '#b9bcbf'],
      [0.36, 0.55, 0.15, 0.21, '#f1f0ea'],
      [0.38, 0.28, 0.15, 0.2, '#ece8dc'],
      [-0.36, 0.14, 0.06, 0.09, '#a9adb1'],
    ]) {
      const q = B(g, mat(f, { roughness: 0.9 }), u * w, v * h - l / 2, d / 2 + 0.001, b, l, 0.001);
      q.castShadow = false;
      C(g, mat('#c9a03c'), u * w, v * h + l / 2 - 0.02, d / 2 + 0.003, 0.007, 0.004).rotation.x = Math.PI / 2;
    }
  },
  desk_lamp(g, w, d, h, c) {
    const m = metal(c);
    C(g, m, 0, 0, -d * 0.2, 0.065, 0.02, 0.05);
    rod(g, m, [0, 0.02, -d * 0.2], [0, h - 0.08, -d * 0.2], 0.011);
    rod(g, m, [0, h - 0.08, -d * 0.2], [0, h - 0.05, 0], 0.008);
    const k = add(g, new THREE.SphereGeometry(0.07, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, h - 0.075, d * 0.16);
    m.side = THREE.DoubleSide;
    k.scale.set(1, 0.9, 1.15);
    add(g, new THREE.SphereGeometry(0.026, 16, 12), shine('#ffe9c4', 0.2, 2.2), 0, h - 0.07, d * 0.16).castShadow =
      false;
    bulb(g, 0, h - 0.1, d * 0.16, 0.9, 4);
  },
  piano(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.42 }),
      ws = mat('#f6f5f0', { roughness: 0.3 }),
      sw = mat('#101113', { roughness: 0.3 }),
      t = 0.03,
      ky = h - 0.18,
      z0 = -d / 2,
      zv = d / 2;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - t / 2);
      B(g, m, x, 0.04, z0 + 0.07, t, h - 0.05, 0.14);
      B(g, m, x, ky - 0.05, 0, t, 0.12, d);
      B(g, m, x, 0, 0.0, t + 0.02, 0.045, d - 0.02);
      rod(g, m, [x, 0.04, zv - 0.07], [x, ky - 0.05, zv - 0.07], 0.016);
    }
    B(g, m, 0, 0.16, z0 + 0.03, w - 2 * t, ky - 0.2, 0.018);
    B(g, m, 0, ky - 0.05, 0, w - 2 * t, 0.05, d - 0.01);
    B(g, m, 0, ky, z0 + 0.1, w - 2 * t, h - ky, 0.2);
    B(g, m, 0, h - 0.018, z0 + 0.11, w, 0.018, 0.22);
    B(g, m, 0, ky, zv - 0.015, w - 2 * t, 0.018, 0.03);
    const bw = (w - 2 * t - 0.05) / 52,
      l0 = -(w - 2 * t - 0.05) / 2,
      zk = zv - 0.105,
      lk = 0.15;
    B(g, ws, 0, ky + 0.001, zk, bw * 52, 0.018, lk);
    for (let i = 1; i < 52; i++) {
      B(g, sw, l0 + i * bw, ky + 0.0192, zk, 0.0012, 0.0004, lk).castShadow = false;
      if (![1, 4].includes((i + 5 - 1 + 7) % 7 === 0 ? 1 : i % 7 === 1 ? 7 : i % 7 === 4 ? 4 : 0))
        B(g, sw, l0 + i * bw, ky + 0.019, zk - 0.028, 0.011, 0.01, 0.094);
    }
    for (const s of [-1, 0, 1]) B(g, metal('#b9a878'), s * 0.09, 0.05, z0 + 0.13, 0.022, 0.012, 0.13);
    B(g, m, 0, 0.045, z0 + 0.06, 0.34, 0.09, 0.05);
    B(g, m, 0, 0.045, z0 + 0.04, w - 2 * t, 0.03, 0.03);
  },
  piano_bench(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.4 });
    R(g, fabric('#1d1e22'), 0, h - 0.06, 0, w - 0.05, 0.06, d - 0.03, 0.02);
    B(g, m, 0, h - 0.11, 0, w - 0.03, 0.055, d - 0.02);
    for (const s of [-1, 1])
      for (const q of [-1, 1]) B(g, m, s * (w / 2 - 0.04), 0, q * (d / 2 - 0.035), 0.036, h - 0.1, 0.036);
  },
  // Rail on the ceiling, spots point down at an angle
  spot_rail(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.5 });
    B(g, m, 0, h - 0.025, 0, w, 0.025, 0.045);
    for (const [i, rotDeg] of [
      [-1, 0.9],
      [0, 2.7],
      [1, -0.7],
    ]) {
      const k = new THREE.Group();
      k.position.set(i * w * 0.36, h - 0.055, 0);
      k.rotation.set(0.75, rotDeg, 0, 'YXZ');
      g.add(k);
      C(k, m, 0, -0.085, 0, 0.028, 0.1);
      add(k, new THREE.CircleGeometry(0.023, 20), shine('#fff1d8', 0.5, 2.6), 0, -0.0855, 0).rotation.x = Math.PI / 2;
    }
    bulb(g, 0, h - 0.17, 0, 5, 8);
  },
  // Plaster half shell, shines up and down
  wall_uplight(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.95, side: THREE.DoubleSide }),
      k = add(
        g,
        new THREE.CylinderGeometry(w / 2, w * 0.24, h, 32, 1, true, -Math.PI / 2, Math.PI),
        m,
        0,
        h / 2,
        -d / 2,
      );
    k.scale.z = d / (w / 2);
    const q = add(g, new THREE.SphereGeometry(0.03, 16, 12), shine('#ffe0ae', 0.6, 2.6), 0, h * 0.5, -d / 2 + d * 0.4);
    q.castShadow = false;
    bulb(g, 0, h + 0.05, -d / 2 + d * 0.6, 1.6, 5);
  },
  dining_table(g, w, d, h, c) {
    const s = new THREE.Shape(),
      n = 24,
      k = (i, a) => d / 2 - 0.012 - 0.012 * Math.sin(i * 0.9 + a) - 0.008 * Math.sin(i * 2.3 + a * 2);
    for (let i = 0; i <= n; i++) s[i ? 'lineTo' : 'moveTo'](-w / 2 + (i / n) * w, k(i, 1));
    for (let i = n; i >= 0; i--) s.lineTo(-w / 2 + (i / n) * w, -k(i, 4));
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.006,
      bevelSegments: 2,
    });
    add(g, geo, wood(c), 0, h - 0.006, 0).rotation.x = Math.PI / 2;
    const m = black();
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        for (const e of [-0.09, 0.09])
          rod(
            g,
            m,
            [x * (w / 2 - 0.16) + e, h - 0.05, z * (d / 2 - 0.14)],
            [x * (w / 2 - 0.1), 0, z * (d / 2 - 0.09)],
            0.008,
          );
  },
  chair(g, w, d, h, c) {
    const f = fabric(c),
      m = black(),
      sh = 0.45,
      r = 0.008;
    R(g, f, 0, sh, 0.02, w, 0.075, d * 0.8, 0.035);
    const b = R(g, f, 0, sh + 0.05, -d / 2 + 0.08, w * 0.94, h - sh - 0.05, 0.055, 0.027);
    b.rotation.x = -0.14;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.04);
      rod(g, m, [x * 0.8, sh, d * 0.25], [x, 0.01, d / 2 - 0.03], r);
      rod(g, m, [x * 0.8, sh, -d * 0.2], [x, 0.01, -d / 2 + 0.05], r);
      rod(g, m, [x, 0.01, d / 2 - 0.03], [x, 0.01, -d / 2 + 0.05], r);
    }
    rod(g, m, [-w / 2 + 0.04, 0.01, -d / 2 + 0.05], [w / 2 - 0.04, 0.01, -d / 2 + 0.05], r);
  },
  // it.drape_width = width of the side drapes in cm
  curtain(g, w, d, h, c, it) {
    const sb = Math.max(0, Math.min(150, it.drape_width ?? 45)) / 100,
      st = fabric(c),
      t = new THREE.MeshStandardMaterial({
        color: '#f6f5f1',
        roughness: 1,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    st.side = THREE.DoubleSide;
    B(g, mat('#f1f0ec'), 0, h - 0.03, 0, w, 0.03, d * 0.6);
    folds(g, t, 0, 0.01, -d * 0.12, w - 0.04, h - 0.03, d * 0.16, Math.round(w * 9)).castShadow = false;
    if (sb)
      for (const s of [-1, 1])
        folds(g, st, s * (w / 2 - sb / 2), 0.01, d * 0.18, sb, h - 0.03, d * 0.24, Math.max(3, Math.round(sb * 12)));
  },
  fridge(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.38, metalness: 0.45 }),
      dk = mat('#0f1012', { roughness: 0.3 }),
      t = 0.07,
      y1 = h * 0.47,
      b = w / 2;
    B(g, mat('#17181b', { roughness: 0.6 }), 0, 0.02, -t / 2, w, h - 0.03, d - t);
    B(g, dk, 0, 0, -0.02, w - 0.04, 0.03, d - 0.08);
    for (const s of [-1, 1]) {
      B(g, m, s * b * 0.5, 0.03, d / 2 - t / 2, b - 0.004, y1 - 0.045, t);
      B(g, m, s * b * 0.5, y1 + 0.01, d / 2 - t / 2, b - 0.004, h - y1 - 0.01, t);
    }
    B(g, metal('#aeb2b8'), 0, y1 - 0.014, d / 2 - 0.02, w - 0.01, 0.008, 0.03);
    B(g, dk, -b * 0.42, y1 + 0.06, d / 2 + 0.001, 0.2, 0.3, 0.003);
    B(g, mat('#2f3136'), -b * 0.42, y1 + 0.3, d / 2 + 0.003, 0.16, 0.04, 0.003);
  },
  table_lamp(g, w, d, h, c) {
    const r = Math.min(w, d) / 2,
      m = metal('#b9bcc2'),
      sh = h * 0.46;
    C(g, m, 0, 0, 0, r * 0.62, 0.012);
    C(g, m, 0, 0.012, 0, 0.006, h - sh);
    add(
      g,
      new THREE.CylinderGeometry(r, r, sh, 40, 1, true),
      shine(c, 0.08, 0.8, { side: THREE.DoubleSide }),
      0,
      h - sh / 2,
      0,
    ).castShadow = false;
    bulb(g, 0, h - sh * 0.5, 0, 1.1);
  },
  ball_lamp(g, w, d, h, c) {
    const r = Math.min(w, d) / 2,
      k = Math.min(r * 0.98, h * 0.29);
    C(g, mat(c, { roughness: 0.7 }), 0, 0, 0, r, (h - 2 * k) * 0.55);
    add(
      g,
      new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(c, { roughness: 0.7 }),
      0,
      (h - 2 * k) * 0.54,
      0,
    ).scale.y = 0.75;
    add(g, new THREE.SphereGeometry(k, 36, 24), shine('#fffaf0', 0.25, 1.7), 0, h - k, 0).castShadow = false;
    bulb(g, 0, h - k, 0, 1.2);
  },
  // The cord comes out of the wall and hangs down in a short arc
  wall_bulb(g, w, d, h, c, it) {
    const m = mat(c, { roughness: 0.6 }),
      p = [
        [-d / 2, h - 0.006],
        [-d / 4, h],
        [-0.008, h - 0.025],
        [0, h - 0.07],
      ];
    for (let i = 0; i < 3; i++) rod(g, m, [0, p[i][1], p[i][0]], [0, p[i + 1][1], p[i + 1][0]], 0.003);
    lightbulb(g, m, 0, h - 0.07, 0, h - 0.07, 0.03, it.on, 5);
  },
  pendant_lamp(g, w, d, h, c, it) {
    const m = mat(c, { roughness: 0.6 });
    lightbulb(g, m, 0, h, 0, h, 0.03, it.on, 5);
  },
  ring_lamp(g, w, d, h, c, it) {
    const r = Math.min(w, d) / 2,
      on = !!it.on,
      m = shine(c, 0.18, on ? 1.05 : 0.02, { side: THREE.DoubleSide }),
      y = h * 0.78;
    C(g, mat('#e8e6e0'), 0, h - 0.025, 0, 0.06, 0.025);
    C(g, metal(), 0, y * 0.7, 0, 0.006, h - y * 0.7 - 0.02);
    for (const [q, a, b, k] of [
      [1, 0.56, 1, 0],
      [0.82, 0.3, 0.7, 0.05],
      [0.64, 0, 0.42, -0.05],
    ]) {
      const z = add(g, new THREE.CylinderGeometry(r * q, r * q, y * (b - a), 56, 1, true), m, 0, (y * (a + b)) / 2, 0);
      z.rotation.z = k;
      z.castShadow = false;
    }
    if (on) bulb(g, 0, y * 0.45, 0, 5, 8);
  },
  beam_lamp(g, w, d, h, c, it) {
    const m = wood(c),
      dk = black(),
      y = h * 0.52,
      r = 0.028,
      b = add(g, new THREE.CylinderGeometry(r, r, w, 20), m, 0, y, 0);
    b.rotation.z = Math.PI / 2;
    B(g, dk, 0, h - 0.03, 0, Math.min(0.4, w * 0.4), 0.03, 0.06);
    for (const s of [-1, 1]) rod(g, dk, [s * 0.14, h - 0.02, 0], [s * w * 0.3, y, 0], 0.003);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) / n) * w,
        l = y - (i % 2 ? 0 : 0.16);
      C(g, dk, 0, 0, 0, r + 0.006, 0.03).rotation.z = Math.PI / 2;
      g.children.at(-1).position.set(x, y, 0);
      lightbulb(g, dk, x, y, (i % 2 ? 1 : -1) * 0.03, l, 0.03, it.on, i === 2 ? 5 : 0, true);
    }
  },
  disc_lamp(g, w, d, h, c, it) {
    const r = Math.min(w, d) / 2,
      on = !!it.on;
    C(g, mat('#e9e9e6'), 0, h * 0.35, 0, r, h * 0.65, r, 48);
    C(g, shine(c, 0.35, on ? 1.8 : 0.02), 0, 0, 0, r * 0.95, h * 0.36, r * 0.95, 48).castShadow = false;
    if (on) bulb(g, 0, -0.06, 0, 5, 8);
  },
  string_lights(g, w, d, h, c) {
    const m = mat(c),
      light = shine('#ffd9a0', 0.5, 2.6),
      k = rnd(21),
      pointsAt = [];
    const n = Math.round((2 * (w + h)) / 0.09);
    for (let i = 0; i <= n; i++) {
      let s = ((i % n) / n) * 2 * (w + h),
        x,
        y;
      if (s < w) {
        x = s;
        y = h;
      } else if ((s -= w) < h) {
        x = w;
        y = h - s;
      } else if ((s -= h) < w) {
        x = w - s;
        y = 0;
      } else {
        x = 0;
        y = s - w;
      }
      pointsAt.push(
        new THREE.Vector3(
          -w / 2 + x + (k() - 0.5) * 0.02,
          Math.max(0.01, Math.min(h - 0.005, y + (k() - 0.5) * 0.03)),
          (k() - 0.5) * d * 0.4,
        ),
      );
    }
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pointsAt), n * 3, 0.0018, 5), m, 0, 0, 0);
    const q = new THREE.InstancedMesh(new THREE.SphereGeometry(0.006, 8, 6), light, pointsAt.length),
      e = new THREE.Matrix4();
    pointsAt.forEach((p, i) => q.setMatrixAt(i, e.makeTranslation(p.x, p.y, p.z + 0.006)));
    g.add(q);
    bulb(g, 0, h / 2, 0.2, 0.9, 4);
  },
  robot_vacuum(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.35 }),
      dk = mat('#33353a'),
      t = d * 0.42;
    if (h > 0.2) {
      R(g, m, 0, 0.1, -d / 2 + t / 2, w, h - 0.1, t, 0.05);
      B(g, m, 0, 0, -d / 2 + t / 2, w * 0.96, 0.12, t);
    } else B(g, dk, 0, 0, -d / 2 + 0.03, 0.15, h, 0.06);
    const r = Math.min(w, d * 0.9) / 2 - 0.02;
    B(g, m, 0, 0, 0.02, w, 0.012, d - 0.04);
    C(g, m, 0, 0.012, d / 2 - r - 0.01, r, 0.08);
    C(g, dk, 0, 0.092, d / 2 - r - 0.03, 0.045, 0.015);
  },
};
// Socket and light bulb on a cord; top = height of the mount, len = cord length including the bulb
function lightbulb(g, m, x, top, z, len, r, on, power, long) {
  const y = top - len,
    bh = long ? 0.13 : 0.1;
  rod(g, m, [x, top, z], [x, y + bh + 0.05, z], 0.003);
  C(g, m, x, y + bh, z, 0.02, 0.06);
  const b = add(
    g,
    new THREE.SphereGeometry(r, 24, 18),
    shine('#ffe3b0', 0.55, on ? 2.6 : 0.02, { roughness: 0.2 }),
    x,
    y + bh / 2,
    z,
  );
  b.scale.y = bh / 2 / r;
  b.castShadow = false;
  if (on && power) bulb(g, x, y + 0.03, z, power, 8);
}
