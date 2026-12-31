import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { MEDIA } from './catalog.js';
import { STOREY, geo, inPoly, wallDirection } from './plan.js';
import { buildRoom } from './room.js';
import { buildHouse, buildBackdrop, showNeighbors } from './house3d.js';
import { freePosition } from './middle.js';

const EYE = 1.65;
// Show furniture and fixtures see-through
const ghost = new THREE.MeshStandardMaterial({
  color: '#dfe6ff',
  transparent: true,
  opacity: 0.16,
  roughness: 1,
  depthWrite: false,
});
function seeThrough(root, on) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (on && !o.userData.real) {
      const flat = o.material.depthWrite === false && o.material.isMeshBasicMaterial;
      o.userData.real = [o.material, o.castShadow, o.visible];
      o.material = ghost;
      o.castShadow = false;
      if (flat) o.visible = false;
    } else if (!on && o.userData.real) {
      [o.material, o.castShadow, o.visible] = o.userData.real;
      delete o.userData.real;
    }
  });
}
const cm = (m) => `${(Math.round(m * 1000) / 10).toLocaleString('en-US')} cm`;
const mt = (m) => `${m.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} m`;

function skyTexture(cols = ['#6fa8e8', '#dcebf8', '#a9b79a', '#7d8e6c']) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d'),
    k = g.createLinearGradient(0, 0, 0, 512);
  [0, 0.55, 0.56, 1].forEach((p, i) => k.addColorStop(p, cols[i]));
  g.fillStyle = k;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function createStage(host, labelHost) {
  RectAreaLightUniformsLib.init();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  host.prepend(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene(),
    items = new THREE.Group(),
    marks = new THREE.Group(),
    dims = new THREE.Group();
  scene.add(items, marks, dims);
  let showPipes = false;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const sky = skyTexture(),
    dusk = skyTexture(['#0b1230', '#2b3a66', '#1a2230', '#10151d']);

  const hemi = new THREE.HemisphereLight('#ffffff', '#c9b79d', 0.75),
    hemiDay = new THREE.Color('#ffffff'),
    hemiNight = new THREE.Color('#8fa6e6');
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const areaF = new THREE.RectAreaLight('#dfeaff', 5, 1.6, 1.2),
    areaS = new THREE.RectAreaLight('#dfeaff', 5, 1, 1.2);
  scene.add(areaF, areaS);

  const persp = new THREE.PerspectiveCamera(34, 1, 0.1, 400),
    walk = new THREE.PerspectiveCamera(66, 1, 0.05, 80);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  ortho.up.set(0, 0, -1);
  walk.rotation.order = 'YXZ';
  const orbitC = new OrbitControls(persp, canvas),
    planC = new OrbitControls(ortho, canvas);
  Object.assign(orbitC, {
    enableDamping: true,
    dampingFactor: 0.12,
    maxPolarAngle: 1.5,
    minDistance: 2,
    maxDistance: 22,
  });
  Object.assign(planC, { enableRotate: false, screenSpacePanning: true, minZoom: 0.6, maxZoom: 6 });
  planC.mouseButtons.LEFT = THREE.MOUSE.PAN;
  planC.touches.ONE = THREE.TOUCH.PAN;

  let mode = 'orbit',
    room,
    house = null,
    houseView = null,
    extra = 1,
    roomClick = () => {},
    dirty = true,
    showDims = true,
    showElec = true,
    side = 1,
    openAll = false,
    labels = [],
    selLabels = [],
    look = { yaw: 0, pitch: 0 };
  let sunState = null,
    backdrop = null,
    backdropSig = '',
    neighbors = null,
    night = 0,
    nightTo = 0,
    planNo = 0;
  const pool = [],
    keys = new Set(),
    v = new THREE.Vector3();
  const camera = () => (mode === 'plan' ? ortho : mode === 'walk' ? walk : persp);
  const lineMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
  const selMat = new THREE.LineBasicMaterial({ color: '#ff5a36', depthTest: false, transparent: true });

  function clear(group) {
    for (const o of [...group.children]) {
      o.geometry?.dispose();
      group.remove(o);
    }
  }
  const line = (pts, m) => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), m);

  // Dimension line between a and b with ticks
  function dim(out, group, m, a, b, text, cls = '') {
    const t = new THREE.Vector3().subVectors(b, a),
      up = Math.abs(t.y) > 0.01;
    const n = up ? new THREE.Vector3(0.06, 0, 0) : new THREE.Vector3(-t.z, 0, t.x).setLength(0.06);
    group.add(line([a, b, a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n)], m));
    out.push({ pos: a.clone().add(b).multiplyScalar(0.5), text, cls });
  }

  function sector(cx, cz, r, a0, a1) {
    const s = new THREE.Shape();
    s.moveTo(cx, cz);
    s.lineTo(cx + Math.cos(a0) * r, cz + Math.sin(a0) * r);
    s.absarc(cx, cz, r, a0, a1, a1 < a0);
    s.closePath();
    const m = new THREE.Mesh(
      new THREE.ShapeGeometry(s, 24),
      new THREE.MeshBasicMaterial({
        color: '#ff5a36',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.006;
    return m;
  }

  // Labels for the sockets: things next to each other share one label
  const SHORT = { outlet: 'Power', network: 'LAN', light_switch: 'Switch' };
  function elec(G) {
    const flat = mode === 'plan',
      groups = [];
    for (const o of G.sockets) {
      const q = groups.find((k) => k.e === o.e && Math.abs(k.u - o.u) < 0.36 && (flat || Math.abs(k.y - o.y) < 0.3));
      if (q) q.list.push(o);
      else groups.push({ e: o.e, u: o.u, y: o.y, list: [o] });
    }
    for (const q of groups) {
      const rankOf = (o) => (o.k === 'light_switch' ? 0 : o.k === 'outlet' ? 1 : 2),
        us = q.list.map((o) => o.u),
        u = (Math.min(...us) + Math.max(...us)) / 2,
        [x, z] = q.e.pointAt(u);
      const text = [...q.list]
        .sort((a, b) => rankOf(a) - rankOf(b))
        .map((o) => (o.num > 1 ? `${o.num} × ` : '') + SHORT[o.k])
        .join(' + ');
      labels.push({ pos: new THREE.Vector3(x, q.y > 1.3 && q.y < 1.5 ? 1.55 : q.y, z), text, cls: 'el' });
    }
  }

  // "Pipes" view: equal things next to each other share one label
  function pipeLabels(G) {
    const da = [];
    for (const q of G.pipes) {
      const text = q.name || MEDIA[q.medium][0],
        [x, z] = q.e.pointAt(q.u, 0.05);
      if (da.some((k) => k.e === q.e && k.text === text && Math.abs(k.u - q.u) < 0.6)) continue;
      da.push({ e: q.e, u: q.u, text });
      labels.push({
        pos: new THREE.Vector3(x, Math.min(q.y1, 2.2) * (q.y1 > 2.3 ? 0.62 : 1), z),
        text,
        cls: 'pipes',
        wall: q.e,
      });
    }
  }
  // Furniture and fixtures see-through while cables or pipes are shown
  function ghosts() {
    seeThrough(items, showPipes);
    if (room) {
      seeThrough(room.fixtures, showPipes);
      room.pipes.visible = showPipes;
    }
    if (house) {
      seeThrough(house.furniture, showPipes);
      for (const e of house.builtIns) seeThrough(e, showPipes);
      house.pipes.visible = showPipes;
    }
    if (!showPipes) {
      glow(items);
      if (house) glow(house.furniture);
    }
  }

  function drawDims() {
    clear(dims);
    labels = [];
    if (house) {
      houseDims();
      return;
    }
    if (!room || mode === 'walk') return;
    const { W, L, H, G } = room,
      P = (x, z, y = 0) => new THREE.Vector3(x, y, z),
      border = (r) => Math.max(0.115, ...G.edges.filter((e) => e.r === r).map((e) => e.t));
    for (const s of G.swing) if (s.door || openAll) dims.add(sector(s.x, s.z, s.r, s.a0, s.a1));
    if (showPipes) {
      pipeLabels(G);
      if (mode === 'orbit') return;
    }
    if (showElec && !showPipes) elec(G);
    if (!showDims) return;
    const tl = border(270),
      tr = border(90),
      to = border(0),
      tu = border(180),
      zb = L + tu + 0.3 + (mode === 'plan' && G.edges.some((e) => e.r === 180 && e.cutouts.length) ? 0.42 : 0),
      xl = -tl - 0.3;
    dim(labels, dims, lineMat, P(0, zb), P(W, zb), mt(W), 'big');
    if (mode === 'orbit') {
      const xs = side > 0 ? xl : W + tr + 0.3,
        xh = side > 0 ? -tl - 0.08 : W + tr + 0.08;
      dim(labels, dims, lineMat, P(xs, 0), P(xs, L), mt(L), 'big');
      if (!G.r.outdoor) dim(labels, dims, lineMat, P(xh, -to, 0), P(xh, -to, G.height(0, 0)), mt(G.height(0, 0)));
      if (G.slopeAt) dim(labels, dims, lineMat, P(xh, L, 0), P(xh, L, H), mt(H));
      return;
    }
    dim(labels, dims, lineMat, P(xl - 0.45, 0), P(xl - 0.45, L), mt(L), 'big');
    // Dimension lines per wall: doors, windows and projections
    const landscape = []; // freestanding walls have two sides of almost the same length, one is enough
    for (const e of G.edges) {
      if (e.own) {
        if (landscape.some((l) => Math.abs(l - e.len) < 0.3)) continue;
        landscape.push(e.len);
      }
      const cuts = e.cutouts.flatMap((h) => [h.u0, h.u1]);
      if (e.open || (!cuts.length && (G.isRect || e.len < 0.3))) continue;
      const off = -(e.own || (!G.isRect && G.result.length && e.to && !cuts.length) ? 0.12 : e.t + 0.25),
        pts = [0, ...cuts.sort((a, b) => a - b), e.len];
      for (let i = 1; i < pts.length; i++)
        if (pts[i] - pts[i - 1] > 0.09) {
          const [a, b] = e.pointAt(pts[i - 1], off),
            [c, d] = e.pointAt(pts[i], off);
          dim(labels, dims, lineMat, P(a, b), P(c, d), mt(pts[i] - pts[i - 1]));
        }
    }
  }
  function houseDims() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z),
      { X0, X1, Z0, Z1, cx, cz } = house;
    for (const r of house.rooms) labels.push({ pos: V(...r.pos), text: r.name, sub: r.text, cls: 'room', room: r.id });
    if (!showDims) return;
    // From outside the house hides the far sides: their labels appear only when you turn there (front)
    const y = mode === 'plan' ? house.y : house.flooring,
      outside = houseView === 'all',
      x = outside ? X1 + 0.8 : X0 - 0.8,
      zEnd = Z1 + 0.76;
    for (const [r, hx, z, nx, nz] of [
      [0, cx, Z0 - 1.6, 0, -1],
      [90, X1 + 1.7, outside ? Z0 + 0.6 : cz, 1, 0],
      [180, outside ? X0 + 0.6 : cx, Z1 + (outside ? 1.7 : 2.2), 0, 1],
      [270, X0 - (outside ? 1.7 : 2.3), cz, -1, 0],
    ])
      labels.push({ pos: V(hx, y, z), text: wallDirection(r), cls: 'compass', frontSide: outside && [nx, nz] });
    dim(labels, dims, lineMat, V(X0, y, zEnd), V(X1, y, zEnd), mt(X1 - X0), 'big');
    labels.at(-1).frontSide = outside && [0, 1];
    dim(labels, dims, lineMat, V(x, y, Z0), V(x, y, Z1), mt(Z1 - Z0), 'big');
    labels.at(-1).frontSide = outside && [1, 0];
  }

  // Day/evening: k = 0 daylight, k = 1 only the lamps in the room
  function glow(root, k = night) {
    root.traverse((o) => {
      if (o.isLight) {
        o.visible = k > 0.02;
        o.intensity = (o.userData.power || 0) * k;
      }
      const u = o.material?.userData;
      if (u && u.night) o.material.emissiveIntensity = u.day + (u.night - u.day) * k;
    });
  }
  function applyNight() {
    // While following the sun, its position sets the daylight, "Evening light" then only switches the lamps
    const k = sunState ? 1 - sunState.day : night,
      mix = (a, b) => a + (b - a) * k;
    sun.visible = sunState ? sunState.strength > 0.005 : k < 0.98;
    sun.intensity = sunState ? 7.5 * sunState.strength : 4.2 * (1 - k);
    const him = sunState ? 0.68 : 1;
    hemi.intensity = mix(0.75 * him, 0.24); // a little less ambient light so that sun patches stand out
    hemi.color.lerpColors(hemiDay, hemiNight, k);
    areaF.intensity = areaF.userData.on ? mix(5 * him, 0.35) : 0;
    areaS.intensity = areaS.userData.on ? mix(5 * him, 0.35) : 0;
    scene.environmentIntensity = mix(0.42 * him, 0.06);
    renderer.toneMappingExposure = mix(1.2, 1.3);
    scene.background = mode === 'walk' ? (k > 0.5 ? dusk : sky) : null;
    glow(items);
    if (house) glow(house.furniture);
    dirty = true;
  }
  const warm = new THREE.Color('#ff9348'),
    whiteC = new THREE.Color('#fff0d8');
  // Places the sun for the open room or the house and fits the shadow area around it
  function placeSun() {
    const cam = sun.shadow.camera,
      frame = (r, far) => {
        Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 1, far });
        cam.updateProjectionMatrix();
      };
    sun.shadow.bias = -0.0004;
    sun.color.copy(whiteC);
    if (backdrop) backdrop.visible = !!sunState;
    if (neighbors) neighbors.visible = !!sunState && !!house;
    if (sunState) {
      const sig = JSON.stringify([planNo, openAll]);
      if (sig !== backdropSig) {
        for (const o of [backdrop, neighbors])
          o?.traverse((q) => {
            q.geometry?.dispose();
            q.material?.dispose();
          });
        backdrop?.removeFromParent();
        neighbors?.removeFromParent();
        backdrop = buildBackdrop(openAll);
        neighbors = showNeighbors();
        scene.add(backdrop, neighbors);
        backdropSig = sig;
        neighbors.visible = !!house;
      }
      const G = room?.G,
        away = 60,
        r = house ? Math.hypot(house.wide, house.long, house.rise) / 2 + 2 : Math.hypot(G.W, G.L, G.H) / 2 + 0.4;
      if (house) {
        backdrop.position.set(0, 0, 0);
        sun.target.position.set(house.cx, house.rise / 2, house.cz);
      } else {
        backdrop.position.set(-G.ox, -STOREY[G.f].y, -G.oz);
        sun.target.position.set(G.W / 2, G.H / 2, G.L / 2);
      }
      sun.position.copy(sun.target.position).addScaledVector(v.set(...sunState.dir), away);
      frame(r, away + r + 1);
      sun.shadow.bias = -0.006 / (away + r);
      sun.color.lerpColors(warm, whiteC, Math.min(1, Math.max(0, sunState.h / 22)));
      return;
    }
    if (house) {
      const k = Math.max(1, Math.hypot(house.wide, house.long, house.rise) / 13);
      sun.target.position.set(house.cx, 2, house.cz);
      sun.position.set(house.cx + 7 * k, 2 + 11 * k, house.cz + 7 * k);
      frame(10 * k, 32 * k);
      return;
    }
    if (!room) return;
    // Without following the sun: slanted light through the side with the most windows
    const { W, L, G } = room,
      k = Math.max(1, extra),
      f = [...G.window].sort((p, q) => (q.u1 - q.u0) * (q.y1 - q.y0) - (p.u1 - p.u0) * (p.y1 - p.y0))[0],
      n = f?.e.r ?? 90;
    sun.target.position.set(W * 0.42, 0, L * 0.42);
    sun.position
      .copy(sun.target.position)
      .addScaledVector(
        { 0: v.set(3.4, 5.6, -6), 90: v.set(5.6, 5.6, -4.2), 180: v.set(3.4, 5.6, 6), 270: v.set(-5.6, 5.6, 4.2) }[n],
        k,
      );
    frame(5 * k, 18 * k);
  }
  const fit = () => {
    const fv = (persp.fov * Math.PI) / 360;
    return (
      (3.85 * extra) /
      Math.sin(Math.min(fv, Math.atan(Math.tan(fv) * (host.clientWidth / Math.max(1, host.clientHeight)))))
    );
  };

  const api = {
    glow(mesh) {
      glow(mesh);
      if (showPipes) seeThrough(mesh, true);
    },
    // "Pipes" view: what is inside the walls, furniture see-through
    setPipes(on) {
      if (on === showPipes) return;
      showPipes = on;
      ghosts();
      drawDims();
      dirty = true;
    },
    // s = { dir, h, day, strength } by position of the sun, null = fixed light
    setSun(s) {
      sunState = s;
      placeSun();
      applyNight();
    },
    setNight(on) {
      nightTo = on ? 1 : 0;
      dirty = true;
    },
    // After every change to the floor plan: rebuild the shadow backdrop next time
    reloadPlan() {
      planNo++;
    },
    canvas,
    items,
    keys,
    get mode() {
      return mode;
    },
    get room() {
      return room;
    },
    get look() {
      return look;
    },
    camera,
    invalidate() {
      dirty = true;
    },
    onRoom(fn) {
      roomClick = fn;
    },
    get house() {
      return house;
    },
    // Whole house: shown = 'all' (outside) or a level; furniture = { roomId: [furniture] }
    setHouse(shown, furniture) {
      const isNew = !house || houseView !== shown;
      house?.dispose();
      house = null;
      houseView = shown;
      if (shown) {
        house = buildHouse(shown, furniture);
        scene.add(house.root);
        house.setOpen(openAll);
        areaF.userData.on = areaS.userData.on = false;
      }
      if (room) room.root.visible = !house;
      items.visible = !house;
      marks.visible = !house;
      if (showPipes) ghosts();
      placeSun();
      applyNight();
      if (isNew && house) api.frame();
      else drawDims();
      dirty = true;
    },
    setRoom(id) {
      const G = geo(id),
        ridge = !room || room.G.id !== id;
      room?.dispose();
      room = buildRoom(G);
      scene.add(room.root);
      room.setOpen(openAll);
      room.root.visible = !house;
      if (showPipes) ghosts();
      const { W, L } = room;
      extra = sizeOf(W, L);
      const fs = [...G.window].sort((a, b) => (b.u1 - b.u0) * (b.y1 - b.y0) - (a.u1 - a.u0) * (a.y1 - a.y0));
      if (!house) {
        placeSun();
        [areaF, areaS].forEach((a, i) => {
          const f = fs[i];
          a.userData.on = !!f && !G.r.outdoor;
          if (!f) return;
          const u = (f.u0 + f.u1) / 2,
            yc = (f.y0 + f.y1) / 2,
            [x, z] = f.e.pointAt(u, -0.05),
            [tx, tz] = f.e.pointAt(u, 3);
          a.width = Math.min(3, f.u1 - f.u0);
          a.height = Math.min(1.6, f.y1 - f.y0) * 0.95;
          a.position.set(x, yc, z);
          a.lookAt(tx, yc - 0.5, tz);
        });
        applyNight();
      }
      if (ridge && !house) api.frame();
      drawDims();
      dirty = true;
    },
    // s = 1: view from the door side, s = -1: view from the outer wall
    frame(s = side) {
      side = s;
      if (house) {
        extra = house.spanWidth;
        orbitC.target.set(house.cx, house.middle, house.cz);
        orbitC.maxDistance = Math.max(60, 8 * extra * 6);
        persp.position.copy(orbitC.target).add(new THREE.Vector3(...house.gaze).setLength(fit()));
        orbitC.update();
        ortho.position.set(house.cx, 60, house.cz);
        ortho.zoom = 1;
        planC.target.set(house.cx, 0, house.cz);
        planC.update();
        api.resize();
        drawDims();
        return;
      }
      const { W, L, G } = room;
      orbitC.maxDistance = 22 * Math.max(1, extra);
      extra = sizeOf(W, L);
      orbitC.target.set(W / 2, 0.85, L / 2);
      persp.position.copy(orbitC.target).add(new THREE.Vector3(-0.62 * side, 0.86, 0.66).setLength(fit()));
      orbitC.update();
      ortho.position.set(W / 2, 20, L / 2);
      ortho.zoom = 1;
      planC.target.set(W / 2, 0, L / 2);
      planC.update();
      start(G);
      api.resize();
      drawDims();
      dirty = true;
    },
    setMode(m) {
      mode = house && m === 'walk' ? 'orbit' : m;
      m = mode;
      orbitC.enabled = m === 'orbit';
      planC.enabled = m === 'plan';
      applyNight();
      drawDims();
      api.resize();
    },
    setDims(on) {
      showDims = on;
      drawDims();
      dirty = true;
    },
    setElec(on) {
      showElec = on;
      drawDims();
      dirty = true;
    },
    setOpen(on) {
      openAll = on;
      room?.setOpen(on);
      house?.setOpen(on);
      if (sunState) placeSun();
      drawDims();
      dirty = true;
    },
    lock(on) {
      orbitC.enabled = !on && mode === 'orbit';
      planC.enabled = !on && mode === 'plan';
    },
    // Selection outline plus distances to the four walls
    mark(it, half) {
      clear(marks);
      selLabels = [];
      dirty = true;
      if (!it) return;
      const w = it.w / 100,
        h = it.h / 100,
        d = it.d / 100,
        x = it.x / 100,
        z = it.z / 100,
        y = (it.y || 0) / 100;
      const geo = new THREE.BoxGeometry(w + 0.01, h + 0.01, d + 0.01),
        e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), selMat);
      geo.dispose();
      e.position.set(x, y + h / 2, z);
      e.rotation.y = (-it.r * Math.PI) / 180;
      e.renderOrder = 5;
      marks.add(e);
      if (mode === 'walk') return;
      const P = (a, b) => new THREE.Vector3(a, y + 0.02, b),
        { edges, poly } = room.G,
        lines = [];
      if (!inPoly(poly, x, z)) return;
      // nearest wall in each of the four directions
      const away = (dx, dz) =>
        Math.min(
          ...edges
            .filter((e) => e.n[0] === -dx && e.n[1] === -dz && e.dist(x, z) > 0 && e.u(x, z) > 0 && e.u(x, z) < e.len)
            .map((e) => e.dist(x, z)),
        );
      const l = away(-1, 0),
        r = away(1, 0),
        o = away(0, -1),
        u = away(0, 1);
      lines.push(
        [P(x - l, z), P(x - half.x, z)],
        [P(x + half.x, z), P(x + r, z)],
        [P(x, z - o), P(x, z - half.z)],
        [P(x, z + half.z), P(x, z + u)],
      );
      for (const [a, b] of lines) {
        const len = a.distanceTo(b);
        if (Number.isFinite(len) && len > 0.015 && (a.x - x) ** 2 + (a.z - z) ** 2 > 0)
          dim(selLabels, marks, selMat, a, b, cm(len), 'sel');
      }
    },
    resize() {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      for (const c of [persp, walk]) {
        c.aspect = w / h;
        c.updateProjectionMatrix();
      }
      walk.fov = w < h ? 78 : 66;
      walk.updateProjectionMatrix();
      if (room || house) {
        const hw = (house ? house.wide : room.W) / 2 + (house ? 2.1 : 1.7),
          hh = (house ? house.long : room.L) / 2 + (house ? 2.2 : 1.2),
          k = Math.max((hh * h) / Math.max(160, h - 124), (hw * h) / w); // Room for the bars at the top and bottom
        Object.assign(ortho, { left: (-k * w) / h, right: (k * w) / h, top: k, bottom: -k });
        ortho.updateProjectionMatrix();
      }
      dirty = true;
    },
    turn(dx, dy) {
      look.yaw += dx * 0.0042;
      look.pitch = Math.max(-1.3, Math.min(1.3, look.pitch + dy * 0.0042));
      dirty = true;
    },
  };

  // Framing relative to a room with a 6 m diagonal; small rooms need a bit more distance because of their height
  function sizeOf(w, l) {
    const k = Math.hypot(w, l) / 6.08;
    return 0.35 + 0.65 * k;
  }
  // Starting point in the room: behind the door, facing the center
  function start(G) {
    const t = G.edges.flatMap((e) => e.cutouts.filter((h) => /door|passage/.test(h.type)).map((h) => [e, h]))[0],
      [mx, mz] = freePosition(G);
    let x = mx,
      z = mz;
    if (t) [x, z] = t[0].pointAt((t[1].u0 + t[1].u1) / 2, 0.45);
    walk.position.set(x, EYE, z);
    look = { yaw: Math.atan2(x - mx, z - mz), pitch: -0.14 };
  }
  function step(dt) {
    if (mode !== 'walk' || !keys.size) return;
    const f = (keys.has('fwd') ? 1 : 0) - (keys.has('back') ? 1 : 0),
      s = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0),
      q = 1.5 * dt;
    const nx = walk.position.x + (-Math.sin(look.yaw) * f + Math.cos(look.yaw) * s) * q,
      nz = walk.position.z + (-Math.cos(look.yaw) * f - Math.sin(look.yaw) * s) * q;
    const ok = (x, z) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].every(([a, b]) => inPoly(room.G.poly, x + a * 0.19, z + b * 0.19)) &&
      !room.G.blocked.some((p) => x > p[0] && x < p[2] && z > p[1] && z < p[3]);
    if (ok(nx, walk.position.z)) walk.position.x = nx;
    if (ok(walk.position.x, nz)) walk.position.z = nz;
    dirty = true;
  }

  function placeLabels(cam) {
    const all = house ? labels : [...labels, ...selLabels],
      w = host.clientWidth,
      h = host.clientHeight;
    while (pool.length < all.length) {
      const s = document.createElement('span');
      s.onclick = () => {
        if (s.dataset.room) roomClick(s.dataset.room);
      };
      labelHost.append(s);
      pool.push(s);
    }
    pool.forEach((s, i) => {
      const l = all[i];
      if (!l) {
        s.hidden = true;
        return;
      }
      v.copy(l.pos).project(cam);
      s.hidden =
        v.z > 1 ||
        Math.abs(v.x) > 1.05 ||
        Math.abs(v.y) > 1.05 ||
        (!!l.wall && mode === 'orbit' && !l.wall.own && l.wall.dist(persp.position.x, persp.position.z) < 0) ||
        (!!l.frontSide &&
          l.frontSide[0] * (persp.position.x - house.cx) -
            (Math.abs(l.frontSide[0]) * house.wide) / 2 +
            (l.frontSide[1] * (persp.position.z - house.cz) - (Math.abs(l.frontSide[1]) * house.long) / 2) <
            0);
      const key = l.text + (l.sub || '');
      if (s.dataset.t !== key) {
        s.dataset.t = key;
        s.textContent = l.text;
        if (l.sub) {
          const b = document.createElement('small');
          b.textContent = l.sub;
          s.append(b);
        }
      }
      s.dataset.room = l.room || '';
      s.className = l.cls;
      s.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px,${((1 - v.y) / 2) * h}px)`;
    });
  }

  function render() {
    const cam = camera();
    if (mode === 'walk') walk.rotation.set(look.pitch, look.yaw, 0);
    cam.updateMatrixWorld();
    if (!house) room.cull(mode, cam.position);
    renderer.render(scene, cam);
    placeLabels(cam);
  }
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    if (night !== nightTo) {
      night = nightTo > night ? Math.min(1, night + dt / 1.6) : Math.max(0, night - dt / 1.6);
      applyNight();
    }
    if (orbitC.enabled && orbitC.update()) dirty = true;
    if (dirty && (room || house)) {
      dirty = false;
      render();
    }
    requestAnimationFrame(loop);
  }
  THREE.DefaultLoadingManager.onLoad = () => {
    dirty = true;
  };
  planC.addEventListener('change', () => {
    dirty = true;
  });
  orbitC.addEventListener('change', () => {
    dirty = true;
  });
  new ResizeObserver(() => api.resize()).observe(host);
  planC.enabled = false;
  requestAnimationFrame(loop);
  return api;
}
