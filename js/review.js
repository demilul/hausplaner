// Checks a whole project: floor plan and furnishing of all rooms. Shared by the page and the scripts in tools/
import { ROOMS, geo, planErrors, roomSize, setActive, setPlan } from './plan.js';
import { check } from './checks.js';

// Result: [{ room, furniture, text }] with room id and furniture id (empty if it is about the floor plan). Reloads the plan
export function checkProject(p) {
  setPlan(p);
  const out = planErrors().map((f) => ({ room: f.room, furniture: '', text: f.text }));
  for (const r of ROOMS) {
    if (
      !r.outdoor &&
      !geo(r.id).edges.some((e) => e.open || e.cutouts.some((h) => /door|passage/.test(h.type))) &&
      !geo(r.id).stairsUp.length &&
      !geo(r.id).stairsDown.length
    )
      out.push({ room: r.id, furniture: '', text: 'has no door' });
    const G = geo(r.id); // stairs right in front of a door
    for (const e of G.edges)
      for (const h of e.cutouts)
        if (/door|passage/.test(h.type) && !/sliding|patio/.test(h.type)) {
          const l = [0.15, 0.5, 0.85].flatMap((a) => [0.15, 0.55].map((v) => e.pointAt(h.u0 + a * (h.u1 - h.u0), v)));
          if (l.filter(([x, z]) => G.blocked.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3])).length > 1)
            out.push({ room: r.id, furniture: '', text: `The stairs are directly in front of door ${h.id}` });
        }
    setActive(r.id);
    const da = p.furniture.filter((m) => m.room === r.id && !m.out),
      n = check(da, roomSize(r.id));
    for (const m of da)
      for (const text of n.get(m.id) || []) out.push({ room: r.id, furniture: m.id, text: `${m.name}: ${text}` });
  }
  return out;
}
