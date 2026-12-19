import * as orbit from './orbit.js';
import { parts, specs, steps } from './text.js';

const $ = (id) => document.getElementById(id);
const poses = {
  loaded: [
    'Closed',
    'The inspection window shows the latch pin. The pin can miss the hole even when the slider looks closed.',
  ],
  park: ['Unplug', 'The clamp slides 18 mm to the left. A loose grip can leave the plug connected.'],
  open: ['Open', 'The tray swings through 28°. A pin at each hinge limits its travel.'],
  tip: ['Lift', 'The near end of the test block lifts 11° to clear the lip of the tray.'],
  out: [
    'Slide out',
    'The block slides 92 mm along a 17° incline. Pulling it straight along the tray would catch the lip.',
  ],
  empty: ['Empty', 'The tray closes over the empty space. The plug stays parked on the left.'],
};
const state = {
  mode: 'assembly',
  part: 'Saddle',
  plate: '02-Saddle',
  pose: 'open',
  explode: 82,
  cam: 'iso',
  hw: true,
  context: false,
  reveal: false,
  dims: false,
  step: 1,
  highlight: null,
};
let model, plates, references;
const two = (n) => String(n).padStart(2, '0');
const fields = (entries) =>
  `<div class="fields">${entries.map(([value, label]) => `<div><b>${value}</b>${label}</div>`).join('')}</div>`;
const heading = (caption, title, description) =>
  `<div><div class="overline">${caption}</div><h2>${title}</h2><p>${description}</p></div>`;
const note = (title, text) => `<div><h3>${title}</h3><p>${text}</p></div>`;
const check = (id, label) =>
  `<label>${label}<input id="${id}" type="checkbox" ${state[id] ? 'checked' : ''}></label>`;
const option = (value, label, selected) =>
  `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`;

async function readGeometry(file) {
  const response = await fetch(file);
  if (!response.ok) throw Error('Geometry unavailable');
  // The host may serve compressed files with automatic HTTP decompression.
  const body = await response.blob();
  const header = new Uint8Array(await body.slice(0, 2).arrayBuffer());
  if (header[0] !== 0x1f || header[1] !== 0x8b) return new Response(body).json();
  const stream = body.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function pick(key) {
  if (state.mode === 'plate' && key) return showPart(key);
  if (!['assembly', 'explode'].includes(state.mode)) return;
  state.highlight = key;
  orbit.mark(key);
  const selected = $('selection');
  selected.textContent = '';
  if (!key) return;
  const id = model.instances[key]?.file;
  if (id) selected.innerHTML = `<button data-show="${id}">Inspect ${parts[id][0].toLowerCase()} ↗</button>`;
  else if (model.instances[key]?.kind === 'hardware')
    selected.textContent = key.startsWith('Pad') ? 'Clamp pad' : 'Hardware';
  else if (key === 'Plug') selected.textContent = 'Dummy plug';
  else
    selected.textContent =
      { mini: 'Starlink Mini', rail: 'Roof rail', cup: 'Suction cup', wire: 'Cable', wirepark: 'Cable' }[
        references?.[key]?.group
      ] || 'Battery mockup';
}

function showPart(id) {
  state.part = id;
  const choices = model.parts[id].plate;
  if (!choices.includes(state.plate)) state.plate = choices.at(-1);
  change('part');
}
function change(mode) {
  if (mode === 'part' && state.mode === 'plate' && !model.parts[state.part].plate.includes(state.plate)) {
    state.part = plates[state.plate].items[0].key;
  }
  if (mode === 'assembly' && state.mode === 'build') state.pose = 'loaded';
  if (mode === 'build') state.hw = true;
  state.mode = mode;
  state.cam = mode === 'plate' ? 'top' : 'iso';
  state.dims = mode === 'part';
  render();
  if ($('stage').getBoundingClientRect().top < 0) $('viewer').scrollIntoView({ block: 'start' });
}
function press(attr, value) {
  document
    .querySelectorAll(`.modes [data-${attr}], .switch [data-${attr}]`)
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
}
function view(id) {
  state.cam = id;
  orbit.fit(id);
  press('cam', id);
}
function details() {
  const { mode, pose, part, plate, step, context, reveal, explode } = state;
  if (mode === 'part') {
    const record = model.parts[part];
    const [title, desc, fit, orientation] = parts[part];
    const options = Object.entries(parts)
      .map(([id, [name]]) =>
        option(id, model.parts[id].plate.map((p) => p.slice(0, 2)).join('/') + ' · ' + name, part),
      )
      .join('');
    return (
      `<select id="part" aria-label="Part">${options}</select>` +
      heading(
        plate.startsWith('00')
          ? 'Fit test'
          : `Plate ${plate.slice(0, 2)} · ${record.instances.length} in assembly`,
        title,
        desc,
      ) +
      fields(record.size.map((value, i) => [Number(value.toFixed(2)), 'XYZ'[i] + ' · mm'])) +
      note('Fit', fit) +
      note('Print orientation', orientation) +
      `<button class="next" data-mode="plate">View plate ${plate.slice(0, 2)} →</button>`
    );
  }
  if (mode === 'plate') {
    const record = plates[plate];
    const keys = Object.keys(plates);
    const [title, description] = specs[keys.indexOf(plate)];
    const options = keys.map((key, i) => option(key, two(i) + ' · ' + specs[i][0], plate)).join('');
    const counts = {};
    for (const { key } of record.items) counts[key] = (counts[key] || 0) + 1;
    const items = Object.entries(counts)
      .map(([key, count]) => `<button data-show="${key}">${parts[key][0]} × ${count}</button>`)
      .join('');
    const minutes = Math.round(record.seconds / 60);
    return (
      `<select id="plate" aria-label="Build plate">${options}</select>` +
      heading(
        'Plate ' + plate.slice(0, 2) + ' · PETG',
        title,
        `${record.infill} infill · 3 walls · 0.20 mm layers`,
      ) +
      fields([
        [record.grams.toFixed(2) + ' g', 'Material'],
        [Math.floor(minutes / 60) + 'h ' + two(minutes % 60) + 'm', 'Estimate'],
        [record.layers, 'Layers'],
      ]) +
      `<div class="items">${items}</div><p>${description}</p>` +
      note(
        'Layout study only',
        'The slicer flagged startup and shutdown commands. Do not send these projects to a printer.',
      )
    );
  }
  if (mode === 'build') {
    const buttons = steps
      .map(
        ([name], i) => `<button data-step="${i + 1}" aria-label="Stage ${i + 1}, ${name}">${i + 1}</button>`,
      )
      .join('');
    return (
      `<div id="steps" class="switch">${buttons}</div>` +
      heading(`Stage ${two(step)} of 07`, ...steps[step - 1]) +
      '<p>New components appear in bronze.</p>' +
      (step === steps.length
        ? '<button class="next" data-mode="assembly">View assembly →</button>'
        : `<button class="next" data-step="${step + 1}">Next stage →</button>`)
    );
  }
  const hardware = check('hw', 'Hardware and pads');
  if (mode === 'explode') {
    return (
      heading(
        'R06 · Parts',
        'Exploded view',
        'Drag the slider to separate the groups. Select a part to open its details.',
      ) +
      `<div><label for="explode">Separation <output id="amount">${explode}%</output></label><input id="explode" type="range" min="0" max="100" value="${explode}"></div>` +
      hardware +
      note(
        'Hardware',
        'The model includes 26 screws, eight nuts and two pads. The dark shapes stand in for the plug and battery.',
      ) +
      '<button class="next" data-step="1">View assembly stages →</button>'
    );
  }
  const buttons = Object.entries(poses)
    .map(([id, [title]]) => `<button data-pose="${id}">${title}</button>`)
    .join('');
  return (
    heading(
      'R06 · Motion',
      'Battery removal',
      'A light test block stands in for the battery. Select a position to see how it clears the tray.',
    ) +
    `<div class="switch" id="poses">${buttons}</div>` +
    note(...poses[pose]) +
    `<div>${hardware}${check('context', 'Mini, suction cups and cable')}${context ? check('reveal', 'Hide cover to expose cable') : ''}<p id="overlayStatus" role="status"></p></div>` +
    (context
      ? note(
          'Placement study',
          reveal
            ? 'The cable path assumes a 5 m cable, 5 mm across. The fit remains untested.'
            : 'A 6.5 mm gap separates the rails and backplate. The model has no independent fall restraint.',
        )
      : fields([
          [17, 'Parts'],
          [13, 'Shapes'],
          [36, 'Hardware'],
        ]))
  );
}

function render(keepCamera = false) {
  const { mode, pose, step, cam, dims } = state;
  state.highlight = null;
  $('selection').textContent = '';
  $('properties').innerHTML = details();
  $('stamp').textContent =
    {
      assembly: 'R06',
      explode: 'Exploded',
      build: 'Stage ' + two(step),
      part: 'Part',
      plate: 'Plate ' + state.plate.slice(0, 2),
    }[mode] + ' / mm';
  $('dims').hidden = mode === 'explode' || mode === 'build';
  $('dims').setAttribute('aria-pressed', String(dims));
  document.querySelector('[data-cam=seat]').hidden = mode !== 'assembly';
  for (const [key, value] of Object.entries({ mode, pose, step, cam })) press(key, value);
  orbit.assemble(state, keepCamera, references);
}

async function toggleContext(input) {
  if (input.checked && !references) {
    input.disabled = true;
    $('overlayStatus').textContent = 'Loading device and cable…';
    try {
      references = await readGeometry('reference.json.gz');
    } catch {
      if (!input.isConnected) return;
      $('overlayStatus').textContent = 'Overlay unavailable. Select it again to retry.';
      input.disabled = input.checked = false;
      return;
    }
    if (!input.isConnected) return;
  }
  state.context = input.checked;
  state.reveal = false;
  render();
  $('context').focus({ preventScroll: true });
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { mode, cam, show, pose, step } = button.dataset;
  if (mode) change(mode);
  else if (cam) view(cam);
  else if (show) showPart(show);
  else if (pose) {
    state.pose = pose;
    render(true);
    document.querySelector(`[data-pose="${pose}"]`).focus({ preventScroll: true });
  } else if (step) {
    state.step = Number(step);
    change('build');
    document.querySelector(`#steps [data-step="${step}"]`).focus({ preventScroll: true });
  } else if (button.id === 'reset') view(state.mode === 'plate' ? 'top' : 'iso');
  else if (button.id === 'dims') {
    state.dims = !state.dims;
    $('dims').setAttribute('aria-pressed', String(state.dims));
    view(state.cam);
  }
});
$('properties').addEventListener('change', ({ target }) => {
  if (target.id === 'part') showPart(target.value);
  else if (target.id === 'plate') {
    state.plate = target.value;
    change('plate');
  } else if (target.id === 'context') return toggleContext(target);
  else if (target.type === 'checkbox') {
    state[target.id] = target.checked;
    render(true);
  }
  $(target.id)?.focus({ preventScroll: true });
});
$('properties').addEventListener('input', ({ target }) => {
  if (target.id !== 'explode') return;
  state.explode = Number(target.value);
  $('amount').textContent = state.explode + '%';
  orbit.assemble(state, true);
});
async function start() {
  $('message').textContent = 'Loading the model…';
  try {
    model = await readGeometry('geometry.json.gz');
    plates = model.plates;
    if (!orbit.init(model, pick, view)) {
      $('message').textContent = 'This model needs WebGL 2. Enable hardware acceleration to explore it.';
      return;
    }
    $('viewer').hidden = false;
    render();
    $('status').hidden = true;
    new ResizeObserver(() => orbit.fit(state.cam)).observe($('stage'));
  } catch (error) {
    console.error(error);
    $('viewer').hidden = true;
    $('message').textContent =
      'Unable to load the model. Reload the page in a browser with WebGL 2 and gzip support.';
  }
}
start();
