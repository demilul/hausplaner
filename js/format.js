// The file format "hausplaner/1": reads a project file, fills in defaults, limits foreign values and reports errors in words.
// Described in AGENTS.md and schema/project.schema.json. The file uses width, depth, height, bottom, rotation, color; the program uses the short names w, d, h, y, r, c.
import { WALL_ITEMS, FLOORINGS, EXTRAS, TILES, CATALOG, MEDIA } from './catalog.js';

export const FORMAT = 'hausplaner/1';
const HEX = /^#[0-9a-f]{6}$/i,
  ID = /^[a-z0-9][a-z0-9_-]{0,39}$/i,
  SIDE_NAMES = { top: [0, 1], right: [-1, 0], bottom: [0, -1], left: [1, 0] };
const r1 = (n) => Math.round(n * 10) / 10,
  isNumber = (v) => typeof v === 'number' && Number.isFinite(v),
  clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const SHORT = { width: 'w', depth: 'd', height: 'h', bottom: 'y', rotation: 'r', color: 'c' },
  LONG_NAMES = Object.fromEntries(Object.entries(SHORT).map(([a, b]) => [b, a]));
const BLOCK = new Set(['__proto__', 'constructor', 'prototype']);

// Plain copy of foreign extra fields: only numbers, text, booleans and lists or objects of them, limited in depth and length
function plain(v, deep = 0) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? clampTo(v, -1e5, 1e5) : undefined;
  if (typeof v === 'string') return v.slice(0, 400);
  if (deep > 3) return undefined;
  if (Array.isArray(v))
    return v
      .slice(0, 400)
      .map((x) => plain(x, deep + 1))
      .filter((x) => x !== undefined);
  if (typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !BLOCK.has(k))
        .slice(0, 80)
        .map(([k, x]) => [k, plain(x, deep + 1)])
        .filter(([, x]) => x !== undefined),
    );
}

const VALUE_TYPES = {
  number: isNumber,
  text: (v) => typeof v === 'string',
  boolean: (v) => typeof v === 'boolean',
  list: Array.isArray,
  object: (v) => !!v && typeof v === 'object' && !Array.isArray(v),
};
// Which fields each entry has. Typos such as "heigth" show up this way instead of vanishing silently
const KNOWN = {
  Project: [
    '$schema',
    'format',
    'name',
    'note',
    'outer_wall',
    'inner_wall',
    'north',
    'facade',
    'location',
    'roof',
    'levels',
    'rooms',
    'wall_items',
    'stairs',
    'neighbors',
    'furniture',
  ],
  location: ['lat', 'lon'],
  roof: ['type', 'ridge', 'pitch', 'overhang', 'habitable', 'knee_wall', 'color', 'flip'],
  levels: ['id', 'name', 'short', 'height', 'slab'],
  rooms: [
    'id',
    'level',
    'name',
    'corners',
    'x',
    'z',
    'width',
    'length',
    'flooring',
    'wall_color',
    'walls',
    'tiles',
    'outdoor',
  ],
  wall_items: [
    'id',
    'room',
    'wall',
    'type',
    'pos',
    'bottom',
    'width',
    'height',
    'panes',
    'hinge',
    'opens',
    'count',
    'medium',
    'top',
    'name',
  ],
  stairs: ['id', 'level', 'type', 'x', 'z', 'width', 'length', 'direction', 'turn', 'steps'],
  neighbors: ['x', 'z', 'width', 'length', 'eaves', 'ridge_height', 'ridge'],
  furniture: ['id', 'room', 'type', 'name', 'x', 'z', 'parked'],
};
export const SHAPES = ['box', 'cylinder', 'soft_box'],
  MATERIALS = ['matte', 'wood', 'metal', 'fabric', 'glass'];
function parts(l, where, say) {
  const three = (v, lo) =>
    Array.isArray(v) && v.length === 3 && v.every((n) => isNumber(n) && n >= lo && Math.abs(n) <= 2000);
  if (l.length > 400) say(where, 'has more than 400 parts, the rest is dropped');
  return l
    .slice(0, 400)
    .map((t, i) => {
      if (!VALUE_TYPES.object(t) || !three(t.at, -2000) || !three(t.size, 0)) {
        say(`${where}[${i}]`, 'needs at [right, up, front] and size [width, depth, height] in cm');
        return null;
      }
      if (t.shape != null && !SHAPES.includes(t.shape)) say(`${where}[${i}].shape`, `Allowed: ${SHAPES.join(', ')}`);
      if (t.material != null && !MATERIALS.includes(t.material))
        say(`${where}[${i}].material`, `Allowed: ${MATERIALS.join(', ')}`);
      const q = { shape: SHAPES.includes(t.shape) ? t.shape : 'box', at: t.at.map(r1), size: t.size.map(r1) };
      if (HEX.test(t.color)) q.color = t.color;
      if (MATERIALS.includes(t.material)) q.material = t.material;
      if (three(t.rotation, -2000)) q.rotation = t.rotation;
      for (const k of ['top', 'rounding']) if (isNumber(t[k])) q[k] = clampTo(t[k], 0, 2000);
      return q;
    })
    .filter(Boolean);
}

// Turns a polygon into one that runs clockwise from the top left corner, without duplicate or unnecessary points
export function orderCorners(l) {
  let p = l.map(([x, z]) => [r1(x), r1(z)]);
  for (let n = -1; n !== p.length;) {
    n = p.length;
    p = p.filter((q, i) => {
      const a = p[(i + p.length - 1) % p.length],
        b = p[(i + 1) % p.length];
      return (
        !(q[0] === b[0] && q[1] === b[1]) && !(a[0] === q[0] && q[0] === b[0]) && !(a[1] === q[1] && q[1] === b[1])
      );
    });
  }
  if (
    p.reduce((a, [x, z], i) => {
      const [u, w] = p[(i + 1) % p.length];
      return a + x * w - u * z;
    }, 0) < 0
  )
    p.reverse();
  let s = 0;
  p.forEach((q, i) => {
    if (q[1] < p[s][1] || (q[1] === p[s][1] && q[0] < p[s][0])) s = i;
  });
  return [...p.slice(s), ...p.slice(0, s)];
}
const edge = (corners, i) => {
  const a = corners[i],
    b = corners[(i + 1) % corners.length],
    d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  return { len: Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), n: [-d[1] || 0, d[0]] };
};

// Result: { plan, errors }. errors = [{ where, text }]; unusable parts are missing from the plan, the rest stays usable
export function readProject(j) {
  const errors = [],
    say = (where, text) => {
      if (errors.length < 200) errors.push({ where, text });
    };
  const o = j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  if (o !== j) say('File', 'is not a JSON object');
  if (o.format !== FORMAT) say('format', `must be "${FORMAT}"`);
  const foreign = (e, k, where) => {
    for (const f of Object.keys(e))
      if (!KNOWN[k].includes(f))
        say(`${where}.${f}`, `there is no such field, it is dropped. Possible: ${KNOWN[k].join(', ')}`);
  };
  const list = (k, max) => {
    if (o[k] == null) return [];
    if (!Array.isArray(o[k])) {
      say(k, 'must be a list');
      return [];
    }
    if (o[k].length > max) say(k, `has more than ${max} entries, the rest is dropped`);
    return o[k].slice(0, max).filter((e, i) => {
      const ok = e && typeof e === 'object' && !Array.isArray(e);
      if (!ok) say(`${k}[${i}]`, 'must be an object');
      else if (k !== 'furniture') foreign(e, k, `${k}[${i}]`);
      return ok;
    });
  };
  const number = (e, where, k, preset, lo, hi) => {
    const v = e[k];
    if (v == null) return preset;
    if (!isNumber(v)) {
      say(`${where}.${k}`, `must be a number, not ${JSON.stringify(v)?.slice(0, 40)}`);
      return preset;
    }
    if (v < lo || v > hi) say(`${where}.${k}`, `${v} is outside of ${lo} to ${hi}`);
    return clampTo(v, lo, hi);
  };
  const choice = (e, where, k, preset, allowed) => {
    const v = e[k];
    if (v == null) return preset;
    if (allowed.includes(v)) return v;
    say(`${where}.${k}`, `“${String(v).slice(0, 40)}” does not exist. Allowed: ${allowed.join(', ')}`);
    return preset;
  };
  const color = (e, where, k, preset) => {
    const v = e[k];
    if (v == null) return preset;
    if (HEX.test(v)) return v;
    say(`${where}.${k}`, 'must be a color like "#c9a176"');
    return preset;
  };
  const text = (v, preset, n = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : preset);
  const names = new Set(),
    identifier = (e, where, preset) => {
      let id = e.id;
      if (id == null) id = preset;
      else if (typeof id !== 'string' || !ID.test(id)) {
        say(`${where}.id`, 'may only contain letters a-z, digits, - and _ (40 characters at most)');
        id = preset;
      }
      const type = where.split('[')[0];
      let k = id,
        n = 2;
      if (names.has(`${type}/${k}`)) {
        if (e.id != null) say(`${where}.id`, `“${id}” is used twice`);
        while (names.has(`${type}/${k}`)) k = `${id}-${n++}`;
      }
      names.add(`${type}/${k}`);
      return k;
    };

  const p = {
    format: FORMAT,
    name: text(o.name, 'My project'),
    outer_wall: number(o, 'Project', 'outer_wall', 36, 5, 80),
    inner_wall: number(o, 'Project', 'inner_wall', 12, 5, 60),
    north: number(o, 'Project', 'north', 0, 0, 360) % 360,
    facade: color(o, 'Project', 'facade', '#f4f3ee'),
  };
  if (typeof o.note === 'string') p.note = o.note.slice(0, 4000);
  foreign(o, 'Project', 'Project');
  for (const k of ['location', 'roof']) if (VALUE_TYPES.object(o[k])) foreign(o[k], k, k);
  const location = Object(o.location);
  p.location = {
    lat: number(location, 'location', 'lat', 51, -66, 66),
    lon: number(location, 'location', 'lon', 10, -180, 180),
  };
  const d = Object(o.roof);
  p.roof = {
    type: choice(d, 'roof', 'type', 'flat', ['flat', 'gable', 'shed', 'none']),
    ridge: choice(d, 'roof', 'ridge', 'x', ['x', 'z']),
    pitch: number(d, 'roof', 'pitch', 35, 1, 70),
    overhang: number(d, 'roof', 'overhang', 40, 0, 200),
    habitable: d.habitable === true,
    knee_wall: number(d, 'roof', 'knee_wall', 100, 0, 400),
    color: color(d, 'roof', 'color', '#4b4a4c'),
  };
  if (d.flip === true) p.roof.flip = true;

  p.levels = list('levels', 8).map((g, i) => {
    const where = `levels[${i}]`,
      id = identifier(g, where, `g${i}`),
      name = text(g.name, ['Ground floor', 'Upper floor', 'Attic'][i] || `Level ${i + 1}`, 40);
    return {
      id,
      name,
      short: text(g.short, name.replace(/[^A-ZÄÖÜ0-9]/g, '').slice(0, 3) || name.slice(0, 2).toUpperCase(), 4),
      height: number(g, where, 'height', 250, 150, 700),
      slab: number(g, where, 'slab', 30, 5, 100),
    };
  });
  if (!p.levels.length) {
    if (o.levels == null || o.levels.length === 0) say('levels', 'is missing: at least one level is needed');
    p.levels = [{ id: 'ground', name: 'Ground floor', short: 'GF', height: 250, slab: 30 }];
  }
  const storeyIdx = p.levels.map((g) => g.id);

  p.rooms = list('rooms', 80)
    .map((r, i) => {
      const where = `rooms[${i}]`,
        id = identifier(r, where, `room-${i + 1}`);
      let e = null;
      if (Array.isArray(r.corners)) {
        if (
          r.corners.length < 4 ||
          r.corners.length > 40 ||
          !r.corners.every(
            (q) => Array.isArray(q) && q.length === 2 && q.every((v) => isNumber(v) && Math.abs(v) <= 20000),
          )
        ) {
          say(`${where}.corners`, 'needs 4 to 40 points [x, z] in cm');
          return null;
        }
        if (
          r.corners.some((q, k) => {
            const b = r.corners[(k + 1) % r.corners.length];
            return Math.abs(q[0] - b[0]) > 0.05 && Math.abs(q[1] - b[1]) > 0.05;
          })
        ) {
          say(
            `${where}.corners`,
            'may only have horizontal and vertical walls: neighboring points must share the same x or the same z',
          );
          return null;
        }
        e = orderCorners(r.corners);
        if (e.length < 4) {
          say(`${where}.corners`, 'has no area');
          return null;
        }
        if (JSON.stringify(e) !== JSON.stringify(r.corners.map((q) => q.map(r1))))
          say(
            `${where}.corners`,
            `must start at the top left corner and go clockwise, without unnecessary points. This would be right: ${JSON.stringify(e)}. The wall numbers follow this order`,
          );
      } else {
        const x = number(r, where, 'x', 0, -20000, 20000),
          z = number(r, where, 'z', 0, -20000, 20000),
          b = number(r, where, 'width', 400, 30, 5000),
          l = number(r, where, 'length', 400, 30, 5000);
        if (r.width == null || r.length == null) say(where, 'needs x, z, width and length, or corners');
        e = [
          [x, z],
          [x + b, z],
          [x + b, z + l],
          [x, z + l],
        ].map((q) => q.map(r1));
      }
      const q = {
        id,
        level: choice(r, where, 'level', storeyIdx[0], storeyIdx),
        name: text(r.name, id, 60),
        corners: e,
        flooring: choice(r, where, 'flooring', 'open', Object.keys(FLOORINGS)),
        wall_color: color(r, where, 'wall_color', '#f4f3ef'),
      };
      if (r.walls != null) {
        const w = Object.entries(Object(r.walls)).filter(([k, c]) => {
          const ok = /^\d{1,2}$/.test(k) && +k < e.length && HEX.test(c);
          if (!ok) say(`${where}.walls`, `“${k}”: expected a wall number from 0 to ${e.length - 1} and a color`);
          return ok;
        });
        if (w.length) q.walls = Object.fromEntries(w);
      }
      if (r.tiles && typeof r.tiles === 'object') {
        q.tiles = { type: choice(r.tiles, `${where}.tiles`, 'type', 'tile-light', Object.keys(TILES)) };
        if (r.tiles.height != null) q.tiles.height = number(r.tiles, `${where}.tiles`, 'height', 120, 5, 700);
      }
      if (r.outdoor === true) q.outdoor = true;
      return q;
    })
    .filter(Boolean);
  const room = new Map(p.rooms.map((r) => [r.id, r]));
  const inRoom = (e, where) => {
    if (room.has(e.room)) return true;
    say(`${where}.room`, `The room “${String(e.room).slice(0, 40)}” does not exist`);
    return false;
  };

  p.wall_items = list('wall_items', 600)
    .map((w, i) => {
      const where = `wall_items[${i}]`,
        id = identifier(w, where, `item-${i + 1}`);
      if (!inRoom(w, where)) return null;
      if (!Object.hasOwn(WALL_ITEMS, w.type)) {
        say(
          `${where}.type`,
          `“${String(w.type).slice(0, 40)}” does not exist. Allowed: ${Object.keys(WALL_ITEMS).join(', ')}`,
        );
        return null;
      }
      const e = room.get(w.room).corners,
        B = WALL_ITEMS[w.type];
      let n = w.wall;
      if (typeof n === 'string' && SIDE_NAMES[n]) {
        const s = SIDE_NAMES[n];
        n = e
          .map((_, k) => k)
          .filter((k) => {
            const q = edge(e, k).n;
            return q[0] === s[0] && q[1] === s[1];
          })
          .sort((a, b) => edge(e, b).len - edge(e, a).len)[0];
      }
      if (!Number.isInteger(n) || n < 0 || n >= e.length) {
        say(`${where}.wall`, `must be 0 to ${e.length - 1} or top, right, bottom, left`);
        return null;
      }
      const q = {
        id,
        room: w.room,
        wall: n,
        type: w.type,
        pos: number(w, where, 'pos', Math.max(0, r1(edge(e, n).len / 2 - (B.width || 0) / 2)), 0, 5000),
        bottom: number(w, where, 'bottom', B.bottom, 0, 600),
      };
      if (B.opening) {
        q.width = number(w, where, 'width', B.width, 20, 1500);
        q.height = number(w, where, 'height', B.height, 10, 600);
      }
      if (B.panes) q.panes = choice(w, where, 'panes', B.panes, [1, 2]);
      if (B.hinge) q.hinge = choice(w, where, 'hinge', B.hinge, ['left', 'right']);
      if (B.opens) q.opens = choice(w, where, 'opens', B.opens, ['inside', 'outside']);
      if (B.count) q.count = Math.round(number(w, where, 'count', B.count, 1, 6));
      if (B.medium) {
        q.medium = choice(w, where, 'medium', B.medium, Object.keys(MEDIA));
        q.top = number(w, where, 'top', B.top, 0, 600);
      }
      if (text(w.name, '')) q.name = text(w.name, '');
      return q;
    })
    .filter(Boolean);

  p.stairs = list('stairs', 20).map((t, i) => {
    const where = `stairs[${i}]`,
      q = {
        id: identifier(t, where, `stairs-${i + 1}`),
        level: choice(t, where, 'level', storeyIdx[0], storeyIdx),
        type: choice(t, where, 'type', 'straight', ['straight', 'u']),
        x: number(t, where, 'x', 0, -20000, 20000),
        z: number(t, where, 'z', 0, -20000, 20000),
        width: number(t, where, 'width', 100, 50, 1000),
        length: number(t, where, 'length', 380, 50, 1000),
        direction: choice(t, where, 'direction', 'top', ['top', 'right', 'bottom', 'left']),
      };
    if (q.type === 'u') q.turn = choice(t, where, 'turn', 'left', ['left', 'right']);
    if (t.steps != null) q.steps = Math.round(number(t, where, 'steps', 15, 3, 40));
    if (storeyIdx.indexOf(q.level) === storeyIdx.length - 1)
      say(`${where}.level`, 'There is nowhere for the stairs to go above the top level');
    return q;
  });
  p.neighbors = list('neighbors', 20).map((n, i) => {
    const where = `neighbors[${i}]`;
    return {
      x: number(n, where, 'x', 0, -20000, 20000),
      z: number(n, where, 'z', 0, -20000, 20000),
      width: number(n, where, 'width', 900, 50, 10000),
      length: number(n, where, 'length', 900, 50, 10000),
      eaves: number(n, where, 'eaves', 600, 50, 10000),
      ridge_height: number(n, where, 'ridge_height', 900, 50, 10000),
      ridge: choice(n, where, 'ridge', 'x', ['x', 'z']),
    };
  });

  p.furniture = list('furniture', 3000)
    .map((m, i) => {
      const where = `furniture[${i}]`;
      if (!inRoom(m, where)) return null;
      let type = m.type;
      if (!Object.hasOwn(CATALOG, type)) {
        say(
          `${where}.type`,
          `“${String(type).slice(0, 40)}” is not in the catalog (npm run catalog lists everything). It is now shown as a box`,
        );
        type = 'box';
      }
      const K = CATALOG[type],
        q = { id: identifier(m, where, `m${i + 1}`), room: m.room, type, name: text(m.name, K.name) };
      const M = (k, short, lo, hi) => {
        q[short] = number(m, where, k, K[short] ?? 0, lo, hi);
      };
      M('width', 'w', 1, 800);
      M('depth', 'd', 1, 800);
      M('height', 'h', 0.5, 600);
      M('bottom', 'y', 0, 600);
      const e = room.get(m.room).corners,
        xs = e.map((k) => k[0]),
        zs = e.map((k) => k[1]);
      q.x = number(m, where, 'x', (Math.max(...xs) - Math.min(...xs)) / 2, -200, 6000);
      q.z = number(m, where, 'z', (Math.max(...zs) - Math.min(...zs)) / 2, -200, 6000);
      q.r = number(m, where, 'rotation', 0, -720, 720);
      q.c = color(m, where, 'color', K.c);
      if (m.parked === true) q.out = true;
      for (const [k, v] of Object.entries(m)) {
        if (SHORT[k] || KNOWN.furniture.includes(k) || BLOCK.has(k)) continue;
        const E = Object.hasOwn(EXTRAS, k) && EXTRAS[k];
        if (!E) {
          say(`${where}.${k}`, 'there is no such field, it is dropped');
          continue;
        }
        if (
          !E.valueType.split(' or ').some((t) => VALUE_TYPES[t](v)) ||
          (k === 'url' && !/^https:\/\//.test(v)) ||
          (k === 'parts_size' && !(v.length === 3 && v.every((n) => n > 0)))
        ) {
          say(`${where}.${k}`, `must be ${E.valueType === 'boolean' ? 'true or false' : E.valueType}: ${E.text}`);
          continue;
        }
        if (k === 'parts') {
          const t = parts(v, `${where}.parts`, say);
          if (t.length) q.parts = t;
        } else q[k] = plain(v);
      }
      for (const k of ['fill', 'motif', 'frame_color', 'on']) if (K[k] !== undefined && q[k] === undefined) q[k] = K[k];
      return q;
    })
    .filter(Boolean);
  return { plan: p, errors };
}

const furnitureLong = ({ id, room, type, name, w, d, h, x, z, y, r, c, out, ...rest }) => ({
  id,
  room,
  type,
  name,
  width: r1(w),
  depth: r1(d),
  height: r1(h),
  x: r1(x),
  z: r1(z),
  ...(y ? { bottom: r1(y) } : {}),
  rotation: r1(r),
  color: c,
  ...(out ? { parked: true } : {}),
  ...rest,
});
const isRectangle = (e) => e.length === 4 && e[0][1] === e[1][1];
const roomLong = ({ corners: e, id, level, name, ...rest }) => ({
  id,
  level,
  name,
  ...(isRectangle(e)
    ? { x: e[0][0], z: e[0][1], width: r1(e[1][0] - e[0][0]), length: r1(e[2][1] - e[1][1]) }
    : { corners: e }),
  ...rest,
});
// Writes a project the way it is stored in the file: one entry per line, so that changes are easy to read
export function writeProject(p) {
  const o = { ...p, rooms: p.rooms.map(roomLong), furniture: p.furniture.map(furnitureLong) },
    lines = Object.entries(o).map(([k, v]) => {
      if (!Array.isArray(v)) return `  ${JSON.stringify(k)}: ${oneLine(v)}`;
      if (!v.length) return `  ${JSON.stringify(k)}: []`;
      return `  ${JSON.stringify(k)}: [\n${v.map((e) => `    ${oneLine(e)}`).join(',\n')}\n  ]`;
    });
  return `{\n${lines.join(',\n')}\n}\n`;
}
const oneLine = (v) =>
  Array.isArray(v)
    ? `[${v.map(oneLine).join(', ')}]`
    : v && typeof v === 'object'
      ? `{ ${Object.entries(v)
          .filter(([, x]) => x !== undefined)
          .map(([k, x]) => `${JSON.stringify(k)}: ${oneLine(x)}`)
          .join(', ')} }`
      : JSON.stringify(v);
