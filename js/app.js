// Page controls: project, house and room views, moving furniture, side panel. The plan P has the shape from format.js, every change is one step in the history
import * as THREE from 'three';
import {
  ON_CEILING,
  ON_WALL,
  WALL_ITEMS,
  FLOORINGS,
  FRONTS,
  CATALOG,
  MEDIA,
  MOTIFS,
  SCREENS,
  CARRIES,
  WALL_COLORS,
} from './catalog.js';
import { LEVELS, ROOMS, ROOM, STOREY, geo, inPoly, roomSize, setActive, setPlan, wallDirection } from './plan.js';
import { compass, direction, sunPosition, sunTimes, timeAt } from './sun.js';
import { buildItem, disposeItem } from './furniture.js';
import { check, grid, halfExtent, inside } from './checks.js';
import { checkProject } from './review.js';
import { createGlide } from './glide.js';
import {
  againstWall,
  hang,
  pushOut,
  isSmall,
  levels,
  snapAll,
  rest,
  settle,
  sillSpot,
  sits,
  surfaces,
} from './place.js';
import { createStage } from './stage.js';
import { createFloorplan } from './editor.js';
import { emptyRoom, emptyHouse, newId, setRoomSize } from './remodel.js';
import { createStore } from './store.js';
import { fromReply, aiText } from './ai.js';
import { readProject, writeProject } from './format.js';

const $ = (id) => document.getElementById(id);
const num = (v, lo, hi, f) => {
  const n = parseFloat(
    String(v)
      .replace(/,(?=\d{3}\b)/g, '')
      .replace(',', '.'),
  );
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : f;
};
const r1 = (n) => Math.round(n * 10) / 10,
  fmt = (n) => r1(n).toLocaleString('en-US', { useGrouping: false }),
  rad = (d) => (d * Math.PI) / 180;
const hex = (c, f) => (/^#[0-9a-f]{6}$/i.test(c) ? c : f),
  row = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
const setVal = (el, v) => {
  if (document.activeElement !== el) el.value = v;
};

// project = id of the file, P = plan, roomId = open room, shown = 'all' or a level (null while a room is open)
let project = '',
  P = null,
  roomId = '',
  shown = 'all',
  room = { w: 0, l: 0, h: 0 },
  sel = null,
  undo = [],
  redo = [],
  drag = null,
  locked = false,
  later = null,
  hintCache = null;
const meshes = new Map(),
  stage = createStage($('view'), $('labels')),
  glide = createGlide(() => stage.invalidate());
const items = () => P.furniture.filter((i) => i.room === roomId),
  active = () => items().filter((i) => !i.out),
  cur = () => P.furniture.find((i) => i.id === sel && i.room === roomId) || null;
const store = createStore({
  onStatus(t) {
    $('status').textContent = t;
    $('d-wo').textContent = t;
  },
  // The project file was changed from outside, for example by an AI
  onFile(id, text) {
    if (id !== project) return;
    if (drag) {
      later = [id, text];
      return;
    }
    fromOutside(text);
  },
});
const floorplan = createFloorplan({
  host: $('drawing'),
  panel: $('p-remodel'),
  plan: () => P,
  applyChange: (fn) => change(fn),
  showRoom: (id) => showRoom(id),
  showLevel: (id) => remodel(id),
  hints: () =>
    hints()
      .filter((h) => !h.furniture)
      .map((h) => (h.room && !h.text.includes(ROOM[h.room].name) ? `${ROOM[h.room].name}: ` : '') + h.text),
});
const hints = () => {
  if (!hintCache) {
    hintCache = checkProject(P);
    setActive(roomId);
  }
  return hintCache;
};

// ---- Changes and history ----
const state = () => JSON.stringify(P);
function changed(plan = true) {
  hintCache = null;
  if (plan) {
    setPlan(P);
    setActive(roomId);
    stage.reloadPlan();
    timesKey = '';
    if (ROOM[roomId]) room = roomSize(roomId);
  }
}
function commit(before) {
  if (before === state()) {
    refresh();
    return;
  }
  undo.push(before);
  if (undo.length > 150) undo.shift();
  redo = [];
  hintCache = null;
  store.backup(project, P);
  refresh();
}
// Changes the plan. If fn changes more than furniture, the room, house or floor plan is rebuilt
const ground = (p) => JSON.stringify({ ...p, furniture: 0 });
function change(fn) {
  if (locked) return;
  const b = state(),
    g = ground(P);
  fn(P);
  if (g !== ground(P)) {
    changed();
    redraw();
  } else sync();
  commit(b);
}
function travel(from, to) {
  if (locked || !from.length) return;
  to.push(state());
  P = JSON.parse(from.pop());
  changed();
  redraw();
  store.backup(project, P);
  refresh();
}
function redraw() {
  if (floorplan.on) {
    if (!STOREY[floorplan.level]) floorplan.show(LEVELS[0].id);
    else floorplan.render();
    lists();
    return;
  }
  lists();
  if (shown) {
    if (shown !== 'all' && !STOREY[shown]) {
      showHouse('all');
      return;
    }
    drawHouse();
    return;
  }
  if (!ROOM[roomId]) {
    showHouse('all');
    return;
  }
  stage.setRoom(roomId);
  sync();
}
function fromOutside(text) {
  if (text === null) {
    reportStatus('The project file can’t be read right now. You are seeing the last good version.');
    return;
  }
  const { plan, errors } = store.checkText(text);
  if (!plan) {
    reportStatus(`The changed file ${errors[0].text}. You are seeing the last good version.`);
    return;
  }
  const b = state();
  P = plan;
  if (b !== state()) {
    undo.push(b);
    redo = [];
  }
  changed();
  redraw();
  refresh();
  showErrors(errors, 'Something is wrong in the changed file:');
  if (!errors.length) {
    $('notice').hidden = true;
    $('status').textContent = 'Change loaded from the file';
  }
}
function reportStatus(t) {
  $('notice').hidden = false;
  $('notice').firstElementChild.textContent = t;
}
$('notice').lastElementChild.onclick = () => {
  $('notice').hidden = true;
};
const errorText = (l) =>
  l
    .slice(0, 12)
    .map((f) => `${f.where}: ${f.text}`)
    .join('\n') + (l.length > 12 ? `\n… and ${l.length - 12} more` : '');
const showErrors = (l, heading) => {
  if (l.length) reportStatus(`${heading}\n${errorText(l)}`);
};

// ---- Furniture in 3D ----
function place(it, soft = false, fresh = false) {
  const m = meshes.get(it.id)?.mesh;
  if (!m) return;
  const x = it.x / 100,
    y = (it.y || 0) / 100,
    z = it.z / 100,
    r = -rad(it.r);
  if (soft) glide.go(m, x, y, z, r, fresh);
  else {
    glide.stop(m);
    m.position.set(x, y, z);
    m.rotation.y = r;
  }
}
function sync(soft = false) {
  if (shown || floorplan.on) return;
  const da = active(),
    ids = new Set(da.map((i) => i.id));
  for (const [id, e] of meshes)
    if (!ids.has(id)) {
      disposeItem(e.mesh);
      meshes.delete(id);
    }
  for (const it of da) {
    const sig = JSON.stringify({
        ...it,
        x: 0,
        z: 0,
        r: 0,
        name: '',
        y: it.type === 'computer' ? it.y : (it.y || 0) < 5,
      }),
      e = meshes.get(it.id);
    if (e?.sig !== sig) {
      if (e) disposeItem(e.mesh);
      const mesh = buildItem(it);
      stage.glow(mesh);
      stage.items.add(mesh);
      meshes.set(it.id, { mesh, sig });
      if (e) place(it);
    }
    place(it, soft, !e);
  }
  stage.invalidate();
}
const emptyScene = () => {
  for (const [id, e] of meshes) {
    disposeItem(e.mesh);
    meshes.delete(id);
  }
};

function keepIn(it) {
  const s = it.y > 80 && sillSpot(it, room);
  if (s) {
    Object.assign(it, s);
    return;
  }
  const h = halfExtent(it),
    fit = (v, a, size) => (a * 200 >= size ? size / 2 : Math.min(size - a * 100, Math.max(a * 100, v)));
  it.x = r1(fit(it.x, h.x, room.w));
  it.z = r1(fit(it.z, h.z, room.l));
  pushOut(it, room);
  if (ON_CEILING.has(it.type) && !geo().r.outdoor)
    it.y = r1(Math.max(0, geo().height(it.x / 100, it.z / 100) * 100 - it.h));
}
// Snaps to walls and to the edges of straight neighbors
function snap(it) {
  const h = halfExtent(it),
    T = sits(it) ? 2.5 : 7;
  const near = (v, half, axis) => {
    const c = snapAll(it, room, axis);
    for (const o of active())
      if (o.id !== it.id && Math.abs(o.y - it.y) < 1 && o.r % 90 === 0 && o.type !== 'rug') {
        const oh = halfExtent(o)[axis] * 100;
        c.push(o[axis] - oh - half, o[axis] + oh + half, o[axis] - oh + half, o[axis] + oh - half);
      }
    const b = c.reduce((a, k) => (Math.abs(k - v) < Math.abs(a - v) ? k : a), Infinity);
    return Math.abs(b - v) < T ? b : Math.round(v);
  };
  it.x = near(it.x, h.x * 100, 'x');
  it.z = near(it.z, h.z * 100, 'z');
  keepIn(it);
}
function select(id) {
  sel = id;
  if (id) tab('furniture');
  refresh();
  if (id && matchMedia('(max-width:859px)').matches) $('editor').scrollIntoView({ block: 'nearest' });
}

// Free spot: no overlap, clear of door areas, stairs and walls
const free = (it) =>
  !(check([...active().filter((o) => o !== it), it], room).get(it.id) || []).some((t) =>
    /overlaps|door|stair|sticks|floor|too tall|taller/.test(t),
  );
function findSpot(it) {
  if (ON_CEILING.has(it.type)) {
    it.x = room.w / 2;
    it.z = room.l / 2;
    return keepIn(it);
  }
  if (ON_WALL.has(it.type))
    for (const r of [0, 90, 270, 180])
      for (let t = 60; t < (r % 180 ? room.l : room.w) - 40; t += 15) {
        it.r = r;
        it[r % 180 ? 'z' : 'x'] = t;
        againstWall(it, room, r);
        keepIn(it);
        if (!check([...active().filter((o) => o !== it), it], room).get(it.id)) return;
      }
  const tops = sits(it)
    ? active().filter((o) => o !== it && surfaces(o).length && (isSmall(it) || (CARRIES.has(o.type) && o.y < 1)))
    : [];
  if (isSmall(it)) tops.sort((a, b) => CARRIES.has(a.type) - CARRIES.has(b.type));
  for (const s of tops)
    for (const y of surfaces(s))
      for (const t of [0, -0.3, 0.3]) {
        it.x = s.x + Math.cos(rad(s.r)) * t * s.w;
        it.z = s.z + Math.sin(rad(s.r)) * t * s.w;
        it.r = s.r;
        keepIn(it);
        const l = levels(it, active()).find((k) => k.o === s && Math.abs(k.y - y) < 1);
        if (!l) continue;
        settle(it, l);
        if (free(it)) return;
      }
  if (sits(it)) it.y = 0;
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4,
      q = i * 4;
    it.x = room.w / 2 + (Math.cos(a) * q * room.w) / 400;
    it.z = room.l / 2 + (Math.sin(a) * q * room.l) / 400;
    keepIn(it);
    if (free(it)) return;
  }
}
const flush = (it) => {
  const p = { ...it };
  againstWall(p, room, ((it.r % 360) + 360) % 360);
  return Math.abs(p.x - it.x) + Math.abs(p.z - it.z) < 1;
};
const stands = (it) =>
  ON_WALL.has(it.type)
    ? flush(it)
    : !sits(it) ||
      (it.y < 1
        ? isSmall(it)
        : (it.y > 80 && !!sillSpot(it, room)) || levels(it, active()).some((l) => Math.abs(l.y - it.y) < 1));
function bring(it) {
  delete it.out;
  if (!free(it) || !stands(it)) findSpot(it);
  if (!P.furniture.includes(it)) P.furniture.push(it);
}
function insert(it) {
  change(() => bring(it));
  select(it.id);
}
function addItem(type, extra = {}) {
  const { g, name, ...k } = CATALOG[type],
    it = {
      y: 0,
      ...k,
      r: 0,
      x: room.w / 2,
      z: room.l / 2,
      ...extra,
      id: newId(P.furniture, `${roomId}-${type}`),
      room: roomId,
      type,
      name: extra.name || name,
    };
  insert(it);
}

// Whatever stands on a piece of furniture moves along when it is moved, rotated or raised
const riders = (it) => {
  const ys = [...surfaces(it), r1(it.y + it.h)];
  return active().filter(
    (o) => o !== it && o.y > 1 && ys.some((y) => Math.abs(o.y - y) < 1) && inside(it, o.x / 100, o.z / 100),
  );
};
function grab(it) {
  const a = rad(it.r),
    c = Math.cos(a),
    s = Math.sin(a),
    h0 = it.h,
    list = riders(it).map((o) => ({
      o,
      u: (o.x - it.x) * c + (o.z - it.z) * s,
      v: -(o.x - it.x) * s + (o.z - it.z) * c,
      r: o.r - it.r,
      k: (o.y - it.y) / h0,
      put: grab(o),
    }));
  return () => {
    const b = rad(it.r),
      k = Math.cos(b),
      n = Math.sin(b);
    for (const q of list) {
      q.o.x = r1(it.x + q.u * k - q.v * n);
      q.o.z = r1(it.z + q.u * n + q.v * k);
      q.o.r = (it.r + q.r) % 360;
      q.o.y = r1(it.y + it.h * q.k);
      q.put();
    }
  };
}
// Arrow keys: things standing on something stay at the right height; from the window sill they go back into the room
function nudge(i, dx, dz) {
  const on = sits(i) && i.y > 1 && stands(i),
    y = i.y,
    G = geo(),
    px = i.x / 100,
    pz = i.z / 100,
    w =
      !inPoly(G.poly, px, pz) &&
      G.edges.find(
        (e) =>
          e.dist(px, pz) < 0 &&
          e.dist(px, pz) > -0.6 &&
          e.u(px, pz) > 0 &&
          e.u(px, pz) < e.len &&
          e.n[0] * dx + e.n[1] * dz > 0,
      );
  if (w) [i.x, i.z] = w.pointAt(w.u(px, pz), 0.15).map((v) => r1(v * 100));
  else {
    i.x += dx;
    i.z += dz;
  }
  if (on && !sillSpot(i, room)) {
    i.y = 0;
    keepIn(i);
    settle(i, rest(i, active(), y));
  }
}
const edit = (fn) => {
  const it = cur();
  if (it)
    change(() => {
      const put = grab(it);
      fn(it);
      keepIn(it);
      put();
    });
};
const park = () => {
  const it = cur();
  if (it)
    change(() => {
      for (const o of [it, ...riders(it)]) o.out = true;
      sel = null;
    });
};
const bestSide = () =>
  active().reduce((t, i) => t + (i.y < 1 ? (i.x < room.w / 2 ? 1 : -1) * i.w * i.d : 0), 0) > 0 ? -1 : 1;
function setScreen(i, inches, portrait) {
  const [a, b] = SCREENS[inches] || SCREENS[27];
  i.inches = SCREENS[inches] ? +inches : 27;
  i.portrait = portrait;
  i.w = portrait ? b : a;
  i.h = (portrait ? a : b) + (portrait ? 10 : 12);
}
const remove = () => {
  if (cur()) {
    const id = sel;
    sel = null;
    change(() => {
      P.furniture = P.furniture.filter((i) => i.id !== id);
    });
  }
};
const copy = () => {
  const it = cur();
  if (it) {
    const { id, x, z, room: _, type, ...rest } = structuredClone(it);
    addItem(type, rest);
  }
};
function nextLevel(it) {
  const lv = levels(
    it,
    active().filter((o) => o !== it),
  );
  if (sits(it)) return lv.find((l) => l.y > it.y + 1) || null;
  const top = lv.filter((l) => CARRIES.has(l.o.type)).pop();
  return it.y > 0 ? null : top || null;
}

// ---- Side panel ----
function tab(id) {
  for (const t of ['furniture', 'room']) {
    $(`p-${t}`).hidden = t !== id;
    $(`t-${t}`).setAttribute('aria-selected', t === id);
  }
}
function refresh() {
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('b-project').textContent = P.name;
  document.title = `${P.name} · Hausplaner`;
  remembering();
  if (floorplan.on) return;
  if (shown) {
    houseHints();
    return;
  }
  if (!ROOM[roomId]) return;
  const it = cur(),
    notes = check(active(), room),
    G = geo();
  if (!it) sel = null;
  stage.mark(it, it && halfExtent(it));
  $('editor').hidden = !it;
  if (it) {
    setVal($('e-name'), it.name);
    for (const k of ['w', 'd', 'h', 'y', 'r']) setVal($(`e-${k}`), r1(it[k] || 0));
    $('scr').hidden = it.type !== 'monitor_arm';
    $('e-inches').value = SCREENS[it.inches] ? it.inches : '';
    $('b-up').textContent = it.portrait ? 'Turn to landscape' : 'Turn to portrait';
    $('corner').hidden = !/^(sleeper_sofa|corner_sofa)$/.test(it.type);
    $('b-bed').hidden = it.type !== 'sleeper_sofa';
    $('b-side').textContent = it.left ? 'Chaise on the right' : 'Chaise on the left';
    $('b-bed').textContent = it.bed ? 'Fold bed in' : 'Pull bed out';
    $('motif').hidden = it.type !== 'picture';
    $('e-motif').value = it.motif || 'hills';
    $('e-room').value = roomId;
    $('sit').hidden = $('stand').hidden = it.type !== 'standing_desk';
    $('light').hidden = !ON_CEILING.has(it.type) && it.on === undefined;
    $('light').textContent = it.on ? 'Switch off in the evening' : 'Switch on in the evening';
    $('ontop').hidden = ON_CEILING.has(it.type) || /^(standing_desk|rug)$/.test(it.type) || ON_WALL.has(it.type);
    $('rot-s').disabled = ON_WALL.has(it.type);
    const up = nextLevel(it);
    $('ontop').textContent = up
      ? it.y > 1
        ? 'One level higher'
        : 'Put on the furniture below'
      : it.y > 0
        ? 'Put on the floor'
        : 'Put on the furniture below';
    $('ontop').disabled = !(it.y > 0) && !up;
    setVal($('e-c'), it.c);
    doors(it);
    const ok = typeof it.url === 'string' && it.url.startsWith('https://');
    $('e-url').hidden = !ok;
    if (ok) $('e-url').href = it.url;
  }
  const parked = items().filter((i) => i.out);
  $('h-park').hidden = !parked.length;
  $('all').hidden = parked.length < 2;
  $('park').replaceChildren(
    ...parked.map((i) => {
      const li = row('li'),
        b = row('button');
      b.type = 'button';
      b.append(row('b', '', i.name), row('span', '', 'Add'));
      b.onclick = () => insert(i);
      li.append(b);
      return li;
    }),
  );
  $('list').replaceChildren(
    ...active().map((i) => {
      const li = row('li'),
        b = row('button', i.id === sel ? 'on' : '');
      b.type = 'button';
      b.append(row('b', '', i.name), row('span', '', `${fmt(i.w)} × ${fmt(i.d)} × ${fmt(i.h)} cm`));
      for (const n of notes.get(i.id) || []) b.append(row('em', '', n));
      b.onclick = () => select(i.id === sel ? null : i.id);
      li.append(b);
      return li;
    }),
  );
  const n = items().length;
  $('empty').hidden = n > 0;
  $('count').textContent = n ? `${active().length} items` : '';
  if (sun) drawSun();
  // "Room" tab
  for (const k of ['w', 'l', 'h'])
    setVal($(`r-${k}`), r1(k === 'h' ? P.levels.find((g) => g.id === G.f).height : room[k]));
  $('r-w').disabled = $('r-l').disabled = locked || !G.isRect;
  $('area').textContent =
    `${G.r.qm.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`;
  $('r-text').textContent =
    `${G.isRect ? '' : 'This room has more than four corners, so move its walls under “Floor plan”. '}The height applies to the whole level.`;
  $('r-floor').value = G.r.flooring;
  const w = $('r-which').value;
  $('r-which').replaceChildren(
    new Option('all walls', ''),
    ...G.edges.filter((e) => !e.open && !e.outdoor).map((e) => new Option(wallName(e), e.i)),
  );
  $('r-which').value = [...$('r-which').options].some((o) => o.value === w) ? w : '';
  setVal($('r-wall'), wall_color());
  for (const s of $('swatches').children) s.setAttribute('aria-pressed', s.dataset.c === wall_color());
  $('plan-info').replaceChildren(
    ...G.edges.flatMap((e) => {
      const l = [
        ...e.cutouts.map((h) => [
          h.u0,
          `${WALL_ITEMS[h.type].name} ${fmt((h.u1 - h.u0) * 100)} × ${fmt((h.y1 - h.y0) * 100)} cm, ${fmt(h.u0 * 100)} cm from the left`,
        ]),
        ...e.sockets.map((d) => [
          d.u,
          `${WALL_ITEMS[d.k].name}${d.num > 1 ? ` ×${d.num}` : ''}, ${fmt(d.u * 100)} cm from the left, ${fmt(d.y * 100)} cm up`,
        ]),
      ]
        .sort((a, b) => a[0] - b[0])
        .map((q) => q[1]);
      return [
        row('dt', '', `${wallName(e)}, ${fmt(e.len * 100)} cm`),
        row('dd', '', l.join('; ') || (e.open ? `Open to “${ROOM[e.to].name}”` : 'No openings')),
      ];
    }),
  );
}
const wallName = (e) =>
  `Wall ${e.i} (${{ 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' }[e.r]}, ${wallDirection(e.r)})`;
const planRoom = () => P.rooms.find((r) => r.id === roomId),
  wall_color = () => {
    const k = $('r-which').value,
      r = planRoom();
    return (k !== '' && r.walls?.[k]) || r.wall_color;
  };
// Color for all walls or only for the chosen one; "all walls" leaves individually painted walls as they are
function paintWall(c) {
  const k = $('r-which').value;
  change(() => {
    const r = planRoom();
    if (k === '') {
      r.wall_color = c;
      return;
    }
    const { [k]: _, ...w } = r.walls || {};
    if (c !== r.wall_color) w[k] = c;
    if (Object.keys(w).length) r.walls = w;
    else delete r.walls;
  });
}

const groups = {};
for (const [type, k] of Object.entries(CATALOG)) (groups[k.g] ||= []).push([type, k]);
$('catalog').append(
  ...Object.entries(groups).map(([g, l], i) => {
    const d = row('details'),
      s = row('summary', '', g),
      q = row('div');
    d.open = !i;
    q.append(
      ...l.map(([type, k]) => {
        const b = row('button');
        b.type = 'button';
        b.append(row('b', '', k.name), row('span', '', `${fmt(k.w)} × ${fmt(k.d)} × ${fmt(k.h)}`));
        b.onclick = () => addItem(type);
        return b;
      }),
    );
    d.append(s, q);
    return d;
  }),
);
$('r-floor').replaceChildren(...Object.entries(FLOORINGS).map(([k, n]) => new Option(n, k)));
$('e-motif').replaceChildren(...Object.entries(MOTIFS).map(([k, n]) => new Option(n, k)));
$('swatches').replaceChildren(
  ...WALL_COLORS.map((c) => {
    const b = row('button');
    b.type = 'button';
    b.dataset.c = c;
    b.style.background = c;
    b.ariaLabel = `Wall color ${c}`;
    b.onclick = () => paintWall(c);
    return b;
  }),
);
// Cube cabinet: open, close or color single compartments, seen from the front
let paint = false,
  brush = FRONTS[0][1];
function doors(it) {
  $('compartments').hidden = it.type !== 'cube_cabinet';
  if (it.type !== 'cube_cabinet') return;
  const { cols, rows, open } = grid(it),
    list = [];
  for (let j = rows - 1; j >= 0; j--)
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i,
        b = row('button', '', open.has(n) ? 'open' : 'Door');
      b.type = 'button';
      b.setAttribute('aria-pressed', open.has(n));
      if (!open.has(n)) {
        const c = hex(it.fields?.[n], hex(it.front, it.c));
        b.style.background = c;
        b.style.color = parseInt(c.slice(3, 5), 16) > 140 ? '#14183a' : '#fff';
      } else b.disabled = paint;
      b.onclick = () =>
        edit((k) => {
          if (paint) k.fields = { ...k.fields, [n]: brush };
          else k.open = open.has(n) ? k.open.filter((q) => q !== n) : [...(k.open || []), n];
        });
      list.push(b);
    }
  $('f-hint').textContent = paint ? 'Pick a color above, then tap doors' : 'Seen from the front, tap to open';
  $('f-open').setAttribute('aria-pressed', !paint);
  $('f-paint').setAttribute('aria-pressed', paint);
  const f = paint ? brush : hex(it.front, it.c);
  $('e-front').value = FRONTS.some((q) => q[1] === f) ? f : '';
  setVal($('e-fc'), f);
  $('cellgrid').style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  $('cellgrid').replaceChildren(...list);
}
for (const [id, on] of [
  ['f-open', false],
  ['f-paint', true],
])
  $(id).onclick = () => {
    paint = on;
    refresh();
  };
// Pipes in the walls: in the room and in the open level, stays on when switching rooms
let pipesOn = false;
function pipes() {
  const da = P.wall_items.filter((w) => w.type === 'pipe' && (shown ? ROOM[w.room]?.f === shown : w.room === roomId)),
    on = pipesOn && da.length > 0 && !floorplan.on;
  $('b-pipes').hidden = !da.length;
  $('b-pipes').setAttribute('aria-pressed', on);
  stage.setPipes(on);
  $('legend').hidden = !on;
  $('legend').replaceChildren(
    ...Object.entries(MEDIA)
      .filter(([k]) => da.some((q) => q.medium === k))
      .map(([, [n, c]]) => {
        const s = row('span', '', n),
          i = row('i');
        i.style.background = c;
        s.prepend(i);
        return s;
      }),
  );
}

// ---- Course of the sun: sun = null or { day: 'YYYY-MM-DD', min } ----
let sun = null,
  playing = 0,
  timesKey = '',
  times = [];
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
function drawSun() {
  $('sun').hidden = !sun;
  $('b-sun').setAttribute('aria-pressed', !!sun);
  if (!sun) {
    stage.setSun(null);
    return;
  }
  const s = sunPosition(timeAt(sun.day, sun.min)),
    smooth = (a, b, v) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    air = s.h > 0 ? 1 / (Math.sin(rad(s.h)) + 0.15 * (s.h + 3.885) ** -1.253) : 99;
  stage.setSun({
    h: s.h,
    dir: direction(s),
    day: smooth(-7, 8, s.h),
    strength: s.h > 0 ? Math.min(1, Math.exp(-0.13 * (air - 1.15))) : 0,
  });
  $('s-min').value = Math.round(sun.min / 5) * 5;
  $('s-clock').textContent = clock(sun.min);
  setVal($('s-day'), sun.day);
  const G = shown ? null : geo(roomId),
    key = JSON.stringify([sun.day, G && roomId]);
  if (key !== timesKey) {
    timesKey = key;
    times = G ? sunTimes(G, sun.day) : [];
  }
  const stand =
      s.h > 0
        ? `The sun is ${Math.round(s.h)}° above the horizon in the ${compass(s.az)}.`
        : 'The sun is below the horizon. “Evening light” turns the lamps on.',
    where = G?.r.outdoor ? 'outdoors' : 'in the room',
    spans = times
      .map(([a, b]) => `${clock(a)} to ${clock(b)}`)
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1');
  $('s-text').textContent =
    stand + (!G ? '' : times.length ? `\nDirect sun ${where}: ${spans}` : `\nNo direct sun on this day ${where}`);
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayLong = () => {
  const l = [];
  for (let m = 0; m < 1440; m += 5) if (sunPosition(timeAt(sun.day, m)).h > -4) l.push(m);
  return l.length ? [l[0], l.at(-1)] : [0, 1435];
};
function playStep(on) {
  cancelAnimationFrame(playing);
  playing = 0;
  $('s-play').setAttribute('aria-pressed', on);
  $('s-play').textContent = on ? 'Pause' : 'Play';
  if (!on || !sun) return;
  const [a, b] = dayLong();
  if (sun.min < a || sun.min > b - 10) sun.min = a;
  let last = performance.now();
  const flight = (t) => {
    sun.min += (Math.min(100, t - last) / 1000) * ((b - a) / 24);
    last = t;
    if (sun.min >= b) {
      sun.min = b;
      drawSun();
      playStep(false);
      return;
    }
    drawSun();
    playing = requestAnimationFrame(flight);
  };
  playing = requestAnimationFrame(flight);
}
$('b-sun').onclick = () => {
  playStep(false);
  if (sun) sun = null;
  else {
    const d = new Date(),
      m = d.getHours() * 60 + d.getMinutes();
    sun = { day: today(), min: m };
    if (sunPosition(timeAt(sun.day, m)).h < 1) sun.min = 720;
  }
  drawSun();
  if (sun) document.querySelector('aside').scrollTop = 0;
};
$('s-play').onclick = () => playStep(!playing);
$('s-min').oninput = (e) => {
  playStep(false);
  sun.min = +e.target.value;
  drawSun();
};
$('s-day').onchange = (e) => {
  if (/^20\d\d-\d\d-\d\d$/.test(e.target.value)) {
    sun.day = e.target.value;
    drawSun();
  } else e.target.value = sun.day;
};
for (const b of document.querySelectorAll('[data-day]'))
  b.onclick = () => {
    sun.day = b.dataset.day === 'today' ? today() : `${sun.day.slice(0, 4)}-${b.dataset.day}`;
    $('s-day').value = sun.day;
    drawSun();
  };

// ---- Fields and buttons for the selected furniture ----
const lim = { w: [1, 800], d: [1, 800], h: [0.5, 600], y: [0, 600], r: [-360, 360] };
for (const k of Object.keys(lim))
  $(`e-${k}`).onchange = (e) => {
    edit((i) => {
      i[k] = num(e.target.value, ...lim[k], i[k]);
      if (i.type === 'monitor_arm' && /[wh]/.test(k)) delete i.inches;
    });
    e.target.value = r1(cur()?.[k] ?? 0);
  };
$('e-name').onchange = (e) =>
  edit((i) => {
    i.name = e.target.value.trim().slice(0, 80) || CATALOG[i.type].name;
  });
$('e-c').onchange = (e) =>
  edit((i) => {
    if (i.type === 'cube_cabinet') {
      i.front ||= i.c;
      delete i.wood;
    }
    i.c = e.target.value;
  });
$('e-front').replaceChildren(new Option('Custom color', ''), ...FRONTS.map((f) => new Option(f[0], f[1])));
$('e-front').onchange = (e) => {
  const f = FRONTS.find((q) => q[1] === e.target.value);
  if (f && paint) {
    brush = f[1];
    refresh();
  } else if (f)
    edit((i) => {
      i.front = f[1];
      i.door = f[2];
      delete i.fields;
    });
};
$('e-fc').onchange = (e) => {
  if (paint) {
    brush = e.target.value;
    refresh();
  } else
    edit((i) => {
      i.front = e.target.value;
      if (/wood|slatted/.test(i.door)) i.door = '';
      delete i.fields;
    });
};
$('e-motif').onchange = (e) =>
  edit((i) => {
    i.motif = e.target.value;
  });
$('e-room').onchange = (e) => {
  const it = cur(),
    z = e.target.value;
  if (!it || z === roomId) return;
  change(() => {
    for (const o of [...riders(it), it]) o.room = z;
    const m = roomSize(z);
    it.x = Math.min(it.x, m.w - it.w / 2);
    it.z = Math.min(it.z, m.l - it.d / 2);
  });
  const id = it.id;
  showRoom(z);
  select(id);
};
// Wall-mounted furniture switches to the next wall when rotated
const turn = (deg) => () =>
  edit((i) => {
    i.r = (i.r + deg + 360) % 360;
    delete i.cable_edge;
    if (ON_WALL.has(i.type)) {
      i.r = (Math.round(i.r / 90) * 90) % 360;
      againstWall(i, room, i.r);
    }
  });
$('rot-l').onclick = turn(-90);
$('rot-r').onclick = turn(90);
$('rot-s').onclick = turn(15);
$('sit').onclick = () =>
  edit((i) => {
    i.h = 74;
  });
$('stand').onclick = () =>
  edit((i) => {
    i.h = 110;
  });
$('e-inches').onchange = (e) => {
  if (e.target.value) edit((i) => setScreen(i, e.target.value, !!i.portrait));
};
$('b-up').onclick = () => edit((i) => setScreen(i, i.inches || 27, !i.portrait));
$('b-side').onclick = () =>
  edit((i) => {
    i.left = !i.left;
  });
$('b-bed').onclick = () =>
  edit((i) => {
    i.bed = !i.bed;
  });
$('out').onclick = park;
$('light').onclick = () =>
  edit((i) => {
    i.on = !i.on;
  });
$('ontop').onclick = () =>
  edit((i) => {
    settle(i, nextLevel(i));
  });
$('all').onclick = () =>
  change(() => {
    for (const it of items()
      .filter((i) => i.out)
      .sort((a, b) => sits(a) - sits(b)))
      bring(it);
  });
$('copy').onclick = copy;
$('del').onclick = remove;
$('done').onclick = () => select(null);
for (const k of ['w', 'l'])
  $(`r-${k}`).onchange = (e) => {
    change(() =>
      setRoomSize(
        P,
        roomId,
        k === 'w' ? num(e.target.value, 30, 5000, room.w) : room.w,
        k === 'l' ? num(e.target.value, 30, 5000, room.l) : room.l,
      ),
    );
    e.target.value = r1(room[k]);
  };
$('r-h').onchange = (e) => {
  change(() => {
    const g = P.levels.find((q) => q.id === ROOM[roomId].f);
    g.height = num(e.target.value, 150, 700, g.height);
  });
};
$('r-floor').onchange = (e) =>
  change(() => {
    planRoom().flooring = e.target.value;
  });
$('r-wall').onchange = (e) => paintWall(e.target.value);
$('r-which').onchange = refresh;
$('r-remodel').onclick = () => {
  const id = roomId;
  remodel(ROOM[id].f);
  floorplan.selectItem({ kind: 'room', id });
};
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('t-furniture').onclick = () => tab('furniture');
$('t-room').onclick = () => tab('room');
const toggle = (id, fn) => {
  $(id).onclick = () => {
    const on = $(id).getAttribute('aria-pressed') !== 'true';
    $(id).setAttribute('aria-pressed', on);
    fn(on);
  };
};
toggle('b-dims', stage.setDims);
toggle('b-elec', stage.setElec);
toggle('b-open', stage.setOpen);
toggle('b-night', stage.setNight);
$('b-pipes').onclick = () => {
  pipesOn = !pipesOn;
  pipes();
};
$('b-fit').onclick = () => (floorplan.on ? floorplan.middle() : shown ? stage.frame() : stage.frame(bestSide()));
function mode(m) {
  if (floorplan.on) endRemodel();
  if (shown === 'all' && m === 'plan') showHouse(LEVELS[0].id); // from above you would only see the roof
  stage.setMode(m);
  m = stage.mode;
  $('walkpad').hidden = m !== 'walk';
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === m);
  refresh();
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => mode(b.dataset.mode);
for (const b of document.querySelectorAll('[data-go]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    stage.keys.add(b.dataset.go);
  };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => stage.keys.delete(b.dataset.go);
  b.oncontextmenu = (e) => e.preventDefault();
}

// "View only": swiping only moves the view. Default on touch devices, remembered per device
function setLocked(on, remember) {
  locked = on;
  document.body.classList.toggle('locked', on);
  $('b-viewonly').setAttribute('aria-pressed', on);
  $('b-edit').setAttribute('aria-pressed', !on);
  for (const q of document.querySelectorAll('#p-room input,#p-room select,#swatches button')) q.disabled = on;
  if (remember) store.remember('viewonly', on ? '1' : '0');
  if (P) {
    if (floorplan.on) floorplan.render();
    refresh();
  }
}
$('b-viewonly').onclick = () => setLocked(true, true);
$('b-edit').onclick = () => setLocked(false, true);

// ---- Mouse and touch on the 3D view ----
const ray = new THREE.Raycaster(),
  pt = new THREE.Vector2(),
  hitV = new THREE.Vector3(),
  plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
function aim(e) {
  const b = stage.canvas.getBoundingClientRect();
  pt.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
  ray.setFromCamera(pt, stage.camera());
}
function pick(e) {
  aim(e);
  const h = ray.intersectObjects(stage.items.children, true)[0];
  if (!h) return null;
  let o = h.object;
  while (o && !o.userData.id) o = o.parent;
  return o && { id: o.userData.id, y: h.point.y, p: h.point };
}
$('view').addEventListener(
  'pointerdown',
  (e) => {
    if (floorplan.on) return;
    if (drag && !drag.it && e.pointerId !== drag.id) drag.moved = true; // second finger: zoom, do not tap
    if (e.target !== stage.canvas || e.button || drag) return;
    if (shown) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, house: true };
      return;
    }
    const h = pick(e);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      hit: h,
      moved: false,
      before: state(),
    };
    if (h && !locked && stage.mode !== 'walk') {
      stage.lock(true);
      const it = P.furniture.find((i) => i.id === h.id);
      plane.constant = -h.y;
      drag.off = [it.x / 100 - h.p.x, it.z / 100 - h.p.z];
      drag.it = it;
      drag.y0 = it.y;
      drag.put = grab(it);
      stage.canvas.setPointerCapture(e.pointerId);
    }
  },
  true,
);
$('view').addEventListener(
  'pointermove',
  (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
    if (drag.house) return;
    if (stage.mode === 'walk') {
      stage.turn(e.clientX - drag.lx, e.clientY - drag.ly);
      drag.lx = e.clientX;
      drag.ly = e.clientY;
      return;
    }
    if (!drag.it || !drag.moved) return;
    aim(e);
    if (!ray.ray.intersectPlane(plane, hitV)) return;
    const it = drag.it;
    it.x = (hitV.x + drag.off[0]) * 100;
    it.z = (hitV.z + drag.off[1]) * 100;
    const s = sillSpot(it, room);
    if (s) Object.assign(it, s);
    else {
      if (ON_WALL.has(it.type)) hang(it, room);
      snap(it);
      if (sits(it)) settle(it, rest(it, active(), drag.y0));
    }
    drag.put();
    active().forEach((o) => place(o));
    sel = it.id;
    stage.mark(it, halfExtent(it));
  },
  true,
);
function roomUnder(e) {
  aim(e);
  const h = ray.intersectObjects(stage.house?.click || [], true)[0];
  let o = h?.object;
  while (o && !o.userData.room) o = o.parent;
  return o?.userData.room;
}
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (d.house) {
    if (!d.moved && e.type === 'pointerup') {
      const id = roomUnder(e);
      if (id) showRoom(id);
    }
  } else {
    stage.lock(false);
    if (d.it && d.moved) {
      commit(d.before);
      select(d.it.id);
    } else if (!d.moved) select(d.hit?.id ?? null);
  }
  if (later) {
    const [id, t] = later;
    later = null;
    if (id === project && !(d.it && d.moved)) fromOutside(t);
  }
}
addEventListener('pointerup', drop, true);
addEventListener('pointercancel', drop, true);
const GO = {
  w: 'fwd',
  ArrowUp: 'fwd',
  s: 'back',
  ArrowDown: 'back',
  a: 'left',
  ArrowLeft: 'left',
  d: 'right',
  ArrowRight: 'right',
};
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    e.shiftKey ? travel(redo, undo) : travel(undo, redo);
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (floorplan.on) {
    floorplan.keyBtn(e);
    return;
  }
  if (stage.mode === 'walk' && GO[e.key]) {
    stage.keys.add(GO[e.key]);
    e.preventDefault();
    return;
  }
  if (e.key === 'Escape' && !shown) {
    select(null);
    return;
  }
  if (locked || shown || !cur()) return;
  const n = e.shiftKey ? 10 : 1,
    mv = { ArrowUp: [0, -n], ArrowDown: [0, n], ArrowLeft: [-n, 0], ArrowRight: [n, 0] }[e.key];
  if (mv) {
    e.preventDefault();
    edit((i) => nudge(i, mv[0], mv[1]));
  } else if (e.key === 'r') $('rot-r').click();
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    remove();
  }
});
addEventListener('keyup', (e) => stage.keys.delete(GO[e.key]));
addEventListener('blur', () => stage.keys.clear());

// ---- House, levels, rooms. The address remembers what is open: #project/house, #project/<level>, #project/<room>, #project/remodel-<level> ----
const currentView = () => (floorplan.on ? `remodel-${floorplan.level}` : shown === 'all' ? 'house' : shown || roomId);
function remembering() {
  const h = `#${project}/${currentView()}`;
  if (location.hash !== h) history.replaceState(null, '', h);
  store.remember('last', h.slice(1));
}
const drawHouse = () =>
  stage.setHouse(shown, Object.fromEntries(ROOMS.map((r) => [r.id, P.furniture.filter((i) => i.room === r.id)])));
// Lists that change with the floor plan: level buttons, room list, room picker
function lists() {
  const s = [['all', 'Outside', 'Outside'], ...[...LEVELS].map((g) => [g.id, g.short, g.name])].map(([id, k, n]) => {
    const b = row('button', '', k);
    b.type = 'button';
    b.dataset.shown = id;
    b.ariaLabel = n;
    b.onclick = () => (floorplan.on ? remodel(id === 'all' ? LEVELS[0].id : id) : showHouse(id));
    return b;
  });
  $('levels').replaceChildren(...s);
  const upward = [],
    sel1 = [],
    sel2 = [];
  for (const g of LEVELS) {
    const da = ROOMS.filter((r) => r.f === g.id);
    if (!da.length) continue;
    const ul = row('ul', 'rooms');
    for (const r of da) {
      const li = row('li'),
        b = row('button'),
        n = P.furniture.filter((i) => i.room === r.id && !i.out).length;
      b.type = 'button';
      b.append(
        row('b', '', r.name),
        row('span', '', `${r.qm.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`),
        row('small', '', n ? `${n} items` : ''),
      );
      b.onclick = () => showRoom(r.id);
      li.append(b);
      ul.append(li);
    }
    upward.push(row('h2', '', g.name), ul);
    for (const l of [sel1, sel2]) {
      const q = document.createElement('optgroup');
      q.label = g.name;
      q.append(...da.map((r) => new Option(r.name, r.id)));
      l.push(q);
    }
  }
  $('rooms').replaceChildren(...upward);
  $('room').replaceChildren(...sel1);
  $('e-room').replaceChildren(...sel2);
  $('room').value = roomId;
  pressKeys();
}
const pressKeys = () => {
  for (const b of $('levels').children) {
    b.setAttribute('aria-pressed', b.dataset.shown === (floorplan.on ? floorplan.level : shown));
    if (b.dataset.shown === 'all') b.hidden = floorplan.on;
  }
};
function houseHints() {
  const l = hints();
  $('house-hint').textContent = !ROOMS.length
    ? 'No rooms yet. Tap “Floor plan” at the top and add the first one.'
    : 'Pick a level at the top and tap a room, or open one from the list.';
  $('house-hints').replaceChildren(
    ...(l.length
      ? [
          row('h2', '', 'Check'),
          (() => {
            const ul = row('ul', 'hints');
            ul.append(...l.slice(0, 30).map((h) => row('li', '', (h.room ? `${ROOM[h.room].name}: ` : '') + h.text)));
            return ul;
          })(),
        ]
      : []),
  );
}
function surface() {
  const g = floorplan.on,
    h = !!shown;
  document.body.classList.toggle('remodel', g);
  $('p-house').hidden = !h || g;
  $('roompicker').hidden = $('tabs').hidden = h || g;
  if (h || g) $('p-furniture').hidden = $('p-room').hidden = true;
  $('levels').hidden = !h && !g;
  $('display')
    .querySelectorAll('button')
    .forEach((b) => {
      if (b.id !== 'b-fit' && b.id !== 'b-pipes') b.hidden = g || (b.id === 'b-elec' && h);
    });
  document.querySelector('[data-mode=walk]').hidden = h || g;
  $('b-remodel').setAttribute('aria-pressed', g);
  if (g) for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', false);
  $('view').setAttribute(
    'aria-label',
    g ? 'Editable floor plan' : h ? '3D view of the house' : `3D view: ${ROOM[roomId].name}`,
  );
  pressKeys();
  pipes();
  $('b-pipes').hidden ||= g;
}
function showHouse(s) {
  if (floorplan.on) floorplan.result();
  sel = null;
  shown = s;
  if (stage.mode === 'walk' || (s === 'all' && stage.mode === 'plan')) stage.setMode('orbit');
  $('walkpad').hidden = true;
  drawHouse();
  surface();
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', b.dataset.mode === stage.mode);
  if (sun) drawSun();
  refresh();
}
function showRoom(id) {
  if (!ROOM[id]) return;
  const wasShown = shown || floorplan.on;
  if (floorplan.on) floorplan.result();
  if (!wasShown && id === roomId) return;
  shown = null;
  sel = null;
  if (id !== roomId) emptyScene();
  roomId = id;
  setActive(id);
  room = roomSize(id);
  stage.setHouse(null);
  stage.setRoom(id);
  sync();
  $('room').value = id;
  surface();
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', b.dataset.mode === stage.mode);
  if (wasShown || $('p-furniture').hidden === $('p-room').hidden) tab('furniture');
  stage.frame(bestSide());
  refresh();
}
// Open or close the floor plan editor
function remodel(f) {
  if (sun) {
    playStep(false);
    sun = null;
    drawSun();
  }
  if (stage.mode === 'walk') {
    stage.setMode('orbit');
    $('walkpad').hidden = true;
  }
  floorplan.show(f);
  lists();
  surface();
  floorplan.middle();
  refresh();
}
function endRemodel() {
  const f = floorplan.level;
  floorplan.result();
  if (!shown && ROOM[roomId]) {
    stage.setRoom(roomId);
    sync();
    surface();
    tab('furniture');
    refresh();
  } else showHouse(STOREY[f] ? f : 'all');
}
$('b-remodel').onclick = () =>
  floorplan.on ? endRemodel() : remodel(shown && shown !== 'all' ? shown : shown ? LEVELS[0].id : ROOM[roomId].f);
const openView = (h) => {
  if (h === 'house') showHouse('all');
  else if (STOREY[h]) showHouse(h);
  else if (ROOM[h]) showRoom(h);
  else if (h?.startsWith('remodel-') && STOREY[h.slice(8)]) {
    showHouse(h.slice(8));
    remodel(h.slice(8));
  } else return false;
  return true;
};
addEventListener('hashchange', async () => {
  const [p, o] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (p && p !== project) await openProject(p, o);
  else if (o !== currentView()) openView(o);
});
stage.onRoom(showRoom);
$('to-house').onclick = () => showHouse(ROOM[roomId].f);
$('room').onchange = (e) => showRoom(e.target.value);

// ---- Projects ----
function setTo(id, plan, where) {
  if (P) store.now();
  if (floorplan.on) floorplan.result();
  project = id;
  P = plan;
  undo = [];
  redo = [];
  sel = null;
  emptyScene();
  $('notice').hidden = true;
  roomId = P.rooms[0]?.id || '';
  changed();
  lists();
  shown = 'all';
  // A project with a single room opens that room right away
  if (roomId) stage.setRoom(roomId);
  if (!where || !openView(where)) {
    if (P.rooms.length === 1) showRoom(roomId);
    else showHouse('all');
  }
}
async function openProject(id, where) {
  let text = await store.load(id),
    missing = text == null;
  if (missing && store.isDemo(id)) text = await store.demo(id);
  if (text == null) return false;
  const { plan, errors } = store.checkText(text);
  if (!plan) {
    reportStatus(`The project “${id}” ${errors[0].text}`);
    return false;
  }
  setTo(id, plan, where);
  if (missing) store.backup(id, P, true);
  showErrors(errors, 'Something is wrong in the project file:');
  return true;
}
async function newProject(plan, where) {
  const id = store.freeId(plan.name, await store.list());
  setTo(id, plan, where);
  store.backup(id, P, true);
  setLocked(false, true);
  $('d-project').close();
  return id;
}
async function projectList() {
  const l = await store.list();
  $('d-list').replaceChildren(
    ...l.map((p) => {
      const li = row('li'),
        b = row('button', '', p.name);
      b.type = 'button';
      if (p.id === project) b.setAttribute('aria-current', 'true');
      b.onclick = async () => {
        $('d-project').close();
        if (p.id !== project) await openProject(p.id);
      };
      li.append(b);
      return li;
    }),
  );
}
const upward = (d) => {
  if (!d.open) d.showModal();
};
$('b-project').onclick = async () => {
  store.now();
  await projectList();
  upward($('d-project'));
};
$('d-savefile').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([writeProject(P)], { type: 'application/json' }));
  a.download = `${project}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('d-name').onclick = async () => {
  const n = prompt('Project name', P.name)?.trim().slice(0, 80);
  if (!n) return;
  const b = state();
  P.name = n;
  commit(b);
  store.now();
  await projectList();
};
$('d-duplicate').onclick = async () => {
  const p = structuredClone(P);
  p.name = `${p.name} (copy)`;
  await newProject(p, currentView());
};
$('d-away').onclick = async () => {
  if (!confirm(`Delete “${P.name}” for good?`)) return;
  await store.remove(project);
  const l = (await store.list()).filter((p) => p.id !== project);
  P = null;
  $('d-project').close();
  if (!l.length || !(await openProject(l[0].id))) await openProject('demo-house');
};
$('d-room').onclick = async () => {
  await newProject(emptyRoom());
  tab('room');
};
$('d-house').onclick = () => newProject(emptyHouse(), 'remodel-ground');
for (const b of document.querySelectorAll('[data-demo]'))
  b.onclick = async () => {
    const { plan } = store.checkText(await store.demo(b.dataset.demo));
    if (plan) await newProject(plan);
  };
$('d-openfile').onclick = () => $('d-file').click();
async function loadFile(d) {
  if (!d) return;
  if (d.size > 5e6) {
    reportStatus('This file is too large for a Hausplaner project.');
    return;
  }
  const { plan, errors } = store.checkText(await d.text());
  $('d-project').close();
  if (!plan || errors.some((f) => f.where === 'format')) {
    reportStatus(`This is not a Hausplaner project file: ${errorText(errors)}`);
    return;
  }
  await newProject(plan);
  showErrors(errors, 'Opened, but something is wrong in the file:');
}
$('d-file').onchange = async (e) => {
  await loadFile(e.target.files[0]);
  e.target.value = '';
};
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  loadFile(e.dataTransfer.files[0]);
});

// ---- Exchange with an AI ----
$('b-ai').onclick = () => {
  $('a-text').value = aiText(P);
  setActive(roomId);
  $('a-notice').textContent = '';
  $('a-file').textContent = store.server
    ? `Does your AI work in the project folder (for example Claude Code, Codex, Cursor or Gemini CLI)? Then just ask it. It edits projects/${project}.json, and you see the result here right away.`
    : 'Copy and paste works with any AI chat. If you download Hausplaner to your computer, an AI there can work directly in your project file.';
  upward($('d-ai'));
};
$('a-copytext').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('a-text').value);
    $('a-copytext').textContent = 'Copied';
  } catch {
    $('a-text').focus();
    $('a-text').select();
    document.execCommand('copy');
    $('a-copytext').textContent = 'Selected, please copy';
  }
  setTimeout(() => {
    $('a-copytext').textContent = 'Copy text';
  }, 2500);
};
$('a-apply').onclick = () => {
  const j = fromReply($('a-reply').value);
  if (!j) {
    $('a-notice').textContent =
      'There is no complete project file in it. Ask the AI for the whole JSON file in one code block.';
    return;
  }
  const { plan, errors } = readProject(j);
  if (errors.length) {
    $('a-notice').textContent = `Not applied. Give this list back to the AI:\n${errorText(errors)}`;
    return;
  }
  const b = state();
  P = plan;
  changed();
  redraw();
  commit(b);
  $('a-reply').value = '';
  const h = hints();
  $('a-notice').textContent = `Applied. “Undo” takes you back.${
    h.length
      ? `\nThe check reports:\n${h
          .slice(0, 12)
          .map((q) => `${q.room ? `${ROOM[q.room].name}: ` : ''}${q.text}`)
          .join('\n')}`
      : ' The check found no problems.'
  }`;
};
for (const d of document.querySelectorAll('dialog'))
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });

const remembered = store.remembered('viewonly');
setLocked(remembered ? remembered === '1' : matchMedia('(pointer:coarse)').matches);
await store.start();
stage.resize();
{
  const [p, o] = decodeURIComponent(location.hash.slice(1) || store.remembered('last') || 'demo-house/house').split(
    '/',
  );
  if (!(await openProject(p, o))) await openProject('demo-house', 'house');
}
$('loading').remove();
