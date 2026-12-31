// Draws a level as SVG from above, in cm. Used by the floor plan editor and tools/floorplan.mjs. Expects setPlan(p) to have run
import { LEVELS, NEIGHBORS, ROOMS, STOREY, STAIRS, geo, house, boundingRect, wallRects } from './plan.js';
import { bodies } from './checks.js';
import { freePosition } from './middle.js';

const n = (m) => Math.round(m * 1000) / 10,
  esc = (t) =>
    String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (v, k = 1) => v.toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k }),
  pathOf = (l) => `M${l.map(([x, z]) => `${n(x)} ${n(z)}`).join('L')}Z`;
export const FLOOR_COLOR = {
  open: '#ffffff',
  oak: '#f3e4cd',
  'oak-light': '#f7ecda',
  walnut: '#e6d0bd',
  carpet: '#e6e8ec',
  tile: '#eef0f0',
  'tile-wood': '#eadccb',
  'tile-dark': '#d5d6d9',
  'tile-gray': '#e2e3e2',
  pavers: '#e3e2dd',
};

// Rectangle around everything on the level: [x0, z0, x1, z1] in cm
export function frame(f) {
  const da = ROOMS.filter((r) => r.f === f).map((r) =>
      boundingRect(r.poly).map((v, i) => v + (r.outdoor ? 0 : i < 2 ? -house.T : house.T)),
    ),
    t = STAIRS.filter((q) => q.f === f || q.to === f).map((q) => [q.x0, q.z0, q.x1, q.z1]),
    l = [...da, ...t];
  if (!l.length) return [0, 0, 600, 600];
  return [
    Math.min(...l.map((q) => q[0])),
    Math.min(...l.map((q) => q[1])),
    Math.max(...l.map((q) => q[2])),
    Math.max(...l.map((q) => q[3])),
  ].map(n);
}

export function levelSvg(
  p,
  f,
  { furniture = true, names = true, sizes = true, below = false, neighbors = false } = {},
) {
  const s = STOREY[f],
    o = [],
    da = ROOMS.filter((r) => r.f === f);
  if (neighbors)
    for (const [i, q] of NEIGHBORS.entries())
      o.push(
        `<rect data-neighbor="${i}" x="${n(q.x0)}" y="${n(q.z0)}" width="${n(q.x1 - q.x0)}" height="${n(q.z1 - q.z0)}" fill="#c7cde0" fill-opacity=".5" stroke="#8b93b3" stroke-width="3"/>`,
      );
  if (below && LEVELS[s.i - 1])
    for (const r of ROOMS)
      if (r.f === LEVELS[s.i - 1].id)
        o.push(`<path d="${pathOf(r.poly)}" fill="none" stroke="#8b93b3" stroke-width="2" stroke-dasharray="10 8"/>`);
  for (const r of da)
    o.push(
      `<path data-room="${esc(r.id)}" d="${pathOf(r.poly)}" fill="${FLOOR_COLOR[r.flooring] || '#fff'}"${r.outdoor ? ' stroke="#4a5170" stroke-width="3"' : ''}/>`,
    );
  const w = wallRects(f, s.h);
  o.push(
    `<path d="${w
      .filter((q) => q.k === 'w')
      .map((q) =>
        pathOf([
          [q.x0, q.z0],
          [q.x1, q.z0],
          [q.x1, q.z1],
          [q.x0, q.z1],
        ]),
      )
      .join('')}" fill="#2c3350" stroke="#2c3350" stroke-width=".6"/>`,
  );
  for (const r of da) {
    const G = geo(r.id),
      P = (e, u, v) => {
        const [x, z] = e.pointAt(u, v);
        return [x + G.ox, z + G.oz];
      };
    for (const e of G.edges)
      for (const h of e.cutouts) {
        if (!h.primary) continue;
        const quad = (a, b, c, d) => pathOf([P(e, a, c), P(e, b, c), P(e, b, d), P(e, a, d)]);
        o.push(
          `<g data-item="${esc(h.id)}"><path d="${quad(h.u0, h.u1, 0, -Math.max(h.thick, 0.04))}" fill="#ffffff" stroke="#2c3350" stroke-width="1.5"/>`,
        );
        if (/window|patio_door|sliding_door/.test(h.type)) {
          const m = h.inside ? -h.depth - 0.035 : -h.thick + h.depth + 0.035;
          o.push(
            `<path d="${quad(h.u0, h.u1, m + 0.03, m - 0.03)}" fill="#a9c9ff" stroke="#2c5fd0" stroke-width="1.5"/>`,
          );
        }
        o.push('</g>');
      }
    for (const q of G.swing) {
      const m = [q.x + G.ox, q.z + G.oz],
        a = [m[0] + Math.cos(q.a0) * q.r, m[1] + Math.sin(q.a0) * q.r],
        b = [m[0] + Math.cos(q.a1) * q.r, m[1] + Math.sin(q.a1) * q.r];
      if (q.door)
        o.push(
          `<path d="M${n(m[0])} ${n(m[1])}L${n(b[0])} ${n(b[1])}A${n(q.r)} ${n(q.r)} 0 0 ${q.a1 > q.a0 ? 0 : 1} ${n(a[0])} ${n(a[1])}" fill="none" stroke="#e0532f" stroke-width="2"/>`,
        );
    }
  }
  for (const t of STAIRS) {
    if (t.f !== f && t.to !== f) continue;
    const x = n(t.x0),
      z = n(t.z0),
      b = n(t.x1 - t.x0),
      l = n(t.z1 - t.z0),
      landscape = /left|right/.test(t.direction),
      k = Math.round((landscape ? b : l) / 27),
      st = [];
    for (let i = 1; i < k; i++) st.push(landscape ? `M${x + (i * b) / k} ${z}v${l}` : `M${x} ${z + (i * l) / k}h${b}`);
    const [dx, dz] = { top: [0, -1], bottom: [0, 1], right: [1, 0], left: [-1, 0] }[t.direction],
      q = t.type === 'u' ? (t.turn === 'right' ? -0.25 : 0.25) : 0,
      cx = x + b / 2 - dz * q * b,
      cz = z + l / 2 + dx * q * l,
      w2 = (landscape ? b : l) * 0.32;
    o.push(
      `<g data-stair="${esc(t.id)}"><rect x="${x}" y="${z}" width="${b}" height="${l}" fill="#ffffff" fill-opacity=".75" stroke="#4a5170" stroke-width="3"/><path d="${st.join('')}" stroke="#8b93b3" stroke-width="1.5"/>${t.type === 'u' ? `<path d="${landscape ? `M${x} ${z + l / 2}h${b}` : `M${x + b / 2} ${z}v${l}`}" stroke="#4a5170" stroke-width="3"/>` : ''}<path d="M${cx - dx * w2} ${cz - dz * w2}L${cx + dx * w2} ${cz + dz * w2}m${-dx * 14 - dz * 10} ${-dz * 14 - dx * 10}l${dx * 14 + dz * 10} ${dz * 14 + dx * 10}l${-dx * 14 + dz * 10} ${-dz * 14 + dx * 10}" fill="none" stroke="#e0532f" stroke-width="4"/></g>`,
    );
  }
  if (furniture)
    for (const m of [...p.furniture].sort((a, b) => a.y - b.y)) {
      const r = da.find((q) => q.id === m.room);
      if (!r || m.out) continue;
      const G = geo(r.id),
        g = bodies(m);
      for (const b of g)
        o.push(
          `<rect data-furniture="${esc(m.id)}" x="${-b.w / 2}" y="${-b.d / 2}" width="${b.w}" height="${b.d}" rx="2" transform="translate(${n(G.ox) + b.x} ${n(G.oz) + b.z}) rotate(${b.r})" fill="${m.c}" fill-opacity="${m.type === 'rug' ? 0.25 : 0.55}" stroke="#4a5170" stroke-width="1.2"/>`,
        );
    }
  for (const r of da) {
    const G = geo(r.id);
    for (const d of G.sockets) {
      const [x, z] = d.e.pointAt(d.u, 0.06);
      o.push(
        `<circle data-item="${esc(d.w.id)}" cx="${n(x + G.ox)}" cy="${n(z + G.oz)}" r="6" fill="${{ outlet: '#ffd84d', network: '#7fb0ff', light_switch: '#ffffff' }[d.k]}" stroke="#10163a" stroke-width="1.5"/>`,
      );
    }
    for (const q of G.pipes) {
      const [x, z] = q.e.pointAt(q.u, -0.05);
      o.push(
        `<circle data-item="${esc(q.w.id)}" cx="${n(x + G.ox)}" cy="${n(z + G.oz)}" r="5" fill="#e0007a" stroke="#fff" stroke-width="1.5"/>`,
      );
    }
  }
  if (names)
    for (const r of da) {
      const G = geo(r.id),
        [x, z] = freePosition(G),
        cx = n(G.ox + x),
        cz = n(G.oz + z),
        gr = Math.max(11, Math.min(24, n(G.W) / Math.max(5, r.name.length * 0.62)));
      o.push(
        `<g pointer-events="none" text-anchor="middle" font-family="system-ui,Arial,sans-serif" fill="#10163a" stroke="#ffffff" stroke-width="${gr / 4}" stroke-linejoin="round" paint-order="stroke"><text x="${cx}" y="${cz}" font-size="${gr}" font-weight="600">${esc(r.name)}</text>${sizes ? `<text x="${cx}" y="${cz + gr * 1.05}" font-size="${gr * 0.72}">${fmt(r.qm)} m²</text><text x="${cx}" y="${cz + gr * 1.95}" font-size="${gr * 0.72}">${fmt(G.W, 2)} × ${fmt(G.L, 2)} m</text>` : ''}</g>`,
      );
    }
  return o.join('\n');
}
// Complete SVG file with title, north arrow and outer dimensions
export function svgFile(p, f, opt) {
  const [x0, z0, x1, z1] = frame(f),
    R = 90,
    w = x1 - x0 + 2 * R,
    h = z1 - z0 + 2 * R + 40,
    s = STOREY[f];
  const t = (x, y, text, more = '') =>
    `<text x="${x}" y="${y}" font-family="system-ui,Arial,sans-serif" font-size="22" fill="#10163a" ${more}>${esc(text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - R} ${z0 - R - 40} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}">
<rect x="${x0 - R}" y="${z0 - R - 40}" width="${w}" height="${h}" fill="#ffffff"/>
${t(x0, z0 - R + 5, `${p.name}, ${s.name}`, 'font-weight="600"')}
<g transform="translate(${x1 - 10} ${z0 - R + 2}) rotate(${-house.north})"><path d="M0 -24L10 14L0 6L-10 14Z" fill="#e0532f"/></g>${t(x1 - 34, z0 - R + 10, 'N', 'text-anchor="end"')}
${levelSvg(p, f, opt)}
<path d="M${x0} ${z1 + 26}H${x1}M${x0} ${z1 + 18}v16M${x1} ${z1 + 18}v16M${x0 - 26} ${z0}V${z1}M${x0 - 34} ${z0}h16M${x0 - 34} ${z1}h16" stroke="#10163a" stroke-width="2"/>
${t((x0 + x1) / 2, z1 + 56, `${fmt((x1 - x0) / 100, 2)} m`, 'text-anchor="middle"')}${t(0, 0, `${fmt((z1 - z0) / 100, 2)} m`, `text-anchor="middle" transform="translate(${x0 - 40} ${(z0 + z1) / 2}) rotate(-90)"`)}
</svg>
`;
}
