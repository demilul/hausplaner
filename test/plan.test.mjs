import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { report } from '../js/report.js';
import { readProject, writeProject } from '../js/format.js';
import { WALL_ITEMS, EXTRAS, CATALOG } from '../js/catalog.js';
import { fromReply, aiText } from '../js/ai.js';
import { ROOM, STAIRS, geo, planErrors, setPlan, wallRects } from '../js/plan.js';
import { checkProject } from '../js/review.js';
import { direction, sunPosition, sunTimes } from '../js/sun.js';
import {
  addLevel,
  removeLevel,
  edgesOf,
  emptyRoom,
  emptyHouse,
  newItem,
  roomOf,
  moveWall,
  setRoomSize,
  jogWall,
} from '../js/remodel.js';
import { svgFile } from '../js/drawing.js';
import { schema } from '../tools/schema.mjs';

const file = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8'),
  demo = (n) => readProject(JSON.parse(file(`demo/${n}.json`)));

test('Demos have no errors, no hints and are in standard form', () => {
  for (const n of ['house', 'room']) {
    const { plan, errors } = demo(n);
    assert.deepEqual(errors, []);
    assert.deepEqual(checkProject(plan), []);
    assert.equal(writeProject(plan), file(`demo/${n}.json`));
  }
});
test('Templates have no errors', () => {
  for (const p of [emptyRoom(), emptyHouse()]) {
    assert.deepEqual(readProject(JSON.parse(writeProject(p))).errors, []);
    assert.deepEqual(checkProject(p), []);
  }
});

test('Typos and wrong values are named', () => {
  const j = JSON.parse(file('demo/room.json'));
  j.furniture[0].heigth = 5;
  j.furniture[1].type = 'airplane';
  j.furniture[2].room = 'nowhere';
  j.wall_items[0].wall = 9;
  j.wall_items[1].width = 'wide';
  j.rooms[0].florring = 'oak';
  const { plan, errors } = readProject(j),
    t = errors.map((f) => `${f.where} ${f.text}`).join('\n');
  for (const s of [
    'furniture[0].heigth',
    'airplane',
    'nowhere',
    'wall_items[0].wall',
    'wall_items[1].width',
    'rooms[0].florring',
  ])
    assert.ok(t.includes(s), s);
  assert.equal(plan.furniture[1].type, 'box');
});
test('Foreign files never cause a crash', () => {
  for (const x of [
    null,
    5,
    [],
    {},
    {
      format: 'hausplaner/1',
      rooms: [
        null,
        {
          corners: [
            [0, 0],
            [5, 5],
            [1, 2],
            [3, 4],
          ],
        },
      ],
      furniture: [{ __proto__: null, room: 'a' }],
    },
    JSON.parse('{"furniture":[{"__proto__":{"x":1}}]}'),
  ]) {
    const { plan } = readProject(x);
    checkProject(plan);
    report(plan);
  }
  assert.equal({}.x, undefined);
});

test('A door counts in both rooms, on the correct side', () => {
  setPlan(emptyHouse());
  const a = geo('living').edges[1].cutouts[0],
    b = geo('hall').edges[3].cutouts[0];
  assert.equal(a.id, b.id);
  assert.ok(a.primary && !b.primary);
  assert.equal(Math.round((a.u0 + b.u1) * 100), 420);
  assert.equal(geo('living').edges[1].to, 'hall');
  assert.equal(geo('living').edges[0].to, '');
  assert.equal(Math.round(geo('living').edges[1].t * 100), 12);
});
test('Outer walls enclose the house', () => {
  const p = emptyHouse();
  setPlan(p);
  const w = wallRects('ground', 2.5),
    x = w.flatMap((q) => [q.x0, q.x1]),
    z = w.flatMap((q) => [q.z0, q.z1]);
  assert.deepEqual([Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)], [0, 8.64, 0, 4.92]);
});
test('Overlaps and oversized openings are found', () => {
  const p = emptyHouse();
  roomOf(p, 'hall').corners = roomOf(p, 'hall').corners.map(([x, z]) => [x - 50, z]);
  setPlan(p);
  assert.ok(planErrors().some((f) => /overlap/.test(f.text)));
  const q = emptyHouse();
  q.wall_items[0].width = 900;
  setPlan(q);
  assert.ok(planErrors().some((f) => /extends past the wall/.test(f.text)));
});
test('A sloped ceiling limits furniture and walls', () => {
  const { plan } = demo('house');
  setPlan(plan);
  const G = geo('bedroom');
  assert.ok(Math.abs(G.height(1, G.L) - 1.2) < 1e-6 && Math.abs(G.height(1, 0) - 2.55) < 1e-6);
  plan.furniture.push({
    id: 'x',
    room: 'bedroom',
    type: 'wardrobe',
    name: 'Wardrobe',
    w: 100,
    d: 60,
    h: 200,
    x: 400,
    z: 318,
    y: 0,
    r: 180,
    c: '#ffffff',
  });
  assert.ok(checkProject(plan).some((h) => h.furniture === 'x' && /sloped ceiling/.test(h.text)));
});

test('Moving a wall leaves furniture, doors and windows where they are in the house', () => {
  const p = emptyHouse();
  p.furniture.push({ id: 'm', room: 'living', x: 200, z: 100 });
  assert.ok(moveWall(p, 'living', 3, 50));
  assert.equal(p.furniture[0].x, 150);
  assert.equal(p.wall_items[0].pos, 130);
  assert.equal(roomOf(p, 'living').corners[0][0], 86);
  assert.equal(moveWall(p, 'living', 3, 5000), false);
  setRoomSize(p, 'living', 300, 420);
  assert.equal(edgesOf(roomOf(p, 'living').corners)[0].len, 300);
});
test('Offsetting a wall makes an L-shape, moving it back makes a rectangle again', () => {
  const p = emptyRoom();
  newItem(p, 'my-room', 0, 'outlet');
  assert.ok(jogWall(p, 'my-room', 0));
  const e = roomOf(p, 'my-room').corners;
  assert.equal(e.length, 6);
  assert.deepEqual(readProject(JSON.parse(writeProject(p))).errors, []);
  const K = edgesOf(e),
    i = K.findIndex((k) => k.a[1] === 60 && k.b[1] === 60);
  assert.ok(moveWall(p, 'my-room', i, -60));
  assert.equal(roomOf(p, 'my-room').corners.length, 4);
  assert.equal(p.wall_items.length, 3);
});
test('Levels can be added and removed', () => {
  const p = emptyHouse(),
    id = addLevel(p);
  assert.equal(p.rooms.filter((r) => r.level === id).length, 2);
  addLevel(p);
  assert.equal(new Set(p.levels.map((g) => g.name)).size, 3);
  assert.ok(removeLevel(p, id));
  assert.equal(p.levels.length, 2);
  assert.deepEqual(readProject(JSON.parse(writeProject(p))).errors, []);
});
test('Stairs cut a hole above and count in both rooms', () => {
  const { plan } = demo('house');
  setPlan(plan);
  assert.equal(STAIRS.length, 1);
  assert.equal(geo('hall').stairsUp.length, 1);
  assert.equal(geo('landing').cutouts.length, 1);
  assert.equal(ROOM.landing.f, 'attic');
});

test('Sun: highest point, direction and window side', () => {
  const s = sunPosition(Date.UTC(2026, 5, 21, 11, 22), { lat: 51, lon: 10 });
  assert.ok(Math.abs(s.h - 62.4) < 0.3 && Math.abs(s.az - 180) < 1.5);
  const { plan } = demo('house');
  setPlan(plan);
  const d = direction(s);
  assert.ok(d[2] > 0.4 && Math.abs(d[0]) < 0.02);
  assert.ok(sunTimes(geo('living'), '2026-12-21').length >= 1);
  assert.ok(sunTimes(geo('toilet'), '2026-12-21').length === 0);
});
test('Drawing and report name everything and escape foreign text', () => {
  const { plan } = demo('house');
  plan.name = '<script>alert(1)</script>';
  plan.rooms[0].name = '"><img src=x>';
  setPlan(plan);
  const s = svgFile(plan, 'ground');
  assert.ok(!s.includes('<script') && !s.includes('<img'));
  assert.ok(s.includes('Living and dining'));
  const b = report(plan);
  for (const r of plan.rooms) assert.ok(b.includes(`(id ${r.id})`));
  assert.ok(b.includes('living-dining-table'));
});
test('AI exchange: the text contains rules and file, the reply is found', () => {
  const { plan } = demo('room'),
    t = aiText(plan);
  for (const a of [...Object.keys(CATALOG), ...Object.keys(WALL_ITEMS)]) assert.ok(t.includes(a), a);
  const j = fromReply(`Sure!\n\`\`\`json\n${writeProject(plan)}\n\`\`\`\nDone {like this}.`);
  assert.deepEqual(readProject(j).errors, []);
  assert.equal(fromReply('nothing'), null);
  assert.equal(fromReply(writeProject(plan)).name, plan.name);
});
test('Schema is up to date and knows all extra fields', () => {
  assert.equal(file('schema/project.schema.json'), `${JSON.stringify(schema(), null, 2)}\n`, 'run npm run schema');
  for (const k of Object.keys(EXTRAS)) assert.ok(schema().properties.furniture.items.properties[k], k);
});
test('Every kind of furniture has a builder', () => {
  const code = ['furniture', 'extras', 'classics', 'fixtures', 'plants'].map((n) => file(`js/${n}.js`)).join('\n');
  for (const a of Object.keys(CATALOG)) assert.ok(new RegExp(`\\b${a}\\b`).test(code), a);
});
test('The examples in AGENTS.md are correct', () => {
  const [a, b] = [...file('AGENTS.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  a.furniture.push(b);
  const { plan, errors } = readProject(a);
  assert.deepEqual(errors, []);
  assert.deepEqual(checkProject(plan), []);
  for (const k of ['Project', 'levels', 'rooms', 'wall_items', 'stairs', 'roof', 'neighbors', 'furniture'])
    assert.ok(file('AGENTS.md').includes(k), k);
});
