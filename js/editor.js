// The floor plan editor: edit rooms, walls, doors, windows, stairs and roof from above. Drawing from drawing.js, changes from remodel.js
import { WALL_ITEMS, FLOORINGS, TILES, MEDIA } from './catalog.js';
import { STOREY, setPlan } from './plan.js';
import { levelSvg, frame } from './drawing.js';
import {
  addLevel,
  removeLevel,
  bounds,
  edgesOf,
  newRoom,
  newItem,
  newStairs,
  snapLines,
  roomOf,
  removeRoom,
  moveRoom,
  moveWall,
  setRoomSize,
  jogWall,
} from './remodel.js';

const NS = 'http://www.w3.org/2000/svg',
  r1 = (n) => Math.round(n * 10) / 10,
  fmt = (n) => r1(n).toLocaleString('en', { useGrouping: false });
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const DIRECTION = [
    ['top', 'up on the plan'],
    ['right', 'right on the plan'],
    ['bottom', 'down on the plan'],
    ['left', 'left on the plan'],
  ],
  SIDES = ['top', 'right', 'bottom', 'left'];

// host = area for the drawing, panel = side panel. applyChange(fn) runs fn(plan) as one step that can be undone
export function createFloorplan({ host, panel, plan, applyChange, showRoom, showLevel, hints }) {
  const svg = document.createElementNS(NS, 'svg'),
    picture = document.createElementNS(NS, 'g'),
    handles = document.createElementNS(NS, 'g');
  svg.append(picture, handles);
  svg.setAttribute('role', 'img');
  host.append(svg);
  let f = '',
    choice = null,
    vb = null,
    dragState = null,
    sample = null,
    on = false;
  const finger = new Map();
  const P = () => sample || plan();
  const side = (e) =>
    SIDES[
      [
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 0],
      ].findIndex((n) => n[0] === e.n[0] && n[1] === e.n[1])
    ];

  // Show the whole level between the bars at the top and bottom
  function middle() {
    const [a, b, c, d] = frame(f),
      w = host.clientWidth || 800,
      h = host.clientHeight || 600,
      box = host.getBoundingClientRect(),
      strip = (q) => host.parentElement.querySelector(q)?.getBoundingClientRect(),
      t = strip('.top'),
      u = strip('.bottom'),
      o = t ? t.bottom - box.top + 14 : 20,
      r = Math.max(80, (u ? u.top - box.top - 14 : h - 20) - o);
    const k = Math.max((c - a + 60) / w, (d - b) / r);
    vb = [(a + c) / 2 - (w * k) / 2, (b + d) / 2 - (o + r / 2) * k, k];
  }
  const pointAt = (e) => {
    const q = host.getBoundingClientRect();
    return [vb[0] + (e.clientX - q.left) * vb[2], vb[1] + (e.clientY - q.top) * vb[2]];
  };

  function draw() {
    if (!on) return;
    if (!STOREY[f]) f = P().levels[0].id;
    if (!vb) middle();
    const w = host.clientWidth,
      h = host.clientHeight;
    svg.setAttribute('viewBox', `${vb[0]} ${vb[1]} ${w * vb[2]} ${h * vb[2]}`);
    picture.innerHTML = levelSvg(P(), f, { below: true, neighbors: true });
    marksAt();
  }
  // Outline of the selection and handles on the walls
  function marksAt() {
    const k = vb[2],
      o = [];
    if (choice?.kind === 'room' && roomOf(P(), choice.id)) {
      const r = roomOf(P(), choice.id);
      o.push(
        `<path d="M${r.corners.map((q) => q.join(' ')).join('L')}Z" fill="#ff5a36" fill-opacity=".08" stroke="#ff5a36" stroke-width="${3 * k}" pointer-events="none"/>`,
      );
      for (const e of edgesOf(r.corners)) {
        const m = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2],
          q = e.d[0] ? [22, 8] : [8, 22],
          current = choice.wall === e.i;
        if (current)
          o.push(
            `<path d="M${e.a.join(' ')}L${e.b.join(' ')}" stroke="#ff5a36" stroke-width="${7 * k}" pointer-events="none"/>`,
          );
        o.push(
          `<g data-wall="${e.i}" style="cursor:${e.d[0] ? 'ns' : 'ew'}-resize"><path d="M${e.a.join(' ')}L${e.b.join(' ')}" stroke="transparent" stroke-width="${26 * k}"/><rect x="${m[0] - q[0] * k}" y="${m[1] - q[1] * k}" width="${2 * q[0] * k}" height="${2 * q[1] * k}" rx="${5 * k}" fill="${current ? '#ff5a36' : '#ffffff'}" stroke="#ff5a36" stroke-width="${2 * k}"/></g>`,
        );
        const t = [m[0] + e.n[0] * 26 * k, m[1] + e.n[1] * 26 * k];
        o.push(
          `<text x="${t[0]}" y="${t[1]}" font-size="${13 * k}" text-anchor="middle" dominant-baseline="middle" fill="#a8310f" font-weight="600" stroke="#fff" stroke-width="${3 * k}" paint-order="stroke" pointer-events="none">${fmt(e.len / 100)} m</text>`,
        );
      }
    }
    handles.innerHTML = o.join('');
    if (choice && choice.kind !== 'room')
      for (const e of picture.querySelectorAll(`[data-${choice.kind}="${CSS.escape(String(choice.id))}"]`)) {
        const b = e.getBBox(),
          q = document.createElementNS(NS, 'rect'),
          R = 5 * k;
        for (const [a, v] of Object.entries({
          x: b.x - R,
          y: b.y - R,
          width: b.width + 2 * R,
          height: b.height + 2 * R,
          fill: 'none',
          stroke: '#ff5a36',
          'stroke-width': 3 * k,
          'pointer-events': 'none',
        }))
          q.setAttribute(a, v);
        handles.append(q);
      }
  }

  // ---- Dragging ----
  const locked = () => document.body.classList.contains('locked');
  const snapTo = (v, lines) => {
    const T = 9 * vb[2];
    let b = Infinity;
    for (const l of lines) if (Math.abs(l - v) < Math.abs(b - v)) b = l;
    return Math.abs(b - v) <= T ? b : Math.round(v / 5) * 5;
  };
  svg.addEventListener('pointerdown', (e) => {
    finger.set(e.pointerId, [e.clientX, e.clientY]);
    svg.setPointerCapture(e.pointerId);
    if (finger.size === 2) {
      sample = null;
      if (dragState?.base) setPlan(plan());
      const [a, b] = [...finger.values()];
      dragState = {
        type: 'two',
        d: Math.hypot(a[0] - b[0], a[1] - b[1]),
        k: vb[2],
        m: pointAt({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }),
      };
      draw();
      return;
    }
    if (e.button || finger.size > 2) return;
    const t = e.target,
      w = t.closest('[data-wall]'),
      T = t.closest('[data-item]'),
      R = t.closest('[data-room]'),
      S = t.closest('[data-stair]'),
      N = t.closest('[data-neighbor]'),
      p0 = pointAt(e);
    dragState = { x: e.clientX, y: e.clientY, p0, vb: [...vb], type: 'map', hasMoved: false, target: null };
    // Furniture belongs to the room below it
    const M = t.closest('[data-furniture]'),
      room = R?.dataset.room || (M && plan().furniture.find((m) => m.id === M.dataset.furniture)?.room);
    if (w) dragState.target = { kind: 'room', id: choice.id, wall: +w.dataset.wall };
    else if (T) dragState.target = { kind: 'item', id: T.dataset.item };
    else if (S) dragState.target = { kind: 'stair', id: S.dataset.stair };
    else if (room) dragState.target = { kind: 'room', id: room };
    else if (N) dragState.target = { kind: 'neighbor', id: +N.dataset.neighbor };
    // Rooms, stairs and items can only be moved once they are selected. That way nothing slips while looking around
    if (
      !locked() &&
      dragState.target &&
      (w || (choice && choice.kind === dragState.target.kind && choice.id === dragState.target.id))
    ) {
      dragState.type = w ? 'wall' : dragState.target.kind;
      dragState.base = JSON.stringify(plan());
    }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!finger.has(e.pointerId)) return;
    finger.set(e.pointerId, [e.clientX, e.clientY]);
    if (!dragState) return;
    if (dragState.type === 'two') {
      if (finger.size < 2) return;
      const [a, b] = [...finger.values()],
        q = host.getBoundingClientRect(),
        k = clampTo((dragState.k * dragState.d) / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])));
      vb = [dragState.m[0] - ((a[0] + b[0]) / 2 - q.left) * k, dragState.m[1] - ((a[1] + b[1]) / 2 - q.top) * k, k];
      draw();
      return;
    }
    if (!dragState.hasMoved && Math.hypot(e.clientX - dragState.x, e.clientY - dragState.y) < 5) return;
    dragState.hasMoved = true;
    if (dragState.type === 'map') {
      vb = [
        dragState.vb[0] - (e.clientX - dragState.x) * vb[2],
        dragState.vb[1] - (e.clientY - dragState.y) * vb[2],
        vb[2],
      ];
      draw();
      return;
    }
    const p = JSON.parse(dragState.base),
      [x, z] = pointAt(e),
      dx = x - dragState.p0[0],
      dz = z - dragState.p0[1],
      id = dragState.target.id;
    let ok = true;
    if (dragState.type === 'room') {
      const b = bounds(roomOf(p, id).corners),
        one = (d, a) => {
          const l = snapLines(p, id, a),
            u = snapTo(b[a] + d, l) - b[a],
            o = snapTo(b[a + 2] + d, l) - b[a + 2];
          return Math.abs(u - d) <= Math.abs(o - d) ? u : o;
        };
      moveRoom(p, id, one(dx, 0), one(dz, 1));
    } else if (dragState.type === 'wall') {
      const k = edgesOf(roomOf(p, id).corners)[dragState.target.wall],
        a = k.n[0] ? 0 : 1,
        render = snapTo(k.a[a] + (a ? dz : dx), snapLines(p, id, a));
      ok = moveWall(p, id, dragState.target.wall, (render - k.a[a]) * k.n[a]);
    } else if (dragState.type === 'stair') {
      const t = p.stairs.find((q) => q.id === id),
        l = (a) => p.rooms.filter((r) => r.level === t.level).flatMap((r) => r.corners.map((q) => q[a])),
        one = (v, g, a) => {
          const u = snapTo(v, l(a)),
            o = snapTo(v + g, l(a)) - g;
          return Math.abs(u - v) <= Math.abs(o - v) ? u : o;
        };
      t.x = r1(one(t.x + dx, t.width, 0));
      t.z = r1(one(t.z + dz, t.length, 1));
    } else if (dragState.type === 'neighbor') {
      const t = p.neighbors[id];
      t.x = Math.round((t.x + dx) / 10) * 10;
      t.z = Math.round((t.z + dz) / 10) * 10;
    } else if (dragState.type === 'item') {
      const t = p.wall_items.find((q) => q.id === id),
        k = edgesOf(roomOf(p, t.room).corners)[t.wall],
        v = t.pos + dx * k.d[0] + dz * k.d[1],
        max = k.len - (t.width || 0);
      t.pos = Math.max(0, Math.min(max, Math.round(v)));
    }
    if (!ok) return;
    sample = p;
    setPlan(p);
    draw();
  });
  function apply(e) {
    if (!finger.delete(e.pointerId)) return;
    const d = dragState;
    if (d?.type === 'two') {
      if (!finger.size) dragState = null;
      return;
    }
    dragState = null;
    if (!d) return;
    if (d.hasMoved && sample) {
      const p = sample;
      sample = null;
      if (d.type === 'wall') choice = { kind: 'room', id: d.target.id };
      applyChange((q) => Object.assign(q, p));
      return;
    }
    sample = null;
    if (!d.hasMoved && e.type === 'pointerup') {
      choice = d.target;
      render();
    } else if (d.base) {
      setPlan(plan());
      draw();
    }
  }
  svg.addEventListener('pointerup', apply);
  svg.addEventListener('pointercancel', apply);
  svg.addEventListener('dblclick', (e) => {
    const r = e.target.closest('[data-room]');
    if (r) showRoom(r.dataset.room);
  });
  const clampTo = (k) => Math.max(0.15, Math.min(12, k));
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = pointAt(e),
        k = clampTo(vb[2] * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004));
      vb = [p[0] - ((p[0] - vb[0]) * k) / vb[2], p[1] - ((p[1] - vb[1]) * k) / vb[2], k];
      draw();
    },
    { passive: false },
  );

  // ---- Side panel ----
  const field = (name, value, lo, hi, fn) => {
    const l = el('label', '', name),
      i = el('input');
    i.inputMode = 'decimal';
    i.value = fmt(value);
    i.onchange = () => {
      const v = parseFloat(i.value.replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
      if (Number.isFinite(v)) fn(Math.min(hi, Math.max(lo, v)));
      render();
    };
    l.append(i);
    return l;
  };
  const text = (name, value, fn, max = 60) => {
    const l = el('label', '', name),
      i = el('input');
    i.value = value;
    i.maxLength = max;
    i.onchange = () => {
      if (i.value.trim()) fn(i.value.trim());
      render();
    };
    l.append(i);
    return l;
  };
  const selection = (name, value, list, fn) => {
    const l = el('label', '', name),
      s = el('select');
    s.append(...list.map(([v, t]) => new Option(t, v)));
    s.value = String(value);
    s.onchange = () => fn(s.value);
    l.append(s);
    return l;
  };
  const color = (name, value, fn) => {
    const l = el('label', '', name),
      i = el('input');
    i.type = 'color';
    i.value = value;
    i.onchange = () => fn(i.value);
    l.append(i);
    return l;
  };
  const hooks = (name, value, fn) => {
    const l = el('label', 'check'),
      i = el('input');
    i.type = 'checkbox';
    i.checked = value;
    i.onchange = () => fn(i.checked);
    l.append(i, name);
    return l;
  };
  const button = (name, fn, cls = '') => {
    const b = el('button', cls, name);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  const line = (cls, ...k) => {
    const d = el('div', cls);
    d.append(...k);
    return d;
  };
  const itemName = (w) => w.name || WALL_ITEMS[w.type].name;

  function roomPart(p, r) {
    const K = edgesOf(r.corners),
      b = bounds(r.corners),
      out = [el('h2', '', r.name)],
      A = (fn) => applyChange((q) => fn(roomOf(q, r.id), q));
    out.push(
      text('Name', r.name, (v) =>
        A((x) => {
          x.name = v;
        }),
      ),
    );
    if (K.length === 4)
      out.push(
        line(
          'grid2',
          field('Width', b[2] - b[0], 30, 5000, (v) => applyChange((q) => setRoomSize(q, r.id, v, b[3] - b[1]))),
          field('Length', b[3] - b[1], 30, 5000, (v) => applyChange((q) => setRoomSize(q, r.id, b[2] - b[0], v))),
        ),
      );
    out.push(
      line(
        'grid2',
        selection('Flooring', r.flooring, Object.entries(FLOORINGS), (v) =>
          A((x) => {
            x.flooring = v;
          }),
        ),
        color('Wall color', r.wall_color, (v) =>
          A((x) => {
            x.wall_color = v;
          }),
        ),
      ),
    );
    out.push(
      line(
        'grid2',
        selection('Wall tiles', r.tiles?.type || '', [['', 'None'], ...Object.entries(TILES)], (v) =>
          A((x) => {
            if (v) x.tiles = { ...x.tiles, type: v };
            else delete x.tiles;
          }),
        ),
        ...(r.tiles
          ? [
              field(
                'Tiles up to height',
                r.tiles.height || p.levels.find((g) => g.id === r.level).height,
                5,
                700,
                (v) =>
                  A((x) => {
                    x.tiles.height = v;
                  }),
              ),
            ]
          : []),
      ),
    );
    out.push(
      hooks('Outdoors (balcony, patio)', !!r.outdoor, (v) =>
        A((x) => {
          if (v) x.outdoor = true;
          else delete x.outdoor;
        }),
      ),
    );
    out.push(
      line(
        'acts more',
        button('Furnish room', () => showRoom(r.id)),
        button(
          'Delete room',
          () => {
            choice = null;
            applyChange((q) => removeRoom(q, r.id));
          },
          'warn',
        ),
      ),
    );
    const w = choice.wall;
    out.push(
      el('h2', '', 'Walls'),
      el(
        'p',
        '',
        'Tap a wall to move it or to put something in it. Left and right are as seen when you stand in the room facing the wall.',
      ),
    );
    out.push(
      selection(
        'Wall',
        w ?? '',
        [['', 'Please choose'], ...K.map((k) => [k.i, `Wall ${k.i}, ${side(k)}, ${fmt(k.len / 100)} m`])],
        (v) => {
          choice = { ...choice, wall: v === '' ? undefined : +v };
          render();
        },
      ),
    );
    if (w != null && K[w]) {
      out.push(
        selection(
          'Put in',
          '',
          [['', 'Door, window, outlet …'], ...Object.entries(WALL_ITEMS).map(([a, B]) => [a, B.name])],
          (v) => {
            if (v) {
              let id;
              applyChange((q) => {
                id = newItem(q, r.id, w, v).id;
              });
              choice = { kind: 'item', id };
              render();
            }
          },
        ),
      );
      out.push(
        line(
          'acts more',
          button('Offset half the wall', () => {
            choice = { kind: 'room', id: r.id };
            applyChange((q) => jogWall(q, r.id, w));
          }),
          color('Color of this wall', r.walls?.[w] || r.wall_color, (v) =>
            A((x) => {
              x.walls = { ...x.walls, [w]: v };
            }),
          ),
        ),
      );
    }
    const da = p.wall_items.filter((q) => q.room === r.id);
    if (da.length) {
      const ul = el('ul', 'list');
      for (const q of da) {
        const li = el('li'),
          k = button('', () => {
            choice = { kind: 'item', id: q.id };
            render();
          });
        k.append(el('b', '', itemName(q)), el('span', '', `Wall ${q.wall}, at ${fmt(q.pos)} cm`));
        li.append(k);
        ul.append(li);
      }
      out.push(ul);
    }
    return out;
  }
  function itemPart(p, w) {
    const B = WALL_ITEMS[w.type],
      len = edgesOf(roomOf(p, w.room).corners)[w.wall].len,
      A = (fn) => applyChange((q) => fn(q.wall_items.find((x) => x.id === w.id))),
      S = (k) => (v) =>
        A((x) => {
          x[k] = v;
          if (B.opening) {
            x.width = Math.min(x.width, len);
            x.pos = r1(Math.max(0, Math.min(len - x.width, x.pos)));
          }
        }),
      z = [];
    const out = [
      el('h2', '', itemName(w)),
      el('p', '', `${roomOf(p, w.room).name}, wall ${w.wall}, ${fmt(len)} cm long`),
      selection(
        'Type',
        w.type,
        Object.entries(WALL_ITEMS)
          .filter(([, x]) => !!x.opening === !!B.opening)
          .map(([a, x]) => [a, x.name]),
        (v) =>
          applyChange((q) => {
            const i = q.wall_items.findIndex((x) => x.id === w.id),
              n = newItem(q, w.room, w.wall, v);
            q.wall_items.pop();
            Object.assign(n, { id: w.id, pos: w.pos });
            if (n.width) n.pos = Math.max(0, Math.min(len - n.width, n.pos));
            q.wall_items[i] = n;
          }),
      ),
    ];
    z.push(field(B.opening ? 'Distance from left' : 'Center from left', w.pos, 0, len, S('pos')));
    if (B.opening)
      z.push(
        field('Distance from right', len - w.pos - w.width, 0, len, (v) =>
          A((x) => {
            x.pos = r1(Math.max(0, len - x.width - v));
          }),
        ),
        field('Width', w.width, 20, 1500, S('width')),
        field('Height', w.height, 10, 600, S('height')),
      );
    z.push(field('Bottom edge above floor', w.bottom, 0, 600, S('bottom')));
    if (w.top != null) z.push(field('Top edge', w.top, 0, 600, S('top')));
    if (B.count) z.push(field('Count', w.count, 1, 6, (v) => S('count')(Math.round(v))));
    if (B.medium)
      z.push(
        selection(
          'Type of pipe',
          w.medium,
          Object.entries(MEDIA).map(([k, m]) => [k, m[0]]),
          S('medium'),
        ),
      );
    if (B.panes)
      z.push(
        selection(
          'Panes',
          w.panes,
          [
            [1, 'One'],
            [2, 'Two'],
          ],
          (v) => S('panes')(+v),
        ),
      );
    if (B.hinge)
      z.push(
        selection(
          'Hinge',
          w.hinge,
          [
            ['left', 'Left'],
            ['right', 'Right'],
          ],
          S('hinge'),
        ),
      );
    if (B.opens)
      z.push(
        selection(
          'Opens',
          w.opens,
          [
            ['inside', 'Into this room'],
            ['outside', 'To the other side'],
          ],
          S('opens'),
        ),
      );
    out.push(
      line('grid2', ...z),
      line(
        'acts more',
        button('To the room', () => {
          choice = { kind: 'room', id: w.room, wall: w.wall };
          render();
        }),
        button(
          'Delete',
          () => {
            choice = { kind: 'room', id: w.room };
            applyChange((q) => {
              q.wall_items = q.wall_items.filter((x) => x.id !== w.id);
            });
          },
          'warn',
        ),
      ),
    );
    return out;
  }
  function stairPart(p, t) {
    const A = (fn) => applyChange((q) => fn(q.stairs.find((x) => x.id === t.id))),
      S = (k) => (v) =>
        A((x) => {
          x[k] = v;
        }),
      g = p.levels.findIndex((q) => q.id === t.level);
    return [
      el('h2', '', 'Stairs'),
      el('p', '', `From ${p.levels[g].name} to ${p.levels[g + 1]?.name || 'top'}`),
      line(
        'grid2',
        selection(
          'Shape',
          t.type,
          [
            ['straight', 'Straight'],
            ['u', 'Two flights with landing'],
          ],
          (v) =>
            A((x) => {
              x.type = v;
              if (v === 'u') {
                x.turn ||= 'left';
                x.width = Math.max(x.width, 200);
                x.length = Math.min(x.length, 260);
              } else {
                delete x.turn;
              }
            }),
        ),
        selection('Leads up toward', t.direction, DIRECTION, (v) =>
          A((x) => {
            if (/left|right/.test(v) !== /left|right/.test(x.direction)) [x.width, x.length] = [x.length, x.width];
            x.direction = v;
          }),
        ),
        ...(t.type === 'u'
          ? [
              selection(
                'Turns',
                t.turn || 'left',
                [
                  ['left', 'Left'],
                  ['right', 'Right'],
                ],
                S('turn'),
              ),
            ]
          : []),
        field('Width on the plan', t.width, 50, 1000, S('width')),
        field('Length on the plan', t.length, 50, 1000, S('length')),
        field('Steps', t.steps || Math.round((p.levels[g].height + p.levels[g].slab) / 18), 3, 40, (v) =>
          S('steps')(Math.round(v)),
        ),
      ),
      button(
        'Delete stairs',
        () => {
          choice = null;
          applyChange((q) => {
            q.stairs = q.stairs.filter((x) => x.id !== t.id);
          });
        },
        'wide warn',
      ),
    ];
  }
  function neighborPart(p, i) {
    const t = p.neighbors[i],
      S = (k) => (v) =>
        applyChange((q) => {
          q.neighbors[i][k] = v;
        });
    return [
      el('h2', '', 'Neighboring house'),
      el('p', '', 'It casts shadows when you follow the sun.'),
      line(
        'grid2',
        field('Width on the plan', t.width, 50, 10000, S('width')),
        field('Length on the plan', t.length, 50, 10000, S('length')),
        field('Eaves height', t.eaves, 50, 10000, S('eaves')),
        field('Ridge height', t.ridge_height, 50, 10000, S('ridge_height')),
        selection(
          'Ridge runs',
          t.ridge,
          [
            ['x', 'Across the plan'],
            ['z', 'Along the plan'],
          ],
          S('ridge'),
        ),
      ),
      button(
        'Delete neighboring house',
        () => {
          choice = null;
          applyChange((q) => {
            q.neighbors.splice(i, 1);
          });
        },
        'wide warn',
      ),
    ];
  }
  function housePart(p) {
    const g = p.levels.find((q) => q.id === f) || p.levels[0],
      i = p.levels.indexOf(g),
      d = p.roof,
      S = (k) => (v) =>
        applyChange((q) => {
          q[k] = v;
        }),
      D = (k) => (v) =>
        applyChange((q) => {
          q.roof[k] = v;
        }),
      G = (k) => (v) =>
        applyChange((q) => {
          q.levels[i][k] = v;
        });
    const out = [
      el('h2', '', 'Edit floor plan'),
      el(
        'p',
        '',
        'Tap a room, a door or the stairs. Drag what is selected, and drag walls by the white handles. Sizes are in centimeters, rooms by their inner dimensions.',
      ),
    ];
    out.push(
      line(
        'acts more',
        button('Add room', () => {
          let id;
          applyChange((q) => {
            id = newRoom(q, g.id).id;
          });
          choice = { kind: 'room', id };
          middle();
          render();
        }),
        ...(p.levels[i + 1]
          ? [
              button('Add stairs', () => {
                let id;
                applyChange((q) => {
                  id = newStairs(q, g.id).id;
                });
                choice = { kind: 'stair', id };
                render();
              }),
            ]
          : []),
        button('Neighboring house', () => {
          applyChange((q) => {
            const [, , x1, z0] = frame(g.id);
            q.neighbors.push({
              x: Math.round(x1 + 400),
              z: Math.round(z0 - 900),
              width: 900,
              length: 900,
              eaves: 600,
              ridge_height: 900,
              ridge: 'x',
            });
          });
          choice = { kind: 'neighbor', id: plan().neighbors.length - 1 };
          middle();
          render();
        }),
      ),
    );
    out.push(
      el('h2', '', 'Level'),
      line(
        'grid2',
        text('Name', g.name, G('name'), 40),
        text('Short name', g.short, G('short'), 4),
        field('Ceiling height', g.height, 150, 700, G('height')),
        field('Slab above', g.slab, 5, 100, G('slab')),
      ),
    );
    out.push(
      line(
        'acts more',
        button('Add level on top', () => {
          if (p.levels.length > 7) return;
          let id;
          applyChange((q) => {
            id = addLevel(q);
          });
          choice = null;
          showLevel(id);
        }),
        ...(p.levels.length > 1
          ? [
              button(
                'Delete level',
                () => {
                  const z = p.levels[i - 1] || p.levels[i + 1];
                  if (!confirm(`Delete “${g.name}” with all rooms and furniture?`)) return;
                  choice = null;
                  f = z.id;
                  applyChange((q) => removeLevel(q, g.id));
                  showLevel(z.id);
                },
                'warn',
              ),
            ]
          : []),
      ),
    );
    out.push(
      el('h2', '', 'Roof'),
      line(
        'grid2',
        selection(
          'Shape',
          d.type,
          [
            ['flat', 'Flat roof'],
            ['gable', 'Gable roof'],
            ['shed', 'Shed roof'],
            ['none', 'None'],
          ],
          D('type'),
        ),
        ...(/gable|shed/.test(d.type)
          ? [
              selection(
                d.type === 'shed' ? 'Edges run' : 'Ridge runs',
                d.ridge,
                [
                  ['x', 'Across the plan'],
                  ['z', 'Along the plan'],
                ],
                D('ridge'),
              ),
              field('Pitch in degrees', d.pitch, 1, 70, D('pitch')),
            ]
          : []),
        ...(d.type !== 'none'
          ? [field('Overhang', d.overhang, 0, 200, D('overhang')), color('Roof color', d.color, D('color'))]
          : []),
        ...(d.habitable && /gable|shed/.test(d.type) ? [field('Knee wall', d.knee_wall, 0, 400, D('knee_wall'))] : []),
      ),
    );
    if (/gable|shed/.test(d.type)) out.push(hooks('Top level sits under the slope', d.habitable, D('habitable')));
    if (d.type === 'shed') out.push(hooks('Slope the other way', !!d.flip, D('flip')));
    out.push(
      el('h2', '', 'House and location'),
      line(
        'grid2',
        field('Outer wall thickness', p.outer_wall, 5, 80, S('outer_wall')),
        color('Facade', p.facade, S('facade')),
        field('Top of the plan faces (degrees, 0 = north, 90 = east)', p.north, 0, 359, S('north')),
        field('Latitude', p.location.lat, -66, 66, (v) =>
          applyChange((q) => {
            q.location.lat = v;
          }),
        ),
        field('Longitude', p.location.lon, -180, 180, (v) =>
          applyChange((q) => {
            q.location.lon = v;
          }),
        ),
      ),
      el('p', '', 'Compass direction and location only matter for the sun. A rough value is enough.'),
    );
    return out;
  }
  function render() {
    if (!on) return;
    const p = plan();
    if (
      choice &&
      !(choice.kind === 'room'
        ? roomOf(p, choice.id)
        : choice.kind === 'item'
          ? p.wall_items.some((w) => w.id === choice.id)
          : choice.kind === 'stair'
            ? p.stairs.some((t) => t.id === choice.id)
            : p.neighbors[choice.id])
    )
      choice = null;
    draw();
    const backLink = choice
      ? [
          button(
            '‹ Floor plan',
            () => {
              choice = null;
              render();
            },
            'back-link',
          ),
        ]
      : [];
    const t = !choice
      ? housePart(p)
      : choice.kind === 'room'
        ? roomPart(p, roomOf(p, choice.id))
        : choice.kind === 'item'
          ? itemPart(
              p,
              p.wall_items.find((w) => w.id === choice.id),
            )
          : choice.kind === 'stair'
            ? stairPart(
                p,
                p.stairs.find((x) => x.id === choice.id),
              )
            : neighborPart(p, choice.id);
    const h = hints(),
      ul = el('ul', 'hints');
    for (const q of h.slice(0, 12)) ul.append(el('li', '', q));
    const n = el('p', 'only-locked', '“View only” is on. To make changes, tap “Edit” at the top.');
    panel.replaceChildren(...backLink, n, ...(h.length ? [ul] : []), ...t);
    if (locked()) for (const e of panel.querySelectorAll('input,select,.acts button,.wide')) e.disabled = true;
  }

  new ResizeObserver(() => {
    if (on) draw();
  }).observe(host);
  return {
    show(level, fitting = true) {
      on = true;
      host.hidden = panel.hidden = false;
      if (level !== f) {
        choice = null;
        vb = null;
      }
      f = level;
      if (fitting || !vb) middle();
      render();
    },
    result() {
      on = false;
      choice = null;
      sample = null;
      dragState = null;
      host.hidden = panel.hidden = true;
    },
    render,
    middle() {
      middle();
      draw();
    },
    get on() {
      return on;
    },
    get level() {
      return f;
    },
    selectItem(w) {
      choice = w;
      render();
    },
    keyBtn(e) {
      if (e.key === 'Escape') {
        choice = null;
        render();
        return true;
      }
      return false;
    },
  };
}
