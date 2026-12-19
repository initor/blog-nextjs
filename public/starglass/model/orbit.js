import * as T from './three.min.js';
let model;
const by = (id) => document.getElementById(id),
  el = by('orbit');
const V = (...a) => new T.Vector3(...a),
  M = () => new T.Matrix4();
function turn(deg, y, z) {
  return M()
    .makeTranslation(0, y, z)
    .multiply(M().makeRotationX(T.MathUtils.degToRad(deg)))
    .multiply(M().makeTranslation(0, -y, -z));
}
const shift = (x = 0, y = 0, z = 0) => M().makeTranslation(x, y, z);
const scene = new T.Scene(),
  rig = new T.Group(),
  env = new T.Group(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 6000);
scene.add(rig, env);
let renderer, controls, keyLight, matte, plane, owner, proj, frame, axes;
const palette = {},
  meshes = {},
  cache = {};
const paint = (hex, metal = 0) =>
  palette[hex] ??
  (palette[hex] = new T.MeshStandardMaterial({ color: hex, roughness: 0.58, metalness: metal }));
function skin(name) {
  if (name.startsWith('HW_')) return paint(0x84827d, 0.4);
  if (/^(Pad|Plug|A110A)/.test(name)) return paint(0x353637);
  if (/Bolt|Thumb|Pivot_key/.test(name)) return paint(0x817e77);
  if (/Spine|Guide|Carrier|Grip|Shoe|Body/.test(name)) return paint(0x929394);
  return paint(0xeeedea);
}
export function init(data, picked, view) {
  model = data;
  const canvas = document.createElement('canvas');
  if (!canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: false }))
    return false;
  renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  el.append(canvas);
  controls = new T.OrbitControls(cam, canvas);
  controls.zoomSpeed = 0.8;
  controls.minZoom = 0.25;
  controls.maxZoom = 25;
  controls.screenSpacePanning = true;
  controls.addEventListener('change', draw);
  scene.add(new T.HemisphereLight(0xfffefd, 0xbebfcb, 0.88));
  function light(pos, power, col = 0xffffff) {
    const l = new T.DirectionalLight(col, power);
    l.position.set(...pos);
    scene.add(l, l.target);
    return l;
  }
  keyLight = light([-380, -270, 700], 1.92, 0xfffdfa);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.00012;
  keyLight.shadow.normalBias = 0.065;
  light([280, 540, 110], 0.91, 0xfafcff);
  light([95, 325, -630], 0.8);
  matte = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.ShadowMaterial({ opacity: 0.18 }));
  matte.receiveShadow = true;
  plane = new T.Mesh(new T.BoxGeometry(330, 320, 2), paint(0xb0b0ac, 0.22));
  plane.position.set(165, 160, -1.03);
  plane.receiveShadow = true;
  const lines = [];
  for (let i = 0; i <= 330; i += 10) {
    lines.push(i, 0, -0.01, i, 320, -0.01);
    if (i <= 320) lines.push(0, i, -0.01, 330, i, -0.01);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  axes = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ color: 0x747570, opacity: 0.38, transparent: true }),
  );
  const ray = new T.Raycaster();
  let start;
  canvas.addEventListener('pointerdown', (e) => (start = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (!start || e.button !== 0 || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - r.x) / r.width) * 2 - 1, 1 - ((e.clientY - r.y) / r.height) * 2),
      cam,
    );
    picked(ray.intersectObjects(rig.children, false)[0]?.object?.name);
  });
  el.onkeydown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '0') return view(owner.mode === 'plate' ? 'top' : 'iso');
    if (['+', '=', '-'].includes(e.key)) {
      cam.zoom = Math.min(
        controls.maxZoom,
        Math.max(controls.minZoom, cam.zoom * (e.key === '-' ? 0.8 : 1.25)),
      );
      cam.updateProjectionMatrix();
      draw();
    }
  };
  return true;
}
function shape(id, d = model.meshes[id]) {
  if (cache[id]) return cache[id];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(d.v, 3));
  g.setIndex(d.f);
  const data = T.toCreasedNormals(g, /Cable/.test(id) ? 0.85 : 0.52);
  data.computeBoundingBox();
  cache[id] = data;
  return data;
}
function add(key, name, mesh, pose, mat) {
  let m = meshes[key];
  if (!m) {
    m = meshes[key] = new T.Mesh(mesh, mat);
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = true;
  }
  m.name = name;
  m.material = mat;
  m.matrix.copy(pose);
  m.matrixWorldNeedsUpdate = true;
  rig.add(m);
}
function position(n, pose) {
  const opened = ['open', 'tip', 'out'].includes(pose);
  if (n === 'A110A_envelope' && pose === 'empty') return null;
  if (pose !== 'loaded' && /^(HW_Grip|Pad|Plug|Shoe|Grip)/.test(n)) return shift(-18);
  if ((opened || pose === 'work') && /^(Bolt|Thumb)/.test(n)) return shift(-11);
  if (opened && /^(A110A|Pivot_key|Saddle)/.test(n)) {
    const a = turn(28, 46, 100);
    if (n === 'A110A_envelope' && ['tip', 'out'].includes(pose)) {
      const s = pose === 'out' ? 92 : 0;
      return shift(0, s * Math.cos((17 * Math.PI) / 180), s * Math.sin((17 * Math.PI) / 180))
        .multiply(a)
        .multiply(turn(-11, 51.65, 94.5));
    }
    return a;
  }
  return M();
}
// Illustrative offsets only. The build stages show how components actually fit.
const offsets = {
  Spine: [0, 0, -66],
  Cover: [0, -65, 68],
  Saddle: [20, 55, 114],
  A110A_envelope: [39, 88, 12],
  Guide: [-80, -28, -12],
  Guide_lip: [-80, 30, -12],
  Shoe: [-80, 4, 19],
  Grip: [-80, 4, 72],
  Pad_a: [-80, 4, 28],
  Pad_b: [-80, 4, 55],
  Plug: [-80, 4, 42],
  Body_riser: [-63, 82, -20],
  Bolt: [-53, 82, 20],
  Thumb: [-63, 82, 47],
  Faceplate: [-63, 82, 75],
};
function offset(n) {
  const side = n.includes('_R') ? 1 : -1;
  if (/Pivot_key/.test(n)) return [side * 85, 2, 24];
  if (/Key_guard/.test(n)) return [side * 126, 2, 24];
  if (/Carrier/.test(n)) return [side * 38, 2, 12];
  if (/HW_Guard/.test(n)) return [side * 160, 2, 24];
  if (/^HW_(Cap|Pivot|Post)/.test(n)) return [0, 0, -119];
  if (/Guide_screw/.test(n)) return [-80, 0, -129];
  if (/Guide_nut/.test(n)) return [-80, 0, 12];
  if (/HW_Grip_screw/.test(n)) return [-80, 4, 101];
  if (/HW_Grip_nut/.test(n)) return [-80, 4, 16];
  if (/HW_Latch/.test(n)) return [-63, 82, 116];
  return offsets[n];
}
function spread(name, distance) {
  return shift(...offset(name).map((value) => value * distance));
}
function order(n) {
  if (n === 'Shoe' || n === 'Grip' || n === 'Plug' || /^Pad|^HW_Grip/.test(n)) return 1;
  if (/Guide|Spine/.test(n)) return 2;
  if (/Carrier|HW_Pivot/.test(n)) return 4;
  if (/Saddle|Pivot_key|Key_guard|HW_Guard/.test(n)) return 5;
  if (/Bolt|Thumb|Faceplate|Body_riser|HW_Latch|HW_Post/.test(n)) return 3;
  if (/Cover|HW_Cap/.test(n)) return 6;
  return 7;
}
export function assemble(s, keep = false, refs) {
  if (!renderer) return;
  owner = s;
  rig.clear();
  env.clear();
  const { mode, part, plate, pose, step } = s;
  if (mode === 'assembly' && !s.context) {
    matte.position.set(0, 0, 50.41);
    env.add(matte);
  }
  if (mode === 'part') {
    add('p' + part, part, shape(part), M(), skin(part));
    env.add(matte);
    matte.position.z = -0.075;
  } else if (mode === 'plate') {
    model.plates[plate].items.forEach(({ key, t }, i) =>
      add('bed' + plate + i, key, shape(key), shift(...t), skin(key)),
    );
    env.add(plane, axes);
  } else {
    const job = mode === 'assembly',
      real = job && s.context,
      expl = mode === 'explode' ? s.explode / 100 : 0;
    for (const [n, o] of Object.entries(model.instances)) {
      if (mode === 'build' && order(n) > step) continue;
      if (!s.hw && o.kind === 'hardware') continue;
      if (real && n === 'A110A_envelope') continue;
      if (real && s.reveal && /^(Cover$|HW_Cap_)/.test(n)) continue;
      let p = position(n, job ? pose : mode === 'build' && step < 7 ? 'work' : 'loaded');
      if (!p) continue;
      if (expl) p = spread(n, expl).multiply(p);
      if (o.matrix) p.multiply(M().set(...o.matrix.flat()));
      const mesh = shape(o.file || n);
      let mat = s.highlight === n ? paint(0xba8451) : skin(n);
      if (mode === 'build' && order(n) === step) mat = paint(0xba986c);
      add('a' + n, n, mesh, p, mat);
    }
    if (real && refs)
      for (const [id, d] of Object.entries(refs)) {
        if ((d.group === 'wire' && pose !== 'loaded') || (d.group === 'wirepark' && pose === 'loaded'))
          continue;
        const p = d.group === 'battery' ? position('A110A_envelope', pose) : M();
        if (p)
          add('e' + id, id, shape(id, d), p, paint(s.reveal && id.endsWith('_Cable') ? 0x9a5936 : d.color));
      }
  }
  rig.updateMatrixWorld(true);
  if (!keep) fit(s.cam);
  else {
    if (s.dims) proj = targetBounds();
    draw();
  }
}
function targetBounds() {
  if (owner.mode === 'plate') return new T.Box3(V(0, 0, 0), V(330, 320, 50));
  return new T.Box3().setFromObject(rig, true);
}
function corners(box) {
  const a = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) a.push(V(x, y, z));
  return a;
}
const directions = {
  top: [0, 0, 1],
  base: [0, 0, -1],
  seat: [0.34, 0.76, 1.14],
  side: [1, 0, 0],
  front: [0, -1, 0],
};
const angles = {
  assembly: [-1.02, -0.48, 0.46],
  explode: [-0.8, 0.9, 0.78],
  plate: [0.18, -0.54, 1.1],
};
function aim(view) {
  const iso = angles[owner.mode] || [-0.52, -0.84, 0.72];
  return V(...(view === 'iso' ? iso : directions[view])).normalize();
}
export function fit(view = 'iso') {
  if (!renderer || !owner) return;
  owner.cam = view;
  proj = targetBounds();
  const center = proj.getCenter(V());
  const p = aim(view);
  cam.up.set(0, 0, view === 'seat' ? -1 : 1);
  if (Math.abs(p.z) > 0.99) cam.up.set(0, 1, 0);
  cam.zoom = 1;
  cam.position.copy(center).addScaledVector(p, 1400);
  controls.target.copy(center);
  cam.lookAt(center);
  cam.updateMatrixWorld();
  const right = V().setFromMatrixColumn(cam.matrixWorld, 0),
    up = V().setFromMatrixColumn(cam.matrixWorld, 1);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  function extent(v) {
    const x = v.dot(right),
      y = v.dot(up);
    minX = Math.min(x, minX);
    maxX = Math.max(x, maxX);
    minY = Math.min(y, minY);
    maxY = Math.max(y, maxY);
  }
  if (owner.mode === 'plate') corners(proj).forEach(extent);
  else if (owner.mode === 'assembly') {
    // Frame the union of all six poses so the camera stays put during inspection.
    const tmp = V();
    for (const m of rig.children) {
      const a = m.geometry.attributes.position;
      const mobile = /^(Saddle|A110A|Pivot_key|Battery)/.test(m.name);
      if (mobile) continue;
      for (let j = 0; j < a.count; j += 4) extent(tmp.fromBufferAttribute(a, j).applyMatrix4(m.matrixWorld));
    }
    for (const n of ['Saddle', 'A110A_envelope']) {
      const inst = model.instances[n];
      const geo = shape(inst.file || n);
      for (const k of ['loaded', 'open', 'out']) {
        const tr = position(n, k).multiply(inst.matrix ? M().set(...inst.matrix.flat()) : M());
        const a = geo.attributes.position;
        for (let j = 0; j < a.count; j += 3) extent(tmp.fromBufferAttribute(a, j).applyMatrix4(tr));
      }
    }
  } else {
    const v = V();
    for (const m of rig.children) {
      const a = m.geometry.attributes.position;
      // Reserve room for full separation even when entering this view at 0%.
      const placement =
        owner.mode === 'explode'
          ? spread(m.name, 1 - owner.explode / 100).multiply(m.matrixWorld)
          : m.matrixWorld;
      for (let j = 0; j < a.count; j += 4) extent(v.fromBufferAttribute(a, j).applyMatrix4(placement));
    }
  }
  const offset = V()
    .addScaledVector(right, (minX + maxX) * 0.5 - center.dot(right))
    .addScaledVector(up, (minY + maxY) * 0.5 - center.dot(up));
  controls.target.add(offset);
  cam.position.add(offset);
  const h = el.clientHeight,
    w = el.clientWidth;
  const gap = owner.dims ? Math.min(72, w * 0.14) : Math.min(48, w * 0.07);
  frame = Math.max(
    ((maxX - minX) * 1.06 * h) / Math.max(w - 2 * gap, 200),
    ((maxY - minY) * 1.06 * h) / Math.max(h - (owner.dims ? 178 : 126), 150),
  );
  const radius = proj.getSize(V()).length() * (owner.mode === 'explode' ? 1.4 : 0.74);
  Object.assign(keyLight.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: 10,
    far: 1950,
  });
  keyLight.position.copy(center).add(V(-360, -290, 700));
  keyLight.target.position.copy(center);
  keyLight.shadow.camera.updateProjectionMatrix();
  if (owner.mode === 'part') {
    matte.position.x = center.x;
    matte.position.y = center.y;
  }
  resize();
  controls.update();
}
function resize() {
  if (!renderer || !frame || !el.clientWidth) return;
  const ar = el.clientWidth / el.clientHeight;
  Object.assign(cam, {
    left: (-frame * ar) / 2,
    right: (frame * ar) / 2,
    top: frame / 2,
    bottom: -frame / 2,
  });
  cam.updateProjectionMatrix();
  renderer.setSize(el.clientWidth, el.clientHeight);
  draw();
}
function draw() {
  if (!renderer || !owner || el.hidden || !frame) return;
  renderer.render(scene, cam);
  const svg = by('annotation');
  svg.innerHTML = '';
  if (!owner.dims || owner.mode === 'explode' || owner.mode === 'build') return;
  const w = el.clientWidth,
    h = el.clientHeight;
  const map = (v) => {
    const p = v.clone().project(cam);
    return [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2];
  };
  if (
    owner.mode === 'assembly' &&
    owner.cam === 'side' &&
    ['open', 'tip', 'out'].includes(owner.pose) &&
    !owner.context &&
    Math.abs(cam.position.y - controls.target.y) < 0.1
  ) {
    const p = map(V(0, 46, 100)),
      q = map(V(0, 139, 100)),
      r = map(V(0, 128.11, 143.66)),
      pt = map(V(0, 149, 125)),
      rr = Math.abs(q[0] - p[0]);
    svg.innerHTML = `<path d="M${p}L${q}A${rr} ${rr} 0 0 0 ${r}L${p}" stroke="#865125" fill="none" stroke-dasharray="4 3"/>
      <text x="${pt[0]}" y="${pt[1]}" fill="#774524" font-family="var(--font-mono)" font-size="13">28°</text>`;
  }
  const c = corners(proj),
    k = c.map(map),
    mid = map(proj.getCenter(V())),
    size = proj.getSize(V()).toArray();
  for (let a = 0; a < 3; a++) {
    if (a === 2 && owner.mode === 'plate') continue;
    let best = -Infinity,
      ends;
    const mask = 1 << (2 - a);
    for (let j = 0; j < 8; j++)
      if (!(j & mask)) {
        const x = k[j],
          y = k[j | mask],
          dx = y[0] - x[0],
          dy = y[1] - x[1],
          length = Math.hypot(dx, dy);
        if (length < 12) continue;
        const n = [-dy / length, dx / length],
          off = (x[0] - mid[0]) * n[0] + (x[1] - mid[1]) * n[1],
          sign = off > 0 ? 1 : -1;
        const nx = n[0] * sign,
          ny = n[1] * sign;
        const score = Math.abs(off) + 20 * (a === 2 ? nx : ny);
        if (score > best) {
          best = score;
          ends = { x, y, nx, ny };
        }
      }
    if (!ends) continue;
    const { x, y, nx, ny } = ends;
    const off = (v, d) => [v[0] + nx * d, v[1] + ny * d];
    let [u, v] = off([(x[0] + y[0]) / 2, (x[1] + y[1]) / 2], 34);
    u = Math.max(36, Math.min(u, w - 36));
    v = Math.min(h - 63, Math.max(62, v));
    const label = 'XYZ'[a] + '  ' + Number(size[a].toFixed(2));
    svg.innerHTML += `<path d="M${off(x, 6)}L${off(x, 23)}M${off(y, 6)}L${off(y, 23)}M${off(x, 18)}L${off(y, 18)}" fill="none" stroke="#777773" stroke-width="1"/>
      <text x="${u}" y="${v + 4}" text-anchor="middle" font-size="12" font-family="var(--font-mono)" fill="#434440" stroke="#efefeb" stroke-width="3" paint-order="stroke">${label}</text>`;
  }
}
export function mark(name) {
  for (const m of rig.children)
    if (model.instances[m.name]) m.material = m.name === name ? paint(0xba8451) : skin(m.name);
  draw();
}
