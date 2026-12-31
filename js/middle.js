// Where the label sits in a room: the center, or the middle of the largest free area in L-shaped rooms and next to stairs
import { inPoly } from './plan.js';

export function freePosition(G) {
  const m = [G.W / 2, G.L / 2];
  if (inPoly(G.poly, ...m) && !G.blocked.some((p) => m[0] > p[0] && m[0] < p[2] && m[1] > p[1] && m[1] < p[3]))
    return m;
  let best = [G.W / 2, G.L / 2],
    n = -1;
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const x = (i / 12) * G.W,
        z = (j / 12) * G.L;
      if (!inPoly(G.poly, x, z)) continue;
      const a = Math.min(
        ...G.edges.map((e) => {
          const u = e.u(x, z);
          return Math.hypot(e.dist(x, z), Math.max(0, -u, u - e.len));
        }),
        ...G.blocked.map((p) => Math.hypot(Math.max(0, p[0] - x, x - p[2]), Math.max(0, p[1] - z, z - p[3]))),
      );
      if (a > n) {
        n = a;
        best = [x, z];
      }
    }
  return best;
}
