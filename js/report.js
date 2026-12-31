// Describes a project in words and numbers, so that an AI (or a person) understands it without a picture. Sizes in cm
import { WALL_ITEMS, FLOORINGS } from './catalog.js';
import { LEVELS, ROOMS, ROOM, STAIRS, geo, house, wallDirection, compassName } from './plan.js';
import { bodies, halfExtent } from './checks.js';
import { checkProject } from './review.js';

const z = (m) => String(Math.round(m * 1000) / 10),
  c = (n) => String(Math.round(n * 10) / 10);
const SIDE_NAMES = { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' };
export function report(p, only = null) {
  const hints = checkProject(p),
    l = [
      `# ${p.name}`,
      '',
      `All sizes in cm. Plan from above: x to the right, z down. The top of the plan faces ${compassName(house.north)} (${p.north}°).`,
      `Roof: ${p.roof.type}${p.roof.type === 'gable' || p.roof.type === 'shed' ? `, ${p.roof.pitch}° pitch, ridge along ${p.roof.ridge}${p.roof.habitable ? `, habitable with a ${p.roof.knee_wall} cm knee wall` : ''}` : ''}.`,
    ];
  if (p.note) l.push('', `Note: ${p.note}`);
  for (const s of LEVELS) {
    const da = ROOMS.filter((r) => r.f === s.id && (!only || r.id === only));
    if (!da.length) continue;
    l.push('', `## ${s.name} (id ${s.id}), ceiling height ${z(s.h)}`);
    for (const t of STAIRS)
      if (t.f === s.id && !only)
        l.push(
          `Stairs ${t.id} (${t.type}, first step toward the ${t.direction}) from here to ${t.to}: x ${c(t.x)} to ${c(t.x + t.width)}, z ${c(t.z)} to ${c(t.z + t.length)} in the house.`,
        );
    for (const r of da) {
      const G = geo(r.id);
      l.push(
        '',
        `### ${r.name} (id ${r.id})${r.outdoor ? ', outdoors' : ''}`,
        `${z(G.W)} wide × ${z(G.L)} long, ${r.qm.toFixed(1)} m², flooring ${FLOORINGS[r.flooring]}. Origin in the house: x ${z(G.ox)}, z ${z(G.oz)}.`,
      );
      if (!G.isRect) l.push(`Corners in the room: ${G.poly.map(([x, y]) => `(${z(x)}|${z(y)})`).join(' ')}`);
      if (G.slopeAt)
        l.push(
          `Sloped ceiling: height at the corners ${G.poly.map(([x, y]) => z(G.height(x, y))).join(', ')}, at most ${z(G.H)}.`,
        );
      for (const [where, t] of [
        ['up', G.stairsUp],
        ['from below', G.stairsDown],
      ])
        for (const q of t)
          l.push(
            `Stairs ${where}: takes up x ${z(Math.max(0, q.x0 - G.ox))} to ${z(Math.min(G.W, q.x1 - G.ox))}, z ${z(Math.max(0, q.z0 - G.oz))} to ${z(Math.min(G.L, q.z1 - G.oz))}.`,
          );
      l.push('Walls:');
      for (const e of G.edges) {
        const parts = [
          ...e.cutouts.map((h) => [
            h.u0,
            `${WALL_ITEMS[h.type].name} from ${z(h.u0)} to ${z(h.u1)}, height ${z(h.y0)} to ${z(h.y1)}${h.inside && !/passage|sliding_door|fixed/.test(h.type) ? ', opens into this room' : ''} (${h.id})`,
          ]),
          ...e.sockets.map((d) => [
            d.u,
            `${WALL_ITEMS[d.k].name}${d.num > 1 ? ` ×${d.num}` : ''} at ${z(d.u)}, height ${z(d.y)} (${d.w.id})`,
          ]),
          ...e.pipes.map((q) => [q.u, `Pipe ${q.medium} at ${z(q.u)}, from ${z(q.y0)} to ${z(q.y1)} (${q.w.id})`]),
        ]
          .sort((a, b) => a[0] - b[0])
          .map((q) => q[1]);
        l.push(
          `- Wall ${e.i} (${SIDE_NAMES[e.r]}, ${wallDirection(e.r)}), ${z(e.len)} long, ${e.open ? `open to ${ROOM[e.to]?.name}` : e.to && e.to !== r.id ? `behind it ${ROOM[e.to].name}` : e.own ? 'freestanding in the room' : 'outer wall'}${parts.length ? `: ${parts.join('; ')}` : ''}`,
        );
      }
      const m = p.furniture.filter((i) => i.room === r.id);
      if (!m.length) {
        l.push('No furniture yet.');
        continue;
      }
      l.push('Furniture (space taken up in the room):');
      for (const i of m) {
        if (i.out) {
          l.push(`- ${i.name} (id ${i.id}, ${i.type}): set aside`);
          continue;
        }
        const parts = bodies(i).map((b) => {
          const h = halfExtent(b);
          return `x ${c(b.x - h.x * 100)} to ${c(b.x + h.x * 100)}, z ${c(b.z - h.z * 100)} to ${c(b.z + h.z * 100)}`;
        });
        l.push(
          `- ${i.name} (id ${i.id}, ${i.type}): ${parts.join(' and ')}, height ${c(i.y || 0)} to ${c((i.y || 0) + i.h)}, rotation ${c(i.r)}`,
        );
      }
    }
  }
  const h = hints.filter((q) => !only || q.room === only);
  l.push(
    '',
    '## Hints',
    ...(h.length ? h.map((q) => `- ${q.room ? `${ROOM[q.room].name}: ` : ''}${q.text}`) : ['None.']),
  );
  return `${l.join('\n')}\n`;
}
