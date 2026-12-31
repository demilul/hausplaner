// Small building helpers for the furniture models, all sizes in meters
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodMap } from './textures.js';

export const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
export const wood = (color, up = false) => mat(color, { map: woodMap(up), roughness: 0.55 });
export const metal = (color = '#3a3e45') => mat(color, { roughness: 0.35, metalness: 0.7 });
export const fabric = (color) => mat(color, { roughness: 1 });

export function add(g, geo, m, x, y, z) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
// Box from its center x/z and bottom edge y
export const B = (g, m, x, y, z, w, h, d) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
export const R = (g, m, x, y, z, w, h, d, r = 0.05) =>
  add(g, new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y + h / 2, z);
export const C = (g, m, x, y, z, r, h, r2 = r, seg = 28) =>
  add(g, new THREE.CylinderGeometry(r2, r, h, seg), m, x, y + h / 2, z);

// Round bar between two points
export function rod(g, m, a, b, r) {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b),
    v = q.clone().sub(p);
  const mesh = add(g, new THREE.CylinderGeometry(r, r, v.length(), 16), m, 0, 0, 0);
  mesh.position.copy(p.add(q).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
}

// Glowing surface: subtle by day, bright in the evening (stage.js blends between both values)
export function shine(c, day = 0.3, night = 1.5, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: c,
    emissive: '#ffca8a',
    emissiveIntensity: day,
    roughness: 0.9,
    ...o,
  });
  m.userData = { day, night };
  return m;
}
export function bulb(g, x, y, z, power, dist = 5) {
  const l = new THREE.PointLight('#ffb974', 0, dist, 1.8);
  l.position.set(x, y, z);
  l.visible = false;
  l.userData.power = power;
  g.add(l);
  return l;
}

// Surface texture in real size instead of stretched across the face
export function scaled(mesh) {
  const p = mesh.geometry.attributes.position,
    n = mesh.geometry.attributes.normal,
    uv = mesh.geometry.attributes.uv,
    o = mesh.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + o.x,
      y = p.getY(i) + o.y,
      z = p.getZ(i) + o.z;
    uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? z : x, Math.abs(n.getY(i)) > 0.5 ? -z : y);
  }
  return mesh;
}
