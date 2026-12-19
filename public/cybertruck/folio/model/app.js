import * as T from './three.min.js';
import { OrbitControls, GTAOPass, FullScreenQuad, RoomEnvironment } from './three.min.js';

const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const notice = get('notice');
const v = (...args) => new T.Vector3(...args);
const states = { loaded: 'Loaded', park: 'Unplugged', release: 'Release', empty: 'Empty' };
const views = { home: [-0.62, -0.94, 1], base: [0, -1, 0.00001], side: [-1, 0, 0] };

const finishes = {
  shell:   [0xededed, 0.46],
  seal:    [0x555555, 0.74],
  dark:    [0x393939, 0.55],
  rubber:  [0x282828, 0.85],
  metal:   [0x999999, 0.35, 0.75],
  clear:   [0x292929, 0.16],
  liner:   [0x767676, 0.62],
  wire:    [0x505050, 0.56],
  pack:    [0x2b2b2b, 0.43, 0.28],
  body:    [0xdddddd, 0.63],
  button:  [0x555555, 0.49],
  edge:    [0xababab, 0.56],
  witness: [0x444444, 0.48]
};

async function unpack() {
  const [manifest, mesh] = await Promise.all([
    fetch(new URL('geometry.json', import.meta.url)),
    fetch(new URL('geometry.bin.gz', import.meta.url))
  ]);
  if (!manifest.ok || !mesh.ok) throw Error('Unable to load the assembly');
  const { sizes, poses, hull } = await manifest.json();
  // Some hosts serve .gz with Content-Encoding, in which case fetch already decoded it.
  const bytes = await mesh.arrayBuffer();
  const header = new Uint8Array(bytes, 0, 2);
  const buffer = header[0] === 0x1f && header[1] === 0x8b
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : bytes;
  let offset = 0;
  function read(Type, count) {
    const result = new Type(buffer, offset, 3 * count);
    offset += result.byteLength;
    return result;
  }
  const models = sizes.map(([vertices, triangles]) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(read(Float32Array, vertices), 3));
    geo.setAttribute('normal', new T.BufferAttribute(read(Float32Array, vertices), 3));
    geo.setIndex(new T.BufferAttribute(read(Uint32Array, triangles), 1));
    return geo;
  });
  if (offset !== buffer.byteLength) throw Error('Mismatched mesh data');
  return { geometry: models, poses, hull };
}

function studio(renderer, scene) {
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.64;
  pmrem.dispose();
  room.dispose();

  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const key = new T.SpotLight(0xfffdf9, 1400000, 0, 0.53, 0.12);
  key.position.set(-125, -780, 640);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { near:200, far:1350 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 16;
  key.shadow.blurSamples = 12;
  key.shadow.normalBias = 0.12;
  key.shadow.bias = -0.00013;
  const edge = new T.DirectionalLight(0xf9faff, 1.5);
  edge.position.set(-420, -160, -180);
  const top = new T.DirectionalLight(0xffffff, 1.8);
  top.position.set(350, 600, -170);
  scene.add(key, edge, top);

  // The zero datum is the inner glass surface. Receive only its soft shadow.
  const plane = new T.Mesh(new T.PlaneGeometry(680, 600),
    new T.ShadowMaterial({ opacity: 0.067, depthWrite: false }));
  plane.rotation.x = Math.PI / 2;
  plane.position.y = 0.1;
  plane.receiveShadow = true;
  scene.add(plane);
  return plane;
}

async function init() {
  if (!window.DecompressionStream || !canvas.getContext('webgl2', { alpha:true, antialias:true })) {
    notice.textContent = 'Open in a recent browser with WebGL 2 enabled.';
    return;
  }
  const { geometry, poses, hull: points } = await unpack();
  const renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias:true });
  const scene = new T.Scene();
  const glass = studio(renderer, scene);
  const materials = {};
  for (const [name, [color, roughness, metalness = 0]] of Object.entries(finishes)) {
    materials[name] = new T.MeshStandardMaterial({ color, roughness, metalness });
  }

  // CAD axes point right, towards the user and down from the glass.
  const model = new T.Group();
  model.rotation.x = Math.PI / 2;
  scene.add(model);
  const hull = points.map(([x,y,z]) => v(x,-z,y));
  const pivot = new T.Box3().setFromPoints(hull).getCenter(v());
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 3600);
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.output = GTAOPass.OUTPUT.Off;
  ao.updateGtaoMaterial({ radius: 12, thickness: 20, scale: 1.0, samples: 16 });
  ao.blendMaterial.uniforms.tDiffuse.value = ao.gtaoMap;
  ao.blendMaterial.uniforms.intensity.value = 0.4;
  const shade = new FullScreenQuad(ao.blendMaterial);
  const controls = new OrbitControls(camera, canvas);
  controls.minZoom = 0.4;
  controls.maxZoom = 15;
  controls.zoomToCursor = true;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.9;
  let width, height, scale, frame;
  let state = 'loaded';
  let hidden = false;

  // Render only on change. A pose change invalidates the light map, a drag does not.
  function draw() {
    frame = null;
    const pixelsPerMM = scale * camera.zoom;
    const length = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter(mm => mm*pixelsPerMM <= 112).pop() || 1;
    get('length').textContent = length + ' mm';
    get('ruler').style.width = length * pixelsPerMM + 'px';
    renderer.render(scene, camera);
    // Apply contact shading to the assembly, keeping the glass fully transparent.
    glass.visible = false;
    ao.render(renderer);
    glass.visible = true;
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    shade.render(renderer);
    renderer.autoClear = true;
    notice.hidden = true;
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  // Use every pose, including any partly removed pack, for repeatable scale.
  function fit(recenter = false) {
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    const bounds = new T.Box3();
    for (const p of hull) bounds.expandByPoint(p.clone().applyMatrix4(camera.matrixWorldInverse));
    const span = bounds.getSize(v());
    const help = get('help').offsetHeight ? 30 : 0;
    scale = Math.min(0.88 * width / span.x, 0.90 * (height - help) / span.y);
    camera.right = width / (2 * scale);
    camera.left = -camera.right;
    camera.top = (height - help) / (2 * scale);
    camera.bottom = -(height + help) / (2 * scale);
    camera.updateProjectionMatrix();
    if (recenter) {
      const center = bounds.getCenter(v());
      center.z = 0;
      center.applyQuaternion(camera.quaternion);
      controls.target.add(center);
      camera.position.add(center);
    }
    controls.update();
    queue();
  }
  function preset(name) {
    camera.zoom = 1;
    camera.position.copy(v(...views[name]).setLength(1150).add(pivot));
    controls.target.copy(pivot);
    fit(true);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio * 1.4, Math.sqrt(6e6 / (width * height))));
    renderer.setSize(width, height, false);
    ao.setSize(width, height);
  }

  function pose() {
    model.clear();
    let count = 0;
    for (const part of poses[state]) {
      if (hidden && !part.ref) continue;
      if (!materials[part.mat]) throw Error('No finish for ' + part.mat);
      const mesh = new T.Mesh(geometry[part.mesh], materials[part.mat]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = part.name;
      count += mesh.geometry.index.count / 3;
      model.add(mesh);
    }
    canvas.dataset.triangles = count;
    get('mount').setAttribute('aria-pressed', String(hidden));
    get('mount').querySelector('span').textContent = hidden ? 'Show mount' : 'Hide mount';
    for (const btn of get('states').children) {
      btn.setAttribute('aria-pressed', String(btn.dataset.state === state));
    }
    renderer.shadowMap.needsUpdate = true;
    queue();
  }

  for (const key of Object.keys(poses)) {
    const btn = document.createElement('button');
    btn.textContent = states[key];
    btn.dataset.state = key;
    btn.onclick = () => { state = key; pose(); };
    get('states').append(btn);
  }
  for (const btn of get('cameras').children) btn.onclick = () => preset(btn.dataset.view);
  get('mount').onclick = () => { hidden = !hidden; pose(); };
  controls.addEventListener('change', queue);
  canvas.onkeydown = event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const angle = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const step = Math.PI / 18;
    switch (event.key) {
      case 'Home': preset('home'); return;
      case 'ArrowDown': angle.phi += step; break;
      case 'ArrowUp': angle.phi -= step; break;
      case 'ArrowLeft': angle.theta -= step; break;
      case 'ArrowRight': angle.theta += step; break;
      case '+': case '=': camera.zoom = Math.min(controls.maxZoom, camera.zoom * 1.25); break;
      case '-': camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.25); break;
      default: return;
    }
    event.preventDefault();
    camera.position.setFromSpherical(angle.makeSafe()).add(controls.target);
    camera.updateProjectionMatrix();
    controls.update();
    queue();
  };
  new ResizeObserver(() => {
    if (width === canvas.clientWidth && height === canvas.clientHeight) return;
    resize();
    fit();
  }).observe(canvas);
  resize();
  preset('home');
  pose();
}

init().catch(error => {
  notice.textContent = 'The assembly could not be opened. Try a recent desktop browser with WebGL 2.';
  console.error(error);
});
