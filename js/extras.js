// Cube cabinet, lamps and books
import * as THREE from 'three';
import { rnd, mat, wood, metal, add, B, C, rod, shine, bulb } from './parts.js';
import { grid } from './checks.js';
import { FRONTS } from './catalog.js';

const HEX = /^#[0-9a-f]{6}$/i;

// Vertical slats with dark gaps on a door
function slats(g, m, dark, x, y, z, w, h) {
  B(g, dark, x, y, z - 0.004, w, h, 0.01);
  const n = 24,
    p = w / n,
    k = new THREE.InstancedMesh(new THREE.BoxGeometry(p - 0.005, h, 0.012), m, n),
    q = new THREE.Matrix4();
  for (let i = 0; i < n; i++) k.setMatrixAt(i, q.makeTranslation(x - w / 2 + (i + 0.5) * p, y + h / 2, z + 0.003));
  k.castShadow = k.receiveShadow = true;
  g.add(k);
}

// Grid of compartments of about 60 x 64 cm each. it.open = numbers of the compartments without a door, counted from the bottom left
// c = carcass (it.wood: with grain), it.front = doors (it.door: 'framed', 'wood', 'framed_wood' or 'slatted'), it.worktop = wooden top, it.legs = leg height in cm
// it.fields = different color for single doors, { compartment number: color }
export function cube_cabinet(g, w, d, h, c, it) {
  const { cols, rows, open, y0 } = grid(it),
    top = HEX.test(it.worktop) ? 0.012 : 0,
    H = h - top,
    cw = w / cols,
    Y = y0.map((v) => (v / it.h) * H),
    t = 0.018,
    bd = d - 0.02;
  const fc = HEX.test(it.front) ? it.front : c,
    body = (k, up) => {
      const q = new THREE.Color(c).multiplyScalar(k);
      return it.wood ? wood(q, up) : mat(q, { roughness: 0.45 });
    };
  const m = body(1, true),
    flat = body(1, false),
    made = new Map();
  const look = (k, child) => {
    if (!made.has(k))
      made.set(k, {
        child,
        front: /wood|slatted/.test(child)
          ? wood(k, true)
          : mat(new THREE.Color(k).multiplyScalar(0.985), { roughness: k === c ? 0.38 : 0.6 }),
        gap: mat(new THREE.Color(k).multiplyScalar(0.45)),
        dark: mat(new THREE.Color(k).multiplyScalar(0.3)),
      });
    return made.get(k);
  };
  B(g, body(0.96, true), 0, 0, -d / 2 + 0.004, w - 0.004, H, 0.008);
  for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || i === cols;
    if (!edge && it.undivided) continue;
    B(g, m, -w / 2 + i * cw + (i === 0 ? t / 2 : i === cols ? -t / 2 : 0), 0, -0.01, edge ? t : 2 * t, H, bd);
  }
  for (let j = 0; j <= rows; j++)
    B(g, flat, 0, j === 0 ? 0 : j === rows ? H - t : Y[j] - t / 2, -0.01, w - 0.002, t, bd - 0.001);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (open.has(j * cols + i)) continue;
      const own = it.fields?.[j * cols + i],
        { child, front, gap, dark } =
          HEX.test(own) && own !== fc ? look(own, FRONTS.find((f) => f[1] === own)?.[2] || '') : look(fc, it.door);
      const x = -w / 2 + (i + 0.5) * cw,
        rh = Y[j + 1] - Y[j],
        y = Y[j] + 0.0015,
        fw = cw - 0.003,
        fh = rh - 0.003,
        z = d / 2 - 0.009,
        b = child === 'framed_wood' ? 0.055 : 0.016;
      B(g, gap, x, Y[j] + 0.01, d / 2 - 0.024, cw - 0.02, rh - 0.02, 0.004);
      if (child === 'slatted') {
        slats(g, front, dark, x, y, z, fw, fh);
        continue;
      }
      if (!/^framed/.test(child)) {
        B(g, front, x, y, z, fw, fh, 0.018);
        continue;
      }
      B(g, front, x, y, z - 0.002, fw, fh, 0.014);
      for (const s of [-1, 1]) {
        B(g, front, x + (s * (fw - b)) / 2, y, z, b, fh, 0.018);
        B(g, front, x, s < 0 ? y : y + fh - b, z, fw - 2 * b, b, 0.018);
      }
    }
  if (top) B(g, wood(it.worktop), 0, H, 0, w, top, d);
  const leg = Math.min(it.legs || 0, it.y || 0) / 100;
  if (leg > 0)
    for (let i = 0; i <= cols; i++)
      for (const z of [-1, 1])
        B(
          g,
          m,
          Math.max(-w / 2 + 0.05, Math.min(w / 2 - 0.05, -w / 2 + i * cw)),
          -leg,
          z * (d / 2 - 0.06),
          0.035,
          leg,
          0.035,
        );
}

export function globe_lamp(g, w, d, h, c, it) {
  const r = Math.min(w, d) / 2,
    k = add(g, new THREE.SphereGeometry(r, 40, 28), shine(c, 0.25, 1.7, { roughness: 0.25 }), 0, h - r, 0);
  k.castShadow = false;
  C(g, mat('#f1f0ec'), 0, 0, 0, r * 0.55, 0.014);
  bulb(g, 0, h - r, 0, 1.5);
}
export function tripod_lamp(g, w, d, h, c) {
  const r = Math.min(w, d) / 2,
    ash = wood('#d9b98c'),
    sh = h * 0.5;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    rod(
      g,
      ash,
      [Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86],
      [Math.cos(a) * r * 0.25, h - sh + 0.02, Math.sin(a) * r * 0.25],
      0.0065,
    );
  }
  add(
    g,
    new THREE.CylinderGeometry(r * 0.97, r, sh, 40, 1, true),
    shine(c, 0.3, 1.5, { side: THREE.DoubleSide }),
    0,
    h - sh / 2,
    0,
  ).castShadow = false;
  bulb(g, 0, h - sh * 0.5, 0, 1.1);
}
// Tall pleated shade, narrower at the top, on three beech legs
export function paper_lamp(g, w, d, h, c) {
  const R0 = Math.min(w, d) / 2,
    y0 = h * 0.17,
    sh = h - y0,
    r = R0 * 0.73,
    beech = wood('#d3a877'),
    geo = new THREE.CylinderGeometry(r * 0.62, r, sh, 96, 1, true),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++)
    if ((i % 97) % 2) {
      p.setX(i, p.getX(i) * 0.955);
      p.setZ(i, p.getZ(i) * 0.955);
    }
  geo.computeVertexNormals();
  add(g, geo, shine(c, 0.28, 1.15, { side: THREE.DoubleSide }), 0, y0 + sh / 2, 0).castShadow = false;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.3;
    rod(
      g,
      beech,
      [Math.cos(a) * R0 * 0.96, 0, Math.sin(a) * R0 * 0.96],
      [Math.cos(a) * r * 0.7, y0 + 0.12, Math.sin(a) * r * 0.7],
      0.011,
    );
  }
  bulb(g, 0, h * 0.42, 0, 1.5);
  bulb(g, 0, h * 0.8, 0, 1.3);
}
// it.upward = shines up at the wall instead of down
export function led_strip(g, w, d, h, c, it) {
  const up = !!it.upward;
  B(g, metal('#b9bcc2'), 0, h * 0.4, 0, w, h * 0.6, d);
  B(g, shine(c, 0.3, 2.4), 0, up ? h : 0, 0, w - 0.01, h * 0.45, d * 0.7).castShadow = false;
  const l = new THREE.RectAreaLight('#ffc489', 0, w, 0.06);
  l.position.set(0, up ? h * 1.5 : -0.004, 0.02);
  l.rotation.x = up ? Math.PI / 2 : -Math.PI / 2;
  l.visible = false;
  l.userData.power = up ? 26 : 14;
  g.add(l);
  if (up)
    for (const [y, z, hh, ry, p] of [
      [0.1, 0.16, 0.1, 0, 5],
      [0.4, 0.02, 0.7, Math.PI, 0.9],
    ]) {
      // bright strip on the wall, then its reflection into the room
      const f = new THREE.RectAreaLight('#ffc489', 0, w, hh);
      f.position.set(0, y, z);
      f.rotation.y = ry;
      f.visible = false;
      f.userData.power = p;
      g.add(f);
    }
}
// Shines up toward the back at an angle, casts the foliage as a shadow on wall and ceiling
export function plant_spot(g, w, d, h, c) {
  const m = mat(c, { roughness: 0.4, metalness: 0.4 }),
    r = Math.min(w, d) / 2;
  C(g, m, 0, 0, 0, r, 0.012);
  rod(g, m, [0, 0.01, 0], [0, h * 0.5, 0], 0.006);
  const k = C(g, m, 0, h * 0.35, 0, r * 0.6, h * 0.65, r * 0.75);
  k.rotation.x = -0.3;
  const f = C(g, shine('#fff3dc', 0.3, 2.4), 0, h * 0.99, -h * 0.12, r * 0.62, 0.003);
  f.rotation.x = -0.3;
  f.castShadow = false;
  const l = new THREE.SpotLight('#ffc07c', 0, 4.5, 0.62, 0.7, 1.5);
  l.position.set(0, h + 0.02, -0.02);
  l.target.position.set(0, 1.7, -0.42);
  l.castShadow = true;
  l.shadow.mapSize.set(1024, 1024);
  l.shadow.bias = -0.002;
  l.shadow.radius = 4;
  l.shadow.camera.near = 0.05;
  l.visible = false;
  l.userData.power = 9;
  g.add(l, l.target);
}

export function book_row(g, w, d, h, c, it) {
  const r = rnd(3 + [...String(it.id)].reduce((a, k) => (a * 31 + k.charCodeAt(0)) & 0xffff, 7));
  const m = ['#2f4a6b', '#a5452f', c, '#4c5a4f', '#e8e4da', '#7a3b4e', '#c98f3a', '#383c44'].map((k) =>
    mat(k, { roughness: 0.85 }),
  );
  let x = -w / 2;
  while (x < w / 2 - 0.012) {
    const bw = Math.min(w / 2 - x, 0.016 + r() * 0.028),
      bd = d * (0.78 + r() * 0.22);
    B(g, m[(r() * 8) | 0], x + bw / 2, 0, -d / 2 + bd / 2, bw - 0.0012, h * (0.74 + r() * 0.26), bd);
    x += bw;
  }
}

// Cable bundle at the back of the PC: comes out at the back and drops down behind the furniture
export function cables(g, w, d, h, y, side = 0) {
  const end = y > 5 ? 0.26 - y / 100 : 0.012,
    m = mat('#1b1c1f', { roughness: 0.75 });
  for (const [u, v, r, o] of [
    [-0.08, 0.86, 0.0035, 0.046],
    [-0.02, 0.8, 0.003, 0.05],
    [0.03, 0.74, 0.0035, 0.044],
    [-0.06, 0.46, 0.0045, 0.052],
    [0.0, 0.42, 0.004, 0.046],
    [0.07, 0.14, 0.0055, 0.04],
  ]) {
    const p = [
      [u, h * v, -d / 2],
      [u, h * v - 0.004, -d / 2 - o * 0.8],
      [u * 0.8, h * v - 0.05, -d / 2 - o],
      [u * 0.35, Math.min(0.03, h * v - 0.06), -d / 2 - 0.045],
      [u * 0.25, end, -d / 2 - 0.045],
    ];
    if (y <= 5) p.push([u * 0.25 + 0.1, 0.01, -d / 2 - 0.06]);
    // side = distance in cm to the edge where the cables drop, if the back does not face the wall
    if (side) {
      const s = side / 100 + u * 0.2,
        k = -d / 2 - 0.055 + u * 0.25;
      p.splice(
        2,
        3,
        [u, h * v - 0.05, k - 0.012],
        [u + 0.03, Math.min(0.05, h * v * 0.4), k],
        [u + (s - u) * 0.4, 0.008, k],
        [s - 0.03, 0.008, k],
        [s, -0.03, k],
        [s, end, k + 0.03],
      );
    }
    add(
      g,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          p.map((q) => new THREE.Vector3(...q)),
          false,
          'catmullrom',
          0.3,
        ),
        40,
        r,
        7,
      ),
      m,
      0,
      0,
      0,
    );
  }
}

// Plain wooden dressers: 'smooth' = three fronts before the carcass with a grip gap, 'plinth' = four drawers in a frame with small knobs
export function chest(g, w, d, h, c, style) {
  const m = wood(c),
    side = wood(c, true),
    gap = mat(new THREE.Color(c).multiplyScalar(0.35)),
    t = 0.022,
    frame = style === 'plinth';
  const foot = frame ? 0.09 : 0.055,
    H = h - t - foot,
    parts = frame ? [1.25, 1.25, 1.2, 0.8] : [1, 1, 1],
    sum = parts.reduce((a, b) => a + b),
    z = frame ? d / 2 - 0.012 : d / 2 - 0.009,
    iw = frame ? w - 2 * t : w;
  B(g, m, 0, h - t, 0, w, t, d);
  B(g, m, 0, 0, frame ? 0 : -0.012, w, foot, frame ? d : d - 0.024);
  B(g, gap, 0, foot, -0.012, w - 2 * t, H, d - 0.03);
  for (const x of [-1, 1]) B(g, side, x * (w / 2 - t / 2), foot, frame ? 0 : -0.012, t, H, frame ? d : d - 0.024);
  let y = foot;
  for (const p of parts) {
    const fh = (p / sum) * H,
      cut = frame ? 0.005 : 0.014;
    B(g, m, 0, y + 0.002, z, iw - 0.006, fh - cut, 0.018);
    if (frame) C(g, m, 0, y + fh - 0.045, d / 2 + 0.003, 0.009, 0.016).rotation.x = Math.PI / 2;
    y += fh;
  }
}

// Three stepped wooden rings, white disc at the bottom (ceiling_lamp with style: 'rings')
function woodRings(g, w, d, h, c, it) {
  const R0 = Math.min(w, d) / 2,
    on = !!it.on,
    wood = mat(c, { roughness: 0.55, side: THREE.DoubleSide }),
    edge = mat(new THREE.Color(c).multiplyScalar(1.12), { roughness: 0.6 }),
    glow = (day, night) => shine('#fffaf0', day, on ? night : 0.02);
  [
    [1, 0.6, 1],
    [0.89, 0.3, 0.74],
    [0.76, 0, 0.46],
  ].forEach(([k, a, b]) => {
    const r = R0 * k,
      y0 = h * a,
      y1 = h * b,
      t = 0.004;
    add(g, new THREE.CylinderGeometry(r, r, y1 - y0, 72, 1, true), wood, 0, (y0 + y1) / 2, 0);
    add(g, new THREE.CylinderGeometry(r - t, r - t, y1 - y0, 72, 1, true), wood, 0, (y0 + y1) / 2, 0);
    for (const y of [y0, y1])
      add(g, new THREE.RingGeometry(r - t, r, 72), edge, 0, y, 0).rotation.x = y === y0 ? Math.PI / 2 : -Math.PI / 2;
  });
  C(g, glow(0.35, 2), 0, h * 0.14, 0, R0 * 0.75, 0.006, R0 * 0.75, 64).castShadow = false;
  C(g, mat('#efeee9'), 0, h - 0.01, 0, R0 * 0.72, 0.01, R0 * 0.72, 56).castShadow = false;
  if (on) bulb(g, 0, -0.06, 0, 5.5, 8);
}

// Round fabric shade right below the ceiling, wrapped in cord. it.on = lit in the evening light
export function ceiling_lamp(g, w, d, h, c, it) {
  if (it.style === 'rings') return woodRings(g, w, d, h, c, it);
  const r = Math.min(w, d) / 2,
    on = !!it.on,
    cord = mat(c, { roughness: 1 }),
    n = 84,
    q = new THREE.Matrix4();
  const glow = (day, night) => shine('#fffaf0', day, on ? night : 0.02);
  add(
    g,
    new THREE.CylinderGeometry(r - 0.012, r - 0.012, h - 0.012, 56, 1, true),
    glow(0.2, 0.9),
    0,
    h / 2,
    0,
  ).castShadow = false;
  C(g, glow(0.35, 2), 0, 0.006, 0, r - 0.03, 0.006, r - 0.03, 56).castShadow = false;
  C(g, mat('#efeee9'), 0, h - 0.008, 0, r - 0.014, 0.008, r - 0.014, 56).castShadow = false;
  const k = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0042, 0.0042, h - 0.01, 6), cord, n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.setMatrixAt(i, q.makeTranslation(Math.cos(a) * (r - 0.005), h / 2, Math.sin(a) * (r - 0.005)));
  }
  g.add(k);
  for (const [y, rr, t] of [
    [0.008, r - 0.016, 0.014],
    [h - 0.006, r - 0.006, 0.006],
  ])
    add(g, new THREE.TorusGeometry(rr, t, 10, 64), cord, 0, y, 0).rotation.x = Math.PI / 2;
  if (on) bulb(g, 0, -0.06, 0, 5.5, 8);
}
