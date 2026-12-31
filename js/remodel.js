// Changes to the floor plan: rooms, walls, levels, stairs. Pure functions on the plan from format.js (cm), they change it directly.
// Doors, windows and furniture stay where they are in the house when a wall is moved.
import { orderCorners } from './format.js';
import { WALL_ITEMS } from './catalog.js';

const r1 = (n) => Math.round(n * 10) / 10;
export const edgesOf = (corners) =>
  corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length],
      d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
    return { i, a, b, d, n: [-d[1] || 0, d[0]], len: r1(Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) };
  });
export const bounds = (corners) => {
  const x = corners.map((e) => e[0]),
    z = corners.map((e) => e[1]);
  return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)];
};
export const roomOf = (p, id) => p.rooms.find((r) => r.id === id);

// Free id from a name: "Bath upstairs" becomes bath-upstairs, bath-upstairs-2 …
export function newId(list, name) {
  const k =
    name
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'new';
  let id = k,
    n = 2;
  while (list.some((e) => e.id === id)) id = `${k}-${n++}`;
  return id;
}

// Does the polygon cross itself or have walls that are too short?
function isValid(corners) {
  if (corners.length < 4) return false;
  const K = edgesOf(corners);
  if (K.some((k) => k.len < 10)) return false;
  const boxOf = (k) => [
    Math.min(k.a[0], k.b[0]),
    Math.min(k.a[1], k.b[1]),
    Math.max(k.a[0], k.b[0]),
    Math.max(k.a[1], k.b[1]),
  ];
  for (let i = 0; i < K.length; i++)
    for (let j = i + 2; j < K.length; j++) {
      if (i === 0 && j === K.length - 1) continue;
      const a = boxOf(K[i]),
        b = boxOf(K[j]);
      if (a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]) return false;
    }
  return true;
}

// Gives a room new corners. edge and offset: this wall was moved as a whole, whatever sits on it moves along. false = not possible
export function setCorners(p, id, corners, { edge = -1, offset = [0, 0] } = {}) {
  const r = roomOf(p, id),
    next = orderCorners(corners);
  if (!isValid(next)) return false;
  const older = edgesOf(r.corners),
    K = edgesOf(next),
    [ox, oz] = bounds(r.corners),
    [nx, nz] = bounds(next);
  const findItem = (i, u) => {
    const e = older[i],
      v = i === edge ? offset : [0, 0],
      x = e.a[0] + e.d[0] * u + v[0],
      z = e.a[1] + e.d[1] * u + v[1];
    let best = null;
    for (const k of K) {
      if (k.n[0] !== e.n[0] || k.n[1] !== e.n[1]) continue;
      const s = (x - k.a[0]) * k.d[0] + (z - k.a[1]) * k.d[1],
        t = Math.abs((x - k.a[0]) * k.n[0] + (z - k.a[1]) * k.n[1]),
        away = Math.max(0, -s, s - k.len) * 20 + t;
      if (!best || away < best.away) best = { k, s, away };
    }
    return best;
  };
  for (const w of p.wall_items)
    if (w.room === id) {
      const halfWall = (w.width || 0) / 2,
        f = findItem(w.wall, w.pos + halfWall);
      if (!f) continue;
      w.wall = f.k.i;
      if (w.width > f.k.len) w.width = r1(f.k.len);
      const h = (w.width || 0) / 2;
      w.pos = r1(Math.max(0, Math.min(f.k.len - 2 * h, f.s - h)));
    }
  if (r.walls) {
    const w = {};
    for (const [i, c] of Object.entries(r.walls)) {
      const f = findItem(+i, older[+i].len / 2);
      if (f) w[f.k.i] = c;
    }
    r.walls = w;
  }
  for (const m of p.furniture)
    if (m.room === id) {
      m.x = r1(m.x + ox - nx);
      m.z = r1(m.z + oz - nz);
    }
  r.corners = next;
  return true;
}
// Moves a wall by extra cm inward (+) or outward (-)
export function moveWall(p, id, i, extra) {
  const r = roomOf(p, id),
    K = edgesOf(r.corners),
    e = K[i],
    v = [e.n[0] * extra, e.n[1] * extra],
    before = K[(i + K.length - 1) % K.length],
    to = K[(i + 1) % K.length];
  // The neighboring walls may get shorter but must not flip over
  for (const [k, s] of [
    [before, 1],
    [to, -1],
  ])
    if (k.len + s * (k.d[0] * v[0] + k.d[1] * v[1]) < 0) return false;
  const j = (i + 1) % K.length;
  return setCorners(
    p,
    id,
    r.corners.map((q, n) => (n === i || n === j ? [q[0] + v[0], q[1] + v[1]] : q)),
    { edge: i, offset: v },
  );
}
export function moveRoom(p, id, dx, dz) {
  const r = roomOf(p, id);
  r.corners = r.corners.map(([x, z]) => [r1(x + dx), r1(z + dz)]);
}
// Offsets the second half of a wall, which makes L-shapes and niches
export function jogWall(p, id, i, extra = 60) {
  const r = roomOf(p, id),
    K = edgesOf(r.corners),
    e = K[i],
    q = K[(i + 1) % K.length].d,
    m = [r1(e.a[0] + (e.d[0] * e.len) / 2), r1(e.a[1] + (e.d[1] * e.len) / 2)],
    s = Math.min(extra, K[(i + 1) % K.length].len - 20);
  if (s < 10 || e.len < 60) return false;
  const j = (i + 1) % K.length,
    corners = r.corners.map((x) => [...x]);
  corners[j] = [e.b[0] + q[0] * s, e.b[1] + q[1] * s];
  corners.splice(i + 1, 0, m, [m[0] + q[0] * s, m[1] + q[1] * s]);
  return setCorners(p, id, corners);
}
// Width and length of a rectangular room; the top left corner stays in place
export function setRoomSize(p, id, width, length) {
  const [x, z] = roomOf(p, id).corners[0];
  return setCorners(p, id, [
    [x, z],
    [x + width, z],
    [x + width, z + length],
    [x, z + length],
  ]);
}

export function newRoom(p, level, { name, x, z, width = 400, length = 350, flooring = 'open' } = {}) {
  const da = p.rooms.filter((r) => r.level === level),
    n = da.length + 1;
  name ||= `Room ${n}`;
  if (x == null) {
    const b = da.map((r) => bounds(r.corners));
    x = b.length ? Math.max(...b.map((q) => q[2])) + p.inner_wall : p.outer_wall;
    z = b.length ? Math.min(...b.map((q) => q[1])) : p.outer_wall;
  }
  const r = {
    id: newId(p.rooms, name),
    level,
    name,
    corners: [
      [x, z],
      [x + width, z],
      [x + width, z + length],
      [x, z + length],
    ].map((q) => q.map(r1)),
    flooring,
    wall_color: '#f4f3ef',
  };
  p.rooms.push(r);
  return r;
}
export function removeRoom(p, id) {
  for (const k of ['wall_items', 'furniture']) p[k] = p[k].filter((e) => e.room !== id);
  p.rooms = p.rooms.filter((r) => r.id !== id);
}
export function newItem(p, room, wall, type) {
  const B = WALL_ITEMS[type],
    len = edgesOf(roomOf(p, room).corners)[wall].len,
    w = { id: newId(p.wall_items, `${room}-${type}`), room, wall, type, pos: 0, bottom: B.bottom };
  if (B.opening) {
    w.width = Math.min(B.width, len);
    w.height = B.height;
  }
  for (const k of ['panes', 'hinge', 'opens', 'count', 'medium', 'top']) if (B[k] != null) w[k] = B[k];
  w.pos = r1(len / 2 - (w.width || 0) / 2);
  p.wall_items.push(w);
  return w;
}
export function newStairs(p, level) {
  const r = p.rooms.find((q) => q.level === level && !q.outdoor),
    [x, z] = r ? bounds(r.corners) : [0, 0],
    t = {
      id: newId(p.stairs, `stairs-${level}`),
      level,
      type: 'straight',
      x,
      z,
      width: 100,
      length: 380,
      direction: 'top',
    };
  p.stairs.push(t);
  return t;
}
// New level on top with the same rooms, so that the outer walls line up. Furniture, doors and windows are not copied
export function addLevel(p) {
  const u = p.levels.at(-1),
    n = p.levels.length,
    outdoor = [
      ['Upper floor', 'UF'],
      ['Attic', 'AT'],
      ['Upper floor 2', 'UF.2'],
      ['Upper floor 3', 'UF.3'],
    ].find(([a, k]) => !p.levels.some((g) => g.name === a || g.short === k)) || [`Level ${n + 1}`, `${n}.`],
    name = outdoor[0],
    id = newId(p.levels, outdoor[1].replace('.', '').toLowerCase());
  p.levels.push({ id, name, short: outdoor[1], height: u.height, slab: u.slab });
  p.rooms
    .filter((r) => r.level === u.id && !r.outdoor)
    .forEach((r, i) =>
      p.rooms.push({
        id: newId(p.rooms, `${id}-room-${i + 1}`),
        level: id,
        name: `Room ${i + 1}`,
        corners: r.corners.map((q) => [...q]),
        flooring: 'open',
        wall_color: '#f4f3ef',
      }),
    );
  return id;
}
export function removeLevel(p, id) {
  if (p.levels.length < 2) return false;
  const i = p.levels.findIndex((g) => g.id === id);
  for (const r of p.rooms.filter((q) => q.level === id)) removeRoom(p, r.id);
  p.stairs = p.stairs.filter((t) => t.level !== id && t.level !== p.levels[i - 1]?.id);
  p.levels.splice(i, 1);
  return true;
}
// Snapping: aligns a line (wall at v, axis 0 = x, 1 = z) with other rooms or puts it one wall thickness away
export function snapLines(p, id, axis) {
  const r = roomOf(p, id),
    i = p.levels.findIndex((g) => g.id === r.level),
    nearTo = [r.level, p.levels[i - 1]?.id, p.levels[i + 1]?.id],
    out = new Set();
  for (const q of p.rooms)
    if (q.id !== id && nearTo.includes(q.level))
      for (const e of q.corners) {
        out.add(e[axis]);
        if (q.level === r.level) {
          out.add(r1(e[axis] + p.inner_wall));
          out.add(r1(e[axis] - p.inner_wall));
        }
      }
  return [...out];
}

const template = (name) => ({
  format: 'hausplaner/1',
  name,
  outer_wall: 36,
  inner_wall: 12,
  north: 0,
  facade: '#f4f3ee',
  location: { lat: 51, lon: 10 },
  roof: { type: 'flat', ridge: 'x', pitch: 35, overhang: 30, habitable: false, knee_wall: 100, color: '#4b4a4c' },
  levels: [{ id: 'ground', name: 'Ground floor', short: 'GF', height: 250, slab: 30 }],
  rooms: [],
  wall_items: [],
  stairs: [],
  neighbors: [],
  furniture: [],
});
export function emptyRoom(name = 'My room', width = 400, length = 450, height = 250) {
  const p = template(name);
  p.roof.type = 'none';
  p.levels[0].height = height;
  p.levels[0].name = 'Room';
  const r = newRoom(p, 'ground', { name, x: 0, z: 0, width, length, flooring: 'oak' });
  newItem(p, r.id, 0, 'window');
  newItem(p, r.id, 2, 'door');
  return p;
}
export function emptyHouse(name = 'My house') {
  const p = template(name);
  newRoom(p, 'ground', { name: 'Living', x: 36, z: 36, width: 480, length: 420, flooring: 'oak' });
  newRoom(p, 'ground', { name: 'Hall', x: 528, z: 36, width: 300, length: 420, flooring: 'tile' });
  newItem(p, 'living', 0, 'window');
  newItem(p, 'living', 1, 'door');
  newItem(p, 'hall', 2, 'front_door');
  return p;
}
