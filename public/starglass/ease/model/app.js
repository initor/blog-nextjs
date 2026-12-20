import * as T from '/starglass/screwless/model/three.min.js';
import { OrbitControls, GTAOPass, FullScreenQuad, RoomEnvironment } from '/starglass/screwless/model/three.min.js';

const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const notice = get('notice');
const menu = get('parts');
const v = (...args) => new T.Vector3(...args);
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
  const { sizes, models: poses, corner } = await manifest.json();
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
    geo.computeBoundingBox();
    return geo;
  });
  if (offset !== buffer.byteLength) throw Error('Mismatched mesh data');
  // The CAD export gives one Z displacement per vertex of the flexible tongue.
  const spring = models[poses.detail.find(p => p.name === 'Fork_Tongue').mesh];
  if (spring.attributes.position.count !== corner.weights.length) throw Error('Mismatched fork profile');
  const delta = new T.BufferAttribute(new Float32Array(corner.weights.length * 3), 3);
  corner.weights.forEach((z, i) => delta.setZ(i, z));
  spring.morphTargetsRelative = true;
  spring.morphAttributes.position = [delta];
  return { geometry: models, poses, corner };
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
}

async function init() {
  if (!window.DecompressionStream || !canvas.getContext('webgl2', { alpha:true, antialias:true })) {
    notice.querySelector('span').textContent = 'Open in a recent browser with WebGL 2 enabled.';
    return;
  }
  const data = await unpack();
  const { geometry, poses, corner } = data;
  const renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias:true });
  const scene = new T.Scene();
  studio(renderer, scene);
  const materials = {};
  for (const [name, [color, roughness, metalness = 0]] of Object.entries(finishes)) {
    materials[name] = new T.MeshStandardMaterial({ color, roughness, metalness });
  }

  // CAD axes point right, towards the user and down from the glass.
  const model = new T.Group();
  model.rotation.x = Math.PI / 2;
  scene.add(model);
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
  let width, height, scale, frame, current, selected;
  const spread = document.querySelector('input');
  const guide = document.querySelector('aside');
  // Bench views face the shell. Glass views reveal the captive rails on the other side.
  const bench = [-0.82,0.78,-1.16];
  const above = [0.72,0.94,1.15];
  const cup = {
    parts:/^(Cup_Ball|Cut_Saddle_RB|Fork_)/, active:/^Fork_/,
    view:[-0.42,0.4,1.2], benchSide:true, clip:'seat', open:100,
    labels:['Apart','Seated']
  };
  const dock = {
    parts:/^(Cup_Ball|Saddle_RB|Cut_Frame|Fork_)/, active:/^Fork_/,
    view:[-1.15,0.85,0.74], benchSide:true, clip:'dock', open:15,
    labels:['Apart','Docked']
  };
  const catalog = {
    all: {view:bench},
    exploded: { open:100, view:bench },
    print: { filter:p => !p.ref, open:48, view:bench },
    reference: { filter:p => p.ref, open:25, view:bench, tip:'YiePhiot cup dimensions are estimates' },
    cup,
    frame: {
      parts:/^(Rail_|Spine_R)/, active:/^Spine/, view:[1.25,1,0.58], open:85,
      tip:'Rail and post section · One rail captures two posts.',
      shifts:{ Rail_Frame:[0,0,12], Rail_Shell:[0,0,39], Spine_R:[0,0,-11] },
    },
    hinge: {
      parts:/^Pivot_/, active:/Door/, view:[-0.65,0.85,1.1], open:75,
      tip:'Hinge section · The frame holds the axle in its seat.',
      shifts:{ Pivot_Frame:[0,0,-30], Pivot_Door:[0,0,-14] },
    },
    latch: {
      parts:/^(Button|Cap|Eyes)$/, active:/^Button/, view:[0.46,0.97,1.22], open:80,
      tip:'One bar moves both pins into the door.',
      shifts:{ Cap:[0,24,0], Eyes:[0,-31,0] },
    },
    plug: {
      parts:/^(Grip|Plug|Mask)$/, active:/^Mask/, view:bench, open:80,
      tip:'The stop lifts out with the grip parked.', parked:true,
      shifts:{ Mask:[0,0,45], Grip:[-33,0,0] },
    },
    release: {
      parts:/^(?!Wire)/, exchange:true, open:54, view:[-1.22,-0.42,1.0], active:/^(Door|Grip|Cap)$/,
    },
  };
  const cover = Object.fromEntries(['Shell', 'Door', 'Cap', 'Button'].map(key => [key, [0,0,100]]));
  const parked = { Spine_L:[0,10,0], Spine_R:[0,-10,0] };
  const steps = [
    ['Seat the door', 'Rest the shell on its rim. Lower the door from the glass side with the oval toward the plug. Keep it supported until the frame captures both axles.',
      {parts:/^(Door|Shell)$/, active:/Door/, view:above, shifts:{Door:[0,0,-80]}, open:65}],
    ['Fit the latch', 'With the door slightly open, fit the slots over the hooks and slide the bar left. Seat the cap. Check its two shoulders, then close the door and check both pins.',
      {parts:/^(Door|Shell|Button|Cap)$/, active:/Button|Cap/, view:above, open:55}],
    ['Seat the spring pads', 'PLA trial. Start one pad at a time from the glass side. Both hooks should open past the frame. Stop if either stays bent or the mock Mini rocks on the four rings.',
      {parts:/^(Frame|Mini|Pad)/, active:/^Pad/, view:above, open:67}],
    ['Park the rails', 'Face the lips inward. Fit each rail over both heads. Press the pad outward and slide 8 mm. Both windows must be clear on each side.',
      {parts:/^(Frame|Mini|Pad|Spine)/, active:/Spine/, view:above, start:parked, fixed:true}],
    ['Fit the plug', 'Seat the plug in the grip. Feed it 46 mm to the right. Lower the stop over the cable with its wing pointing left. Slide the grip 11 mm left to park it.',
      {parts:/^(Frame|Grip|Plug|Mask)$/, active:/Grip|Mask/, view:bench, shifts:{Grip:[-46,0,0],Plug:[-46,0,0],Mask:[0,0,65]}, open:70}],
    ['Wind the cable', 'Each turn has its own seat on both sides. Leave slack for the return. The modeled DC plug catches on the Mini during withdrawal. Stop before fitting real hardware.',
      {parts:/^(Frame|Grip|Plug|Mask|Wire)/, active:/^WirePark_Cable/, view:bench, parked:true}],
    ['Lower the shell', 'Support the closed door. Guide the four posts into the windows. Check each head before turning the assembly over.',
      {parts:/^(?!Battery|Cups|Gate|Saddle)/, active:/Shell/, start:parked, parked:true, shifts:cover, travel:['Seated','Apart',100], view:bench, open:68}],
    ['Lock each rail', 'Press each pad outward, slide the rail 10 mm, then let go. Check all four heads between their marks. A rail can click even with a post missing.',
      {parts:/^(?!Battery|Cups|Gate|Saddle)/, active:/Spine/, view:above, parked:true, start:parked,
       rails:['Spine_L','Spine_R'], shifts:{Spine_R:[0,10,0],Spine_L:[0,-10,0]}, travel:['Parked','Locked',10], open:35}],
    ['Seat the ball', 'The YiePhiot model assumes a 17 mm ball. Off the frame, support the cup and lower the saddle over the ball. Slide the fork level under the ball. This cutaway shows how the heel closes the pocket.',
      {...cup, open:56}],
    ['Dock the corner', 'An empty fork can click. Look for the ball in the arch and a tip in each window. Slide the corner into the frame. Check the pad returns and the lever and tab stay clear.',
      dock],
    ['Take the battery', 'Support the mock battery. Park the plug, release the latch and lower the door. Lift clear of the lip, draw forward and lower. Close the empty door and leave the plug parked.',
      catalog.release],
    ['Park each rail', 'Support the assembly with the glass side up. Press one pad, slide to the stop and release. Repeat on the other side. Check every head through its window.',
      {parts:/^(?!Battery)/, active:/Spine/, view:above, parked:true,
       rails:['Spine_R','Spine_L'], shifts:parked, travel:['Locked','Parked',10], open:80}],
    ['Lift the shell', 'Keep the door flush and supported while lifting the shell straight off. The rails stay on the frame. Rest the shell on its rim with support under the door.',
      {parts:/^(?!Battery)/, active:/Shell|Button|Cap|Door/, view:bench, start:parked, parked:true, shifts:cover, travel:['Joined','Open',100], open:78}],
    ['Lift the cable stop', 'Pinch the wing and lift. Free the winding, move the grip another 35 mm left and lift out the plug. Removal at the Mini end is still unresolved.',
      {parts:/^(Frame|Mask|Grip|Plug|Wire|Spine)/, active:/Mask/, view:bench, start:parked, parked:true, shifts:{Mask:[0,0,50]}, travel:['Seated','Free',50], open:82}],
    ['Free each corner', 'Support the cup. Press the glass-side pad and slide out. Ease off after 1.5 mm. Once clear of the frame, press the opposite catch, withdraw the fork and lift the saddle off the ball.',
      {...dock, active:/^Fork_Tongue/, benchSide:false, view:[-0.8,0.85,1.1], clip:'release', labels:['Docked','Free'], open:20}],
    ['Separate the rest', 'For full teardown, slide each rail another 8 mm. Free the Mini and pads. Support the door. Squeeze both cap shoulders with narrow jaws and remove the bar before lifting the door.',
      {filter:p => !p.ref, open:100}],
  ];
  const labels = {
    Gate:'Fork', Saddle:'Ball saddle', Spine:'Rail', Mask:'Cable stop', Grip:'Plug grip',
    Cap:'Button cap', Button:'Latch bar', Door:'Battery door', Pad:'Spring pad',
  };
  for (const {name, ref} of poses.scene) {
    if (ref) continue;
    const [kind, suffix] = name.split('_');
    const title = (labels[kind] || kind) + (suffix ? ' ' + suffix : '');
    get('pieces').append(new Option(title, name));
    catalog[name] = {parts:new RegExp('^' + name + '$')};
    if (kind === 'Pad') {
      Object.assign(catalog[name], {
        benchSide:true, view:[0.5,0.9,-1.15], tip:'PLA spring pad trial · Fit and springback untested',
      });
    }
  }

  function draw() {
    frame = null;
    if (!width || !height) return;
    const pixels = scale * camera.zoom;
    const unit = 10 ** Math.floor(Math.log10(90 / pixels));
    const length = unit * (unit * 5 * pixels < 90 ? 5 : unit * 2 * pixels < 90 ? 2 : 1);
    get('length').textContent = +length.toPrecision(2) + ' mm';
    get('ruler').style.width = length * pixels + 'px';
    renderer.render(scene, camera);
    ao.render(renderer);
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    shade.render(renderer);
    renderer.autoClear = true;
    notice.hidden = true;
    canvas.dataset.ready = 'true';
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function fit() {
    if (!width || !height || !model.children.length) return;
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    model.updateMatrixWorld();
    const bounds = new T.Box3(), transform = new T.Matrix4();
    for (const child of model.children) {
      transform.multiplyMatrices(camera.matrixWorldInverse, child.matrixWorld);
      bounds.union(child.geometry.boundingBox.clone().applyMatrix4(transform));
    }
    const span = bounds.getSize(v());
    const center = bounds.getCenter(v()).applyMatrix4(camera.matrixWorld);
    camera.position.sub(controls.target).add(center);
    controls.target.copy(center);
    scale = Math.min(width / span.x, height / span.y) * 0.9;
    camera.right = width / (2 * scale);
    camera.left = -camera.right;
    camera.top = height / (2 * scale);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    controls.update();
    queue();
  }
  function preset() {
    camera.zoom = 1;
    camera.position.copy(v(...(current.view || [-0.66,-0.94,1])).setLength(1150).add(controls.target));
    fit();
  }

  // Spacing is illustrative except for the measured motions below.
  function offset(name) {
    const [kind, station] = name.split('_');
    const side = station?.startsWith('L') ? -1 : 1;
    if (selected === 'all' || selected === 'exploded') {
      const lead = [-190,-134,30];
      const outside = {
        Door:[0,0,315], Shell:[0,0,180], Battery:[166,100,212],
        Button:[38,82,180], Cap:[38,132,180], Wire:lead, Plug:lead,
        Mask:[-163,82,134], Grip:[-116,103,100],
      };
      if (outside[kind]) return outside[kind];
    }
    return {
      Saddle:[side * 82,0,-16], Gate:[side * 22,0,-16],
      Pad:[0,0,-64], Spine:[side * 36,-10 * side,-58],
      Cap:[0,78,83], Button:[-18,37,83], Door:[0,0,201],
      Mask:[-58,0,80], Grip:[-32,0,62], Frame:[0,0,-24], Shell:[0,0,83],
      Mini:[0,0,-120], Battery:[0,0,126], Wire:[0,0,26], Plug:[0,0,26],
      WirePark:[0,0,26], Cups:[0,0,-66],
    }[kind] || [0,0,0];
  }

  const clamp = n => Math.max(0, Math.min(1, n));
  // Hinge origin, stroke and extraction follow the Ease 02 CAD motion audit.
  function exchange(child, percent) {
    const phase = (a, b) => clamp((percent - a) / (b - a));
    const part = child.name.split('_')[0];
    if (part === 'Plug' || part === 'Grip') {
      child.position.x = -11 * phase(0, 14);
    } else if (part === 'Button' || part === 'Cap') {
      child.position.x = 10 * phase(14, 24);
    } else if (part === 'Door' || part === 'Battery') {
      const origin = v(0,48,102.5);
      child.rotation.x = Math.PI * 54 / 180 * phase(24, 54);
      child.position.copy(origin).sub(origin.clone().applyQuaternion(child.quaternion));
      if (part === 'Battery') {
        const normal = -20 * phase(54, 61) + 110 * phase(82, 100);
        const along = 114 * phase(61, 82);
        child.position.add(v(0,along,normal).applyQuaternion(child.quaternion));
      }
    }
  }

  // Each integer slider value has a sampled CAD pose. The two catches
  // share one spring, first riding under the saddle, then over the frame.
  function cornerPose(clip, d) {
    const sample = corner[clip][d];
    const seating = clip === 'seat';
    const [lift, feed, bend] = seating ? sample : [0,0,sample[1]];
    for (const child of model.children) {
      const fork = child.name.startsWith('Fork_');
      const x = seating ? (fork ? feed : 0) : (child.name === 'Cut_Frame' ? 0 : sample[0]);
      child.position.set(x, 0, child.name === 'Cup_Ball' ? 0 : lift);
      if (child.name === 'Fork_Tongue') child.morphTargetInfluences[0] = bend;
    }
    if (seating) {
      if (d === 100) return 'The heel sits under the ball · Fit unverified';
      return d < 48 ? 'Lower the saddle · ' + (48 - lift) + ' mm'
        : 'Slide the fork · ' + (44 + feed).toFixed(1) + ' mm';
    }
    if (clip === 'release' && d <= 20) return 'Press the glass-side pad';
    return (clip === 'dock' ? 'Slide in · ' : 'Slide out · ')
      + (clip === 'dock' ? 16 - sample[0] : sample[0]).toFixed(1) + ' mm';
  }

  function pose() {
    const d = spread.valueAsNumber;
    if (selected === 'all' || selected === 'exploded') {
      const next = d === 100 ? 'exploded' : 'all';
      if (selected !== next) {
        selected = menu.value = next;
        get('done').hidden = next === 'all';
        history.replaceState(null, '', location.pathname + location.search + (next === 'all' ? '' : '#exploded'));
        canvas.dataset.view = next;
      }
    }
    const cornerTip = current.clip && cornerPose(current.clip, d);
    if (!current.clip) {
      for (const child of model.children) {
        if (current.exchange) {
          exchange(child, d);
        } else {
          const progress = current.rails ? clamp(d / 50 - current.rails.indexOf(child.name)) : d / 100;
          child.position.fromArray(current.start?.[child.name] || [0,0,0]);
          child.position.addScaledVector(child.userData.delta, progress);
        }
      }
    }
    let tip = cornerTip || current.tip || (d && !get('range').hidden
      ? 'Exploded spacing is illustrative' : 'Drag to orbit · Shift-drag to pan · Scroll to zoom');
    let value = cornerTip || d + '%';
    if (current.exchange) {
      const cue = d === 0 ? 'Closed' : d <= 14 ? 'Park the plug' : d <= 24 ? 'Release the door'
        : d <= 54 ? 'Lower the door' : d <= 61 ? 'Clear the lip' : d <= 82 ? 'Draw forward' : 'Lower the battery';
      tip = cue + ' · Flexible cable omitted';
      value = cue + ', ' + value;
    } else if (current.travel) {
      const progress = current.rails ? (d <= 50 ? d : d - 50) / 50 : d / 100;
      const cue = current.rails ? (d <= 50 ? 'First rail' : 'Second rail') + ' · ' : '';
      tip = value = cue + (current.travel[2] * progress).toFixed(1) + ' mm';
    }
    get('start').setAttribute('aria-pressed', String(d === 0));
    get('end').setAttribute('aria-pressed', String(d === 100));
    spread.setAttribute('aria-valuetext', value);
    get('help').textContent = tip;
    renderer.shadowMap.needsUpdate = true;
    fit();
  }
  function resize() {
    if (width === canvas.clientWidth && height === canvas.clientHeight) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio * 1.35, Math.sqrt(4e6 / (width * height))));
    renderer.setSize(width, height, false);
    ao.setSize(width, height);
    fit();
  }

  let returnTo = 'all';
  function show(key) {
    const page = /^assembly(?:-(\d+))?$/.exec(key);
    const index = page ? Math.min(steps.length - 1, Math.max(0, Number(page[1] || 1) - 1)) : -1;
    if (!page && !Object.hasOwn(catalog, key)) key = 'all';
    selected = key;
    menu.value = page ? 'assembly' : key;
    guide.hidden = !page;
    if (page) {
      const [title, how, config] = steps[index];
      current = config;
      get('step').textContent = String(index + 1).padStart(2, '0') + ' / ' + steps.length;
      document.querySelector('h2').textContent = title;
      get('instruction').textContent = how;
      get('previous').disabled = index === 0;
      get('previous').onclick = () => show('assembly-' + index);
      get('next').onclick = () => show(index + 1 === steps.length ? 'all' : 'assembly-' + (index + 2));
      get('next').textContent = index + 1 === steps.length ? 'Finish' : 'Next →';
      guide.scrollTop = 0;
    } else {
      current = catalog[key];
    }
    get('done').hidden = key === 'all';
    const hash = key === 'all' ? '' : '#' + key;
    if (hash !== location.hash) history.replaceState(null, '', location.pathname + location.search + hash);
    const state = current.parked ? poses.parked : poses.scene;
    const list = current.clip || ['frame','hinge','latch'].includes(key) ? state.concat(poses.detail) : state;
    model.clear();
    model.rotation.x = current.benchSide || current.view === bench ? -Math.PI / 2 : Math.PI / 2;
    for (const item of list) {
      if (current.parts && !current.parts.test(item.name)) continue;
      if (current.filter && !current.filter(item)) continue;
      const hot = current.active?.test(item.name);
      const material = materials[hot ? 'button' : current.active && !item.ref ? 'body' : item.mat];
      const mesh = new T.Mesh(geometry[item.mesh], material);
      mesh.name = item.name;
      mesh.userData.ref = item.ref;
      const delta = current.shifts ? current.shifts[item.name] || [0,0,0] : offset(item.name);
      mesh.userData.delta = v(...delta);
      mesh.castShadow = mesh.receiveShadow = true;
      model.add(mesh);
    }
    canvas.dataset.parts = model.children.length;
    canvas.dataset.view = key;
    renderer.toneMappingExposure = model.children.length === 1 ? 0.81 : 0.95;
    const [start,end] = current.labels || current.travel || (current.exchange ? ['Closed','Removed'] : ['Assembled','Exploded']);
    get('start').textContent = start;
    get('end').textContent = end;
    spread.setAttribute('aria-label', current.exchange ? 'Battery removal' : current.labels || current.travel ? start + ' to ' + end : 'Exploded spacing');
    spread.value = current.open || 0;
    get('range').hidden = model.children.length < 2 || !!current.fixed;
    pose();
    resize();
    preset();
  }

  function back() {
    const key = returnTo;
    returnTo = 'all';
    show(key);
  }
  get('done').onclick = back;
  get('start').onclick = () => { spread.value = 0; pose(); };
  get('end').onclick = () => { spread.value = 100; pose(); };
  get('cameras').querySelector('button').onclick = preset;
  spread.oninput = pose;
  menu.onchange = () => {
    returnTo = 'all';
    show(menu.value);
  };
  canvas.ondblclick = event => {
    if (model.children.length === 1) return back();
    const ray = new T.Raycaster();
    ray.setFromCamera({ x:2 * event.offsetX / width - 1, y:1 - 2 * event.offsetY / height }, camera);
    const hit = ray.intersectObjects(model.children, false)[0];
    if (!hit || hit.object.userData.ref) return;
    const key = hit.object.name.replace(/^(Rail|Pivot|Cut)_/, '').replace(/^Fork_.+$/, 'Gate_RB').replace(/^Eyes$/, 'Door');
    if (!Object.hasOwn(catalog,key)) return;
    returnTo = selected;
    show(key);
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && selected !== 'all') back();
  });
  controls.addEventListener('change', queue);
  canvas.onkeydown = event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const angle = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const step = Math.PI / 18;
    switch (event.key) {
      case 'Home': event.preventDefault(); preset(); return;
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
  new ResizeObserver(resize).observe(canvas);
  function openDetail() {
    returnTo = 'all';
    show(location.hash.slice(1));
  }
  window.addEventListener('hashchange', openDetail);
  openDetail();
}

init().catch(error => {
  notice.querySelector('span').textContent = 'The assembly could not be opened. Try a browser with WebGL 2.';
  console.error(error);
});
