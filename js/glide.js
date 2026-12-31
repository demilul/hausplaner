// Smooth motion when furniture is moved from outside
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export function createGlide(invalidate, ms = 1500) {
  const run = new Map(),
    calm = matchMedia('(prefers-reduced-motion: reduce)');
  let on = false;
  function tick(now) {
    for (const [mesh, k] of run) {
      const t = Math.min(1, (now - k.t0) / ms),
        e = ease(t);
      mesh.position.lerpVectors(k.p0, k.p1, e);
      mesh.position.y += Math.sin(Math.PI * e) * k.lift;
      mesh.rotation.y = k.r0 + k.dr * e;
      if (t >= 1) run.delete(mesh);
    }
    invalidate();
    if (run.size) requestAnimationFrame(tick);
    else on = false;
  }
  return {
    stop(mesh) {
      run.delete(mesh);
    },
    // Sets mesh.position/rotation to the target but moves there from the previous spot; fresh = drops in from above
    go(mesh, x, y, z, r, fresh) {
      const p0 = mesh.position.clone(),
        r0 = mesh.rotation.y;
      mesh.position.set(x, y, z);
      mesh.rotation.y = r;
      if (calm.matches) return;
      if (fresh) p0.set(x, y + 0.9, z);
      const p1 = mesh.position.clone(),
        dr = fresh ? 0 : Math.atan2(Math.sin(r - r0), Math.cos(r - r0)),
        way = p0.distanceTo(p1);
      if (way < 0.005 && Math.abs(dr) < 0.01) {
        run.delete(mesh);
        return;
      }
      run.set(mesh, {
        p0,
        p1,
        r0: fresh ? r : r0,
        dr,
        t0: performance.now(),
        lift: fresh ? 0 : Math.min(0.3, way * 0.25),
      });
      mesh.position.copy(p0);
      mesh.rotation.y = fresh ? r : r0;
      if (!on) {
        on = true;
        requestAnimationFrame(tick);
      }
    },
  };
}
