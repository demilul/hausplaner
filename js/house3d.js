// The whole house as a model: walls, slabs and roof are made from the rooms. Coordinates in meters as in plan.js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  LEVELS,
  NEIGHBORS,
  ROOMS,
  STOREY,
  STAIRS,
  roofUnderside,
  geo,
  footprint,
  house,
  inPoly,
  slopeAt,
  stairwell,
  wallRects,
} from './plan.js';
import { flooring, box, buildOpening, tiles, shear, wallMats, drawPipes } from './room.js';
import { railing, wellRailing, stair } from './fixtures.js';
import { buildItem } from './furniture.js';
import { freePosition } from './middle.js';

const CUT_HEIGHT = 1.3; // Cut height above the floor when a level is shown open
const roofMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });

function level(s, open, pivots) {
  const g = new THREE.Group(),
    m = wallMats(open ? '#f4f3ee' : house.facade),
    da = ROOMS.filter((r) => r.f === s.id),
    roof = slopeAt(s.id),
    fill = roof ? 40 : s.h,
    H = open ? Math.min(CUT_HEIGHT, s.h) : fill;
  g.position.y = s.y;
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), s.y + H);
  if (open)
    for (const k of ['white', 'front', 'pane', 'stone', 'metal', 'glass', 'dark']) {
      m[k].clippingPlanes = [plane];
      m[k].side = THREE.DoubleSide;
    }
  const top = (x, z) => Math.max(0.02, Math.min(H, roofUnderside(x, z) + 0.02));
  for (const w of wallRects(s.id, H)) {
    const parts =
      w.k === 'w'
        ? [[0, H]]
        : [
            [0, w.k.y0],
            [w.k.y1, H],
          ];
    for (const [a, b] of parts) {
      if (b - a < 0.002) continue;
      const q = box(w.x0, a, w.z0, w.x1, b, w.z1, open ? [m.wall, m.wall, m.cap, m.wall, m.wall, m.wall] : m.wall);
      if (roof && b === H) shear(q, (x, z) => Math.max(a + 0.001, top(x, z)), b);
      g.add(q);
    }
  }
  for (const r of da) {
    const G = geo(r.id),
      inside = new THREE.Group();
    inside.position.set(G.ox, 0, G.oz);
    g.add(inside);
    const b = flooring(G, r.flooring);
    b.position.y = 0.004;
    b.userData.room = r.id;
    inside.add(b);
    for (const e of G.edges) {
      if (e.open) continue;
      const k = new THREE.Group();
      k.position.set(e.a[0], 0, e.a[1]);
      k.rotation.y = e.rot;
      inside.add(k);
      if (e.railing) {
        const q = railing(e.len);
        q.position.set(e.len / 2, 0, 0.03);
        k.add(q);
      }
      for (const h of e.cutouts)
        if (h.primary) {
          const u = buildOpening(h, m);
          k.add(u.g);
          pivots.push(...u.pivots);
        }
      if (open && e.tiles.length) tiles(k, e, m, CUT_HEIGHT - 0.004);
    }
    if (open)
      for (const t of G.stairsDown) {
        const l = wellRailing(t, (x, z) => inPoly(r.poly, x, z));
        l.userData.fixtures = true;
        g.add(l);
      }
  }
  return g;
}

function roof() {
  const g = new THREE.Group(),
    D = house.roof,
    s = LEVELS.at(-1);
  if (!D) return g;
  g.position.y = s.y;
  if (D.type === 'flat') {
    const m = roofMat(D.color);
    for (const [x0, z0, x1, z1] of footprint([s.id], { extra: D.above })) g.add(box(x0, s.h, z0, x1, s.h + 0.3, z1, m));
    return g;
  }
  const [x0, z0, x1, z1] = s.outside,
    A = D.axis,
    q = A ? [x0, x1] : [z0, z1],
    v = A ? [z0, z1] : [x0, x1],
    u = D.above,
    m = roofMat(D.color),
    plaster = new THREE.MeshStandardMaterial({ color: house.facade, roughness: 0.96 });
  const parts =
    D.type === 'gable'
      ? [
          [v[0] - u, D.middle],
          [D.middle, v[1] + u],
        ]
      : [[v[0] - u, v[1] + u]];
  const B = (a, b, c, d, y0, y1, mat) => (A ? box(c, y0, a, d, y1, b, mat) : box(a, y0, c, b, y1, d, mat));
  for (const [a, b] of parts) {
    const p = B(a, b, q[0] - u, q[1] + u, 0, 0.1, m);
    shear(p, (x, z) => roofUnderside(x, z) + D.thick, 0.1, D.thick);
    g.add(p);
  }
  // Attic above a flat ceiling: close the gable and the knee wall
  if (!D.habitable)
    for (const [a, b] of D.type === 'gable'
      ? [
          [v[0], D.middle],
          [D.middle, v[1]],
        ]
      : [v]) {
      const p = B(a, b, q[0], q[1], s.h, s.h + s.slab + 0.1, plaster);
      shear(p, (x, z) => Math.max(s.h + 0.01, roofUnderside(x, z) + 0.01), s.h + s.slab + 0.1);
      g.add(p);
    }
  // Roof tiles: each row rests with its lower end on the one below
  const w = Math.atan(D.k),
    long = 0.34,
    wide = 0.3,
    geoZ = new THREE.BoxGeometry(wide - 0.007, 0.022, long + 0.05),
    mz = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
    o = new THREE.Object3D(),
    c = new THREE.Color();
  for (const [i, [a, b]] of parts.entries()) {
    const rises = D.type === 'gable' ? i === 0 : !D.flip,
      ln = (b - a) / Math.cos(w),
      nz = Math.max(1, Math.round(ln / long)),
      nx = Math.max(1, Math.round((q[1] - q[0] + 2 * u) / wide)),
      t = new THREE.InstancedMesh(geoZ, mz, nx * nz),
      bx = (q[1] - q[0] + 2 * u) / nx;
    t.receiveShadow = true;
    for (let j = 0; j < nz; j++)
      for (let n = 0; n < nx; n++) {
        const vv = a + ((j + 0.5) / nz) * (b - a),
          qq = q[0] - u + (n + 0.5) * bx,
          k = j * nx + n;
        o.position.set(A ? qq : vv, roofUnderside(A ? 0 : vv, A ? vv : 0) + D.thick / 1 + 0.018, A ? vv : qq);
        // The tile image runs lengthwise along the slope
        o.rotation.set(0, 0, 0);
        o.rotation.order = 'YXZ';
        o.rotation.y = A ? (rises ? 0 : Math.PI) : rises ? Math.PI / 2 : -Math.PI / 2;
        o.rotation.x = 0.055 - w;
        o.scale.set(bx / wide, 1, (ln / nz + 0.05) / (long + 0.05));
        o.updateMatrix();
        t.setMatrixAt(k, o.matrix);
        t.setColorAt(k, c.set(D.color).multiplyScalar(0.9 + 0.2 * (((k * 7919) % 101) / 100)));
      }
    g.add(t);
  }
  return g;
}

// shown = 'all' (from outside) or the id of a level; furniture = { roomId: [furniture] }
export function buildHouse(shown, furnitureByRoom = {}) {
  const root = new THREE.Group(),
    furniture = new THREE.Group(),
    pivots = [],
    open = shown !== 'all',
    upto = open ? STOREY[shown].i : LEVELS.length - 1,
    rooms = [],
    click = [];
  const concrete = new THREE.MeshStandardMaterial({ color: '#e4e4df', roughness: 0.95 }),
    bright = new THREE.MeshStandardMaterial({ color: '#7389dc', roughness: 1 });
  const all = footprint(
      LEVELS.map((s) => s.id),
      { outdoor: true },
    ),
    isEmpty = !all.length,
    X0 = isEmpty ? 0 : Math.min(...all.map((q) => q[0])),
    Z0 = isEmpty ? 0 : Math.min(...all.map((q) => q[1])),
    X1 = isEmpty ? 6 : Math.max(...all.map((q) => q[2])),
    Z1 = isEmpty ? 6 : Math.max(...all.map((q) => q[3]));
  root.add(box(X0 - 2.7, -0.5, Z0 - 2.5, X1 + 2.7, -0.2, Z1 + 2.5, bright));
  for (let i = 0; i <= upto; i++) {
    const s = LEVELS[i],
      below = LEVELS[i - 1],
      cutouts = STAIRS.filter((t) => t.to === s.id).map(stairwell),
      thick = below ? below.slab : 0.2;
    root.add(level(s, open && i === upto, pivots));
    // Slab below this level: across the whole level below, plus balconies and overhangs
    for (const [x0, z0, x1, z1] of footprint(below ? [below.id, s.id] : [s.id], { cutouts }))
      root.add(box(x0, s.y - thick, z0, x1, s.y, z1, concrete));
    for (const r of ROOMS)
      if (r.f === s.id && r.outdoor) {
        const G = geo(r.id);
        if (
          !i ||
          !footprint([below.id]).some(
            (q) => q[0] <= G.ox + 0.01 && q[1] <= G.oz + 0.01 && q[2] >= G.ox + G.W - 0.01 && q[3] >= G.oz + G.L - 0.01,
          )
        ) {
          const b = flooring(G, null);
          b.geometry.dispose();
          for (const e of [
            box(G.ox, s.y - Math.min(thick, 0.2) + 0.001, G.oz, G.ox + G.W, s.y - 0.001, G.oz + G.L, concrete),
          ])
            root.add(e);
        }
      }
    for (const t of STAIRS)
      if (t.f === s.id && (!open || i <= upto)) {
        const k = stair(t);
        k.position.y = s.y;
        root.add(k);
      }
  }
  if (!open) {
    root.add(roof());
  }
  const s = open ? STOREY[shown] : null;
  if (open)
    for (const r of ROOMS) {
      if (r.f !== shown) continue;
      const G = geo(r.id);
      for (const it of (furnitureByRoom[r.id] || []).filter((i) => !i.out)) {
        const q = buildItem(it);
        q.userData = { room: r.id };
        q.position.set(G.ox + it.x / 100, s.y + 0.004 + (it.y || 0) / 100, G.oz + it.z / 100);
        q.rotation.y = (-it.r * Math.PI) / 180;
        furniture.add(q);
      }
      const l = freePosition(G);
      rooms.push({
        id: r.id,
        name: r.name,
        text: `${r.qm.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`,
        pos: [G.ox + l[0], s.y + 0.05, G.oz + l[1]],
      });
    }
  const pipes = new THREE.Group(),
    builtIns = [];
  pipes.visible = false;
  root.add(pipes);
  if (open)
    for (const r of ROOMS)
      if (r.f === shown) {
        const G = geo(r.id),
          g = drawPipes(G);
        g.position.set(G.ox, s.y, G.oz);
        pipes.add(g);
      }
  root.add(furniture);
  root.traverse((o) => {
    if (o.userData.fixtures) builtIns.push(o);
  });
  root.traverse((o) => {
    if (o.userData.room && o.isMesh) click.push(o);
  });
  if (open) click.push(furniture);
  const wide = X1 - X0,
    long = Z1 - Z0,
    D = house.roof,
    up = open
      ? s.y + CUT_HEIGHT
      : LEVELS.at(-1).y +
        (D && D.k ? D.base + D.k * (D.type === 'gable' ? (D.hi - D.lo) / 2 : D.hi - D.lo) : LEVELS.at(-1).h) +
        0.3;
  return {
    root,
    furniture,
    pipes,
    builtIns,
    rooms,
    click,
    wide,
    long,
    cx: (X0 + X1) / 2,
    cz: (Z0 + Z1) / 2,
    X0,
    X1,
    Z0,
    Z1,
    rise: up,
    flooring: open ? s.y + 0.02 : -0.18,
    middle: open ? s.y + 0.3 : up * 0.42,
    y: up + 0.02,
    spanWidth: ((open ? 0.98 : 1.08) * Math.hypot(wide, long, open ? 0 : up)) / 6.08,
    gaze: open ? [-0.42, 1.25, 0.72] : [0.75, 0.55, 0.95],
    setOpen(on) {
      for (const p of pivots) p.userData.set(on);
    },
    dispose() {
      root.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          if (m?.map && !m.map.userData.shared) m.map.dispose();
          m?.dispose();
        }
        if (o.isInstancedMesh || o.isLight) o.dispose();
      });
      root.removeFromParent();
    },
  };
}
function gableHouse({ x0, x1, z0, z1, eaves, ridgeY: up, ridge }, mat) {
  // Cross-section in x/y, extruded toward +z. If the ridge runs along x, the solid is rotated by 90°: x stays lengthwise, z = -cross-section
  const lengthwise = ridge === 'x',
    [u0, u1] = lengthwise ? [-z1, -z0] : [x0, x1],
    [c0, c1] = lengthwise ? [x0, x1] : [z0, z1];
  const s = new THREE.Shape(
    [
      [u0, -1],
      [u1, -1],
      [u1, eaves],
      [(u0 + u1) / 2, up],
      [u0, eaves],
    ].map(([u, v]) => new THREE.Vector2(u, v)),
  );
  const g = new THREE.ExtrudeGeometry(s, { depth: c1 - c0, bevelEnabled: false });
  g.translate(0, 0, c0);
  if (lengthwise) g.rotateY(Math.PI / 2);
  return new THREE.Mesh(g, mat);
}
// What blocks the sun: the house and the neighboring houses as a single mesh that only casts shadows
export function buildBackdrop(open) {
  const h = buildHouse('all'),
    parts = [];
  h.setOpen(open);
  h.root.updateMatrixWorld(true);
  const take = (o) => {
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    parts.push(g);
  };
  h.root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.castShadow && o.visible) take(o);
  });
  for (const n of NEIGHBORS) {
    const m = gableHouse(n);
    m.updateMatrixWorld();
    take(m);
    m.geometry.dispose();
  }
  h.dispose();
  const net = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  for (const g of parts) g.dispose();
  net.castShadow = true;
  net.frustumCulled = false;
  return net;
}
// Neighboring houses to look at, see-through
export function showNeighbors() {
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({
      color: '#dfe6ff',
      roughness: 1,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
    l = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 });
  for (const n of NEIGHBORS) {
    const q = gableHouse(n, m);
    g.add(q, new THREE.LineSegments(new THREE.EdgesGeometry(q.geometry), l));
  }
  return g;
}
