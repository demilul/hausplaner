import * as THREE from 'three';
import { shadowBlob } from './textures.js';
import { rnd, mat, wood, metal, fabric, add, B, R, C, rod, shine, bulb } from './parts.js';
import {
  book_row,
  cables,
  chest,
  ceiling_lamp,
  tripod_lamp,
  globe_lamp,
  led_strip,
  paper_lamp,
  plant_spot,
  cube_cabinet,
} from './extras.js';
import { buildFixtures } from './fixtures.js';
import { CATALOG, SCREENS } from './catalog.js';
import { SLEEPER_SOFA } from './checks.js';
import { cushions } from './soft.js';
import { type } from './art.js';
import { buildPlant } from './plants.js';
import { buildClassics } from './classics.js';

const build = {
  desk(g, w, d, h, c) {
    const m = metal(),
      t = 0.026,
      l = 0.04;
    B(g, wood(c), 0, h - t, 0, w, t, d);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) B(g, m, x * (w / 2 - 0.06), 0, z * (d / 2 - 0.06), l, h - t, l);
      B(g, m, x * (w / 2 - 0.06), h - t - 0.05, 0, l, 0.05, d - 0.16);
    }
    B(g, m, 0, h - t - 0.05, -d / 2 + 0.06, w - 0.16, 0.05, 0.02);
  },
  standing_desk(g, w, d, h, c, it) {
    // Frame color via it.frame_color, control panel at the front right
    const m = mat(okColor(it.frame_color, '#1d1f23'), { roughness: 0.5, metalness: 0.25 }),
      t = 0.026,
      x0 = w / 2 - 0.22;
    B(g, mat('#2b2e33'), w / 2 - 0.27, h - t - 0.035, d / 2 - 0.012, 0.13, 0.034, 0.03);
    B(g, wood(c), 0, h - t, 0, w, t, d);
    B(g, m, 0, h - t - 0.05, 0, 2 * x0, 0.05, 0.06);
    for (const x of [-x0, x0]) {
      B(g, m, x, 0, 0, 0.08, 0.03, d - 0.1);
      B(g, m, x, 0.03, 0, 0.08, h * 0.55, 0.06);
      B(g, m, x, 0.03, 0, 0.06, h - t - 0.03, 0.045);
      B(g, m, x, h - t - 0.03, 0, 0.05, 0.03, d - 0.16);
    }
  },
  computer(g, w, d, h, c, it) {
    cables(g, w, d, h, it.y || 0, it.cable_edge);
    // Glass on the left and front, mainboard on the right inner side, fan rings
    const m = mat(c, { roughness: 0.55, metalness: 0.3 }),
      dark = mat('#121316', { roughness: 0.7 }),
      p = 0.006,
      f = 0.02,
      ih = h - f;
    const glass = mat('#1a1c20', {
      transparent: true,
      opacity: 0.46,
      roughness: 0.04,
      metalness: 0.1,
      depthWrite: false,
    });
    const ring = mat('#cfd2d8', { roughness: 0.4 });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) B(g, dark, x * (w / 2 - 0.04), 0, z * (d / 2 - 0.05), 0.04, f, 0.05);
    B(g, m, 0, f, 0, w, 0.02, d);
    B(g, m, 0, h - 0.016, 0, w, 0.016, d);
    B(g, dark, -0.02, h - 0.0155, 0, w * 0.68, 0.016, d * 0.86);
    B(g, m, 0, f, -d / 2 + p / 2, w, ih, p);
    B(g, m, w / 2 - p / 2, f, 0, p, ih, d);
    B(g, m, w / 2 - w * 0.15, f, d / 2 - p / 2, w * 0.3, ih, p);
    B(g, dark, w * 0.2, f + 0.02, -0.01, 0.006, ih - 0.04, d - 0.03);
    B(g, mat('#23262b', { metalness: 0.6, roughness: 0.4 }), 0.0, f + ih * 0.3, -0.07, w * 0.42, 0.055, d * 0.62);
    B(g, mat('#33373d', { metalness: 0.5 }), w * 0.13, f + ih * 0.56, -0.12, 0.02, 0.12, 0.1);
    for (const z of [0.03, 0.045]) B(g, mat('#a9adb4'), w * 0.14, f + ih * 0.52, z, 0.03, 0.13, 0.006);
    C(g, dark, w * 0.1, f + ih * 0.6, -0.03, 0.035, 0.05).rotation.z = Math.PI / 2;
    B(g, dark, -0.01, h - 0.075, -0.01, w * 0.5, 0.05, d * 0.84);
    const fan = (x, y, z, rx, ry) => {
      for (const [geo, k] of [
        [new THREE.TorusGeometry(0.055, 0.0045, 10, 40), ring],
        [new THREE.CircleGeometry(0.052, 32), dark],
      ])
        add(g, geo, k, x, y, z).rotation.set(rx, ry, 0);
    };
    for (let i = 0; i < 3; i++) {
      fan(w * 0.17, f + 0.09 + i * 0.128, d / 2 - 0.085, 0, -Math.PI / 2);
      fan(-0.02, f + 0.03, -d / 2 + 0.1 + i * 0.128, -Math.PI / 2, 0);
    }
    fan(-0.03, f + ih * 0.7, -d / 2 + 0.02, 0, 0);
    B(g, glass, -w / 2 + 0.003, f + 0.02, 0, 0.005, ih - 0.036, d).castShadow = false;
    B(g, glass, -w * 0.15, f + 0.02, d / 2 - 0.003, w * 0.7, ih - 0.036, 0.005).castShadow = false;
  },
  monitor_arm(g, w, d, h, c, it) {
    const m = mat(c, { roughness: 0.5, metalness: 0.2 }),
      s = SCREENS[it.inches],
      ph = Math.min(h, s ? s[it.portrait ? 0 : 1] / 100 : it.portrait ? w * 1.7 : w * 0.595);
    const y = h - ph,
      z = d / 2 - 0.018,
      yc = y + ph / 2,
      bk = -d / 2 + 0.045;
    R(g, m, 0, y, z, w, ph, 0.03, 0.006);
    B(
      g,
      mat('#0a0b0e', { roughness: 0.18, metalness: 0.1 }),
      0,
      y + (it.portrait ? 0.008 : 0.02),
      z + 0.0155,
      w - (it.portrait ? 0.028 : 0.014),
      ph - (it.portrait ? 0.016 : 0.028),
      0.002,
    );
    R(g, m, 0, yc - ph * 0.22, z - 0.025, w * 0.6, ph * 0.44, 0.03, 0.01);
    C(g, m, 0, 0, bk, 0.036, 0.025);
    C(g, m, 0, 0.025, bk, 0.017, yc * 0.7);
    rod(g, m, [0, yc * 0.72, bk], [0.12, yc * 0.86, -0.035], 0.016);
    rod(g, m, [0.12, yc * 0.86, -0.035], [0, yc, z - 0.05], 0.016);
  },
  country_dresser(g, w, d, h, c, it) {
    if (it.style) return chest(g, w, d, h, c, it.style);
    // Post carcass with an overhanging top, three drawers and dark knobs
    const m = mat(c, { roughness: 0.5 }),
      gapM = mat(new THREE.Color(c).multiplyScalar(0.55)),
      knob = mat('#26272a', { roughness: 0.4, metalness: 0.4 });
    const t = 0.024,
      p = 0.045,
      leg = 0.09,
      bw = w - 0.03,
      bd = d - 0.03,
      n = 3,
      fh = (h - t - leg - 0.012) / n;
    B(g, m, 0, h - t, 0, w, t, d);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) B(g, m, x * (bw / 2 - p / 2), 0, z * (bd / 2 - p / 2), p, h - t, p);
      B(g, m, x * (bw / 2 - 0.012), leg - 0.03, 0, 0.018, h - t - leg + 0.03, bd - 2 * p);
    }
    B(g, gapM, 0, leg, -0.012, bw - 2 * p, h - t - leg, bd - 0.03);
    for (let i = 0; i < n; i++) {
      const y = leg + 0.006 + i * fh;
      B(g, m, 0, y + 0.003, bd / 2 - 0.014, bw - 2 * p - 0.006, fh - 0.006, 0.02);
      for (const x of [-1, 1]) {
        const k = add(g, new THREE.SphereGeometry(0.017, 18, 14), knob, x * w * 0.27, y + fh / 2, bd / 2 + 0.017);
        k.scale.z = 0.8;
      }
    }
  },
  office_chair(g, w, d, h, c) {
    const f = fabric(c),
      m = metal('#8d9197'),
      r = Math.min(w, d) / 2,
      s = Math.min(0.48, h * 0.44);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3,
        leg = B(g, m, Math.cos(a) * r * 0.45, 0.06, Math.sin(a) * r * 0.45, r * 0.9, 0.03, 0.045);
      leg.rotation.y = -a;
      C(g, metal('#22252a'), Math.cos(a) * r * 0.88, 0, Math.sin(a) * r * 0.88, 0.028, 0.055);
    }
    C(g, m, 0, 0.06, 0, 0.028, s - 0.1);
    R(g, f, 0, s - 0.07, 0.02, w * 0.76, 0.08, d * 0.74, 0.04);
    const back = R(g, f, 0, s + 0.08, -d * 0.36, w * 0.7, h - s - 0.09, 0.06, 0.03);
    back.rotation.x = -0.1;
    B(g, m, 0, s - 0.05, -d * 0.36, 0.06, 0.2, 0.025);
    for (const x of [-1, 1]) {
      B(g, m, x * w * 0.42, s - 0.02, 0, 0.03, 0.2, 0.04);
      R(g, metal('#22252a'), x * w * 0.42, s + 0.18, 0.02, 0.07, 0.03, 0.25, 0.012);
    }
  },
  fronts(g, w, d, h, c, cols, rows, base) {
    const body = mat(c, { roughness: 0.5 }),
      gap = 0.004,
      front = mat(new THREE.Color(c).multiplyScalar(0.985), { roughness: 0.45 });
    if (base) B(g, metal('#5a5e66'), 0, 0, -0.01, w - 0.04, base, d - 0.06);
    B(g, mat(new THREE.Color(c).multiplyScalar(0.6)), 0, base + 0.001, -0.012, w - 0.016, h - base - 0.02, d - 0.026);
    B(g, body, 0, h - 0.018, 0, w, 0.018, d);
    const fw = w / cols,
      fh = (h - base - 0.018) / rows;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = -w / 2 + fw * (i + 0.5),
          y = base + fh * j;
        B(g, front, x, y + gap / 2, d / 2 - 0.01, fw - gap, fh - gap, 0.02);
        const hx = rows > 1 || cols === 1 ? 0 : (i % 2 ? -1 : 1) * (fw / 2 - 0.045);
        if (rows > 1) B(g, metal('#8d9197'), x, y + fh - 0.05, d / 2 + 0.008, Math.min(0.16, fw * 0.5), 0.01, 0.016);
        else B(g, metal('#8d9197'), x + hx, y + fh * 0.5 - 0.08, d / 2 + 0.008, 0.01, 0.16, 0.016);
      }
    for (const s of [-1, 1]) B(g, body, s * (w / 2 - 0.006), base, -0.01, 0.012, h - base - 0.018, d - 0.02);
  },
  drawer_unit(g, w, d, h, c) {
    build.fronts(g, w, d, h, c, 1, 3, 0.05);
  },
  sideboard(g, w, d, h, c) {
    build.fronts(g, w, d, h, c, Math.max(1, Math.round(w / 0.45)), 1, 0.08);
  },
  tall_cabinet(g, w, d, h, c) {
    build.fronts(g, w, d, h, c, Math.max(1, Math.round(w / 0.5)), 1, 0.06);
  },
  shelf(g, w, d, h, c, it) {
    const m = wood(c),
      t = 0.02,
      cols = Math.max(1, Math.round(w / 0.8)),
      rows = Math.max(1, Math.round((h - t) / 0.36));
    const cw = (w - t) / cols,
      rh = (h - t) / rows,
      r = rnd(1 + [...String(it.id)].reduce((a, k) => (a * 31 + k.charCodeAt(0)) & 0xffff, 7));
    for (let i = 0; i <= cols; i++) B(g, m, -w / 2 + t / 2 + i * cw, 0, 0, t, h, d);
    for (let j = 0; j <= rows; j++) B(g, m, 0, j * rh, 0, w - t, t, d - 0.004);
    B(g, mat(new THREE.Color(c).multiplyScalar(0.9)), 0, 0, -d / 2 + 0.004, w - t, h, 0.006);
    const cols2 = ['#2f4a6b', '#a5452f', '#d8c9a8', '#4c5a4f', '#e8e4da', '#7a3b4e', '#c98f3a', '#383c44'];
    const books = cols2.map((k) => mat(k, { roughness: 0.85 }));
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        if (r() < 0.25) continue;
        let x = -w / 2 + t + i * cw + 0.01;
        const end = x + (cw - t) * (0.35 + r() * 0.55);
        while (x < end) {
          const bw = 0.015 + r() * 0.03,
            bh = Math.min(rh - 0.05, 0.19 + r() * 0.1),
            bd = Math.min(d - 0.05, 0.14 + r() * 0.07);
          B(g, books[(r() * 8) | 0], x + bw / 2, j * rh + t, -d / 2 + 0.02 + bd / 2, bw - 0.001, bh, bd);
          x += bw;
        }
      }
  },
  wall_shelf(g, w, d, h, c) {
    B(g, wood(c), 0, 0, 0, w, h, d);
  },
  monitor(g, w, d, h, c) {
    const m = metal(c);
    R(g, m, 0, h - w * 0.58, 0, w, w * 0.58, 0.035, 0.01);
    B(
      g,
      new THREE.MeshStandardMaterial({
        color: '#0d1622',
        emissive: '#24406b',
        emissiveIntensity: 0.5,
        roughness: 0.25,
      }),
      0,
      h - w * 0.58 + 0.012,
      0.0185,
      w - 0.024,
      w * 0.58 - 0.024,
      0.002,
    );
    B(g, m, 0, 0.012, -0.03, 0.05, h - w * 0.35, 0.02);
    R(g, m, 0, 0, -0.01, w * 0.4, 0.014, d * 0.9, 0.006);
  },
  // it.motif = drawn motif from art.js, it.frame_color = color of the frame
  picture(g, w, d, h, c, it) {
    const map = type(it.motif);
    if (map) {
      const m = wood(okColor(it.frame_color, '#dfc08f')),
        b = 0.012;
      for (const x of [-1, 1]) B(g, m, (x * (w - b)) / 2, 0, 0, b, h, d);
      for (const y of [0, h - b]) B(g, m, 0, y, 0, w - 2 * b, b, d);
      B(g, mat('#ffffff', { map, roughness: 0.55 }), 0, b, -d / 2 + 0.003, w - 2 * b, h - 2 * b, 0.004);
      return;
    }
    if (it.frame_color) {
      // framed print without a drawn motif: just the base color with a light border
      const m = wood(okColor(it.frame_color)),
        b = 0.018;
      for (const x of [-1, 1]) B(g, m, (x * (w - b)) / 2, 0, 0, b, h, d);
      for (const y of [0, h - b]) B(g, m, 0, y, 0, w - 2 * b, b, d);
      B(g, mat('#f3efe6'), 0, b, -d / 2 + 0.004, w - 2 * b, h - 2 * b, 0.006);
      B(g, mat(c, { roughness: 0.4 }), 0, b + h * 0.07, -d / 2 + 0.008, (w - 2 * b) * 0.84, (h - 2 * b) * 0.86, 0.001);
      return;
    }
    B(g, mat('#2b2e34'), 0, 0, 0, w, h, d);
    B(g, mat(c, { roughness: 0.35 }), 0, 0.02, d / 2, w - 0.04, h - 0.04, 0.004);
  },
  ac_unit(g, w, d, h, c) {
    const m = mat(c, { roughness: 0.35 }),
      dark = mat('#4a4e55', { roughness: 0.8 });
    B(g, m, 0, 0.012, -d / 2 + 0.03, w - 0.01, h - 0.024, 0.06);
    R(g, m, 0, 0.03, 0.004, w, h - 0.03, d - 0.008, 0.045);
    B(g, dark, 0, 0.018, 0.01, w - 0.09, 0.02, d - 0.08);
    const flap = R(g, m, 0, 0.016, d / 2 - 0.055, w - 0.1, 0.01, 0.075, 0.004);
    flap.rotation.x = 0.42;
    for (let i = 0; i < 5; i++) B(g, dark, 0, h - 0.004, -d / 2 + 0.06 + i * 0.024, w - 0.12, 0.005, 0.01);
    B(
      g,
      new THREE.MeshStandardMaterial({ color: '#dfe6ea', emissive: '#7fd0ff', emissiveIntensity: 0.6 }),
      w / 2 - 0.09,
      0.085,
      d / 2 - 0.0005,
      0.035,
      0.005,
      0.002,
    );
  },
  sleeper_sofa(g, w, d, h, c, it) {
    // Corner sofa with the chaise on the left or right (seen from the front), pull-out bed
    const f = fabric(c),
      dk = mat('#17181a'),
      seam = fabric(new THREE.Color(c).multiplyScalar(0.72)),
      s = it.left ? -1 : 1;
    const arm = w * 0.083,
      sh = h * 0.5625,
      ah = h * 0.7375,
      leg = 0.05,
      sd = d * SLEEPER_SOFA.seat,
      cw = w * SLEEPER_SOFA.chaise,
      zb = -d / 2,
      zs = zb + sd;
    const xa = -w / 2 + arm,
      xc = w / 2 - cw,
      xi = w / 2 - arm,
      xo = w / 2;
    const slab = (m, pts, y0, y1, e) => {
      const p = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(s * x, z))),
        geo = new THREE.ExtrudeGeometry(p, {
          depth: y1 - y0 - 2 * e,
          bevelThickness: e,
          bevelSize: e,
          bevelOffset: -e,
          bevelSegments: 4,
        });
      geo.rotateX(Math.PI / 2);
      add(g, geo, m, 0, y1 - e, 0);
    };
    const rect = (x0, x1, z0, z1) => [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    const ell = (e) => [
      [xc + e, zb + 0.1],
      [xi - e, zb + 0.1],
      [xi - e, zs + 0.004],
      [xo - e, zs + 0.004],
      [xo - e, d / 2 - e],
      [xc + e, d / 2 - e],
    ];
    slab(f, ell(0.012), leg, sh - 0.15, 0.01);
    slab(f, ell(0.002), sh - 0.155, sh, 0.035);
    slab(f, rect(xa, xc, zb + 0.1, zs - 0.014), leg, sh - 0.15, 0.01);
    slab(f, rect(xa + 0.002, xc - 0.002, zb + 0.1, zs), sh - 0.155, sh, 0.035);
    if (it.bed) {
      slab(f, rect(xa + 0.01, xc - 0.004, zs + 0.004, d / 2 - 0.012), leg, sh - 0.15, 0.01);
      slab(f, rect(xa + 0.01, xc - 0.004, zs + 0.004, d / 2), sh - 0.155, sh, 0.035);
    }
    R(g, f, 0, leg, zb + 0.06, w - 0.01, h * 0.8 - leg, 0.12, 0.04);
    for (const x of [-1, 1]) R(g, f, x * (w / 2 - arm / 2), leg, zb + sd / 2, arm, ah - leg, sd, 0.05);
    const n = 3,
      kw = (w - 2 * arm) / n,
      kh = h - sh + 0.03;
    for (let i = 0; i < n; i++) {
      const k = new THREE.Group();
      k.position.set(-w / 2 + arm + kw * (i + 0.5), sh - 0.02, zb + 0.22);
      k.rotation.x = -0.1;
      g.add(k);
      R(k, f, 0, 0, 0, kw - 0.006, kh, 0.2, 0.06);
      B(k, seam, 0, kh / 2 - 0.0015, 0.0995, kw * 0.8, 0.003, 0.002);
      B(k, seam, 0, kh * 0.16, 0.0995, 0.003, kh * 0.68, 0.002);
      const b = add(k, new THREE.SphereGeometry(0.012, 14, 10), seam, 0, kh / 2, 0.1);
      b.scale.z = 0.4;
    }
    cushions(g, sh, it.cushions);
    const legs = [
      [-w / 2 + 0.07, zb + 0.07],
      [w / 2 - 0.07, zb + 0.07],
      [-w / 2 + 0.07, zs - 0.07],
      [xc - 0.06, zs - 0.07],
      [xc + 0.07, d / 2 - 0.07],
      [xo - 0.07, d / 2 - 0.07],
    ];
    if (it.bed) legs.push([xa + 0.08, d / 2 - 0.07], [xc - 0.07, d / 2 - 0.07]);
    for (const [x, z] of legs) B(g, dk, s * x, 0, z, 0.075, leg + 0.012, 0.075);
  },
  sofa(g, w, d, h, c, it, seats = Math.max(1, Math.round((w - 0.4) / 0.75))) {
    const f = fabric(c),
      arm = Math.min(0.18, w * 0.16),
      sh = Math.min(0.44, h * 0.54),
      leg = 0.08,
      iw = w - 2 * arm;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) C(g, metal(), x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08), 0.015, leg);
    R(g, f, 0, leg, 0, w - 0.02, sh - leg - 0.13, d - 0.02, 0.03);
    R(g, f, 0, leg, -d / 2 + 0.1, w, h - leg, 0.2, 0.07);
    for (const x of [-1, 1]) R(g, f, x * (w / 2 - arm / 2), leg, 0, arm, Math.min(h - leg, sh + 0.12), d, 0.06);
    for (let i = 0; i < seats; i++) {
      const cw = iw / seats,
        x = -iw / 2 + cw * (i + 0.5);
      R(g, f, x, sh - 0.14, 0.09, cw - 0.008, 0.15, d - 0.2, 0.05);
      const b = R(g, f, x, sh - 0.01, -d / 2 + 0.27, cw - 0.015, h - sh + 0.03, 0.15, 0.06);
      b.rotation.x = -0.14;
    }
  },
  armchair(g, w, d, h, c, it) {
    build.sofa(g, w, d, h, c, it, 1);
  },
  bed(g, w, d, h, c) {
    const m = wood(c),
      top = Math.min(0.5, h * 0.62);
    B(g, m, 0, 0, -d / 2 + 0.015, w, h, 0.03);
    B(g, m, 0, 0.1, 0.015, w, 0.2, d - 0.03);
    for (const x of [-1, 1]) B(g, m, x * (w / 2 - 0.04), 0, d / 2 - 0.05, 0.05, 0.1, 0.05);
    R(g, fabric('#f3f1ec'), 0, 0.24, 0.015, w - 0.03, top - 0.24, d - 0.08, 0.05);
    R(g, fabric('#8fa3b8'), 0, top - 0.09, d * 0.15, w + 0.0, 0.12, d * 0.66, 0.05);
    const n = w > 1.3 ? 2 : 1;
    for (let i = 0; i < n; i++)
      R(
        g,
        fabric('#ffffff'),
        (i - (n - 1) / 2) * (w / n),
        top - 0.02,
        -d / 2 + 0.27,
        Math.min(0.75, w / n - 0.08),
        0.12,
        0.4,
        0.055,
      );
  },
  side_table(g, w, d, h, c) {
    const top = C(g, wood(c), 0, h - 0.022, 0, 0.5, 0.022, 0.5, 48);
    top.scale.set(w, 1, d);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.5;
      C(g, metal(), Math.cos(a) * w * 0.32, 0, Math.sin(a) * d * 0.32, 0.01, h - 0.022);
    }
  },
  floor_lamp(g, w, d, h, c) {
    const r = Math.min(w, d) / 2;
    C(g, metal(), 0, 0, 0, r * 0.75, 0.02);
    C(g, metal(), 0, 0.02, 0, 0.01, h - 0.2);
    C(g, shine(c), 0, h - 0.27, 0, r, 0.27, r * 0.78, 40).castShadow = false;
    bulb(g, 0, h - 0.14, 0, 2.2);
  },
  succulent_plant(g, w, d, h, c) {
    buildPlant(g, 'succulent', w, d, h, c);
  },
  pothos_plant(g, w, d, h, c) {
    buildPlant(g, 'pothos', w, d, h, c);
  },
  hanging_plant(g, w, d, h, c) {
    buildPlant(g, 'trail', w, d, h, c);
  },
  fern_plant(g, w, d, h, c) {
    buildPlant(g, 'fern', w, d, h, c);
  },
  ...buildClassics,
  cube_cabinet,
  book_row,
  ceiling_lamp,
  globe_lamp,
  paper_lamp,
  led_strip,
  tripod_lamp,
  plant_spot,
  ...buildFixtures,
  snake_plant(g, w, d, h, c) {
    buildPlant(g, 'snake', w, d, h, c);
  },
  monstera(g, w, d, h, c) {
    buildPlant(g, 'monstera', w, d, h, c);
  },
  fiddle_leaf_fig(g, w, d, h, c) {
    buildPlant(g, 'fig', w, d, h, c);
  },
  rug(g, w, d, h, c) {
    const m = B(g, fabric(c), 0, 0, 0, w, Math.max(h, 0.006), d);
    m.castShadow = false;
    B(
      g,
      fabric(new THREE.Color(c).multiplyScalar(0.8)),
      0,
      0,
      0,
      w - 0.1,
      Math.max(h, 0.006) + 0.001,
      d - 0.1,
    ).castShadow = false;
    B(g, fabric(c), 0, 0, 0, w - 0.14, Math.max(h, 0.006) + 0.002, d - 0.14).castShadow = false;
  },
  box(g, w, d, h, c) {
    R(g, mat(c), 0, 0, 0, w, h, d, 0.008);
  },
};

// Custom models made of basic solids (field "parts"), sizes in cm: at = center of the underside from the center of the furniture [right, up, front]. Described in AGENTS.md
const FABRIC = {
  wood: wood,
  metal: metal,
  fabric: fabric,
  matte: (c) => mat(c),
  glass: (c) => mat(c, { transparent: true, opacity: 0.35, roughness: 0.05 }),
};
const okColor = (c, f = '#cccccc') => (/^#[0-9a-f]{6}$/i.test(c) ? c : f);
function buildParts(g, it) {
  const [bw, bd, bh] = it.parts_size || [it.w, it.d, it.h],
    inner = new THREE.Group();
  for (const p of it.parts) {
    const [x, y, z] = p.at.map((v) => v / 100),
      [w, d, h] = p.size.map((v) => Math.max(0.001, v / 100)),
      m = (FABRIC[p.material] || FABRIC.matte)(okColor(p.color, it.c));
    const mesh =
      p.shape === 'cylinder'
        ? C(inner, m, x, y, z, w / 2, h, (p.top ?? w * 100) / 200)
        : p.shape === 'soft_box'
          ? R(inner, m, x, y, z, w, h, d, Math.min(p.rounding ?? 5, w * 49, d * 49, h * 49) / 100)
          : B(inner, m, x, y, z, w, h, d);
    if (p.rotation) mesh.rotation.set(...p.rotation.map((a) => (a * Math.PI) / 180));
  }
  inner.scale.set(it.w / bw, it.h / bh, it.d / bd);
  g.add(inner);
}

export function buildItem(it) {
  const g = new THREE.Group(),
    w = it.w / 100,
    d = it.d / 100,
    h = it.h / 100;
  try {
    if (Array.isArray(it.parts) && it.parts.length) buildParts(g, it);
    else build[CATALOG[it.type] ? it.type : 'box'](g, w, d, h, okColor(it.c), it);
  } catch (e) {
    console.warn(`${it.id} (${it.type}) is shown as a box:`, e.message);
    g.clear();
    build.box(g, w, d, h, okColor(it.c));
  }
  if (it.type !== 'rug' && (it.y || 0) < 5) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.6, d * 1.6),
      new THREE.MeshBasicMaterial({ map: shadowBlob(), transparent: true, opacity: 0.4, depthWrite: false }),
    );
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.004;
    s.raycast = () => {};
    g.add(s);
  }
  g.userData.id = it.id;
  return g;
}

export function disposeItem(g) {
  g.traverse((o) => {
    o.geometry?.dispose();
    (o.userData.real?.[0] || o.material)?.dispose?.();
    if (o.isLight || o.isInstancedMesh) o.dispose();
  });
  g.removeFromParent();
}
