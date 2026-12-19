;(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const cues = [
    [
      '0°',
      'Support the tray',
      'Keep the power off. Support the tray from below. Put a padded catch tray under the test block.',
    ],
    [
      '18 mm',
      'Pull the plug',
      'Slide the plug to the left stop. The plug clamp can slip. Check that the plug clears the test block.',
    ],
    [
      '11 mm',
      'Slide the latch',
      'Push the tab 4 mm away from you. Slide it 11 mm to the left. Pull it back 4 mm.',
    ],
    ['28°', 'Open the tray', 'Lower the tray and the test block together. The lip prevents a straight pull.'],
    [
      '11°',
      'Lift the near end',
      'Hold the tray still. Use your other hand to lift the near end of the test block.',
    ],
    [
      '92 mm',
      'Remove the block',
      'Pull the block down at 17° to the horizontal. Leave the plug in place. The tab can move even if the latch misses the tray.',
    ],
  ]
  function watchVisibility(viewport, onChange, threshold = 0) {
    let inView = false
    const update = () => onChange(inView && !document.hidden)
    document.addEventListener('visibilitychange', update)
    new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio >= threshold
        update()
      },
      { threshold },
    ).observe(viewport)
  }

  function cabin(section) {
    const video = section.querySelector('video')
    // Leave native playback available when scripts are disabled.
    video.controls = false
    const controls = section.querySelector('.transport')
    const toggle = controls.querySelector('.toggle')
    const input = controls.querySelector('input')
    const views = [...controls.querySelectorAll('[data-view]')]
    let enabled = !reduced.matches
    let visible = false

    // Scrolling away pauses the film without undoing a deliberate stop.
    function sync() {
      if (enabled && visible) {
        video.play().catch((error) => {
          if (error.name !== 'AbortError') enabled = false
        })
      } else video.pause()
    }
    function render() {
      toggle.setAttribute('aria-pressed', String(!video.paused))
      toggle.setAttribute('aria-label', (video.paused ? 'Play' : 'Pause') + ' the cabin view')
      if (!video.paused) input.value = (video.currentTime / video.duration) * 100
      input.setAttribute('aria-valuetext', input.value + '%')
      for (const button of views) {
        button.setAttribute('aria-current', String(video.paused && input.value === button.dataset.position))
      }
    }
    function seek(percent) {
      enabled = false
      video.pause()
      input.value = percent
      // Stay inside the last frame at the right stop of the looping video.
      video.currentTime = Math.min(video.duration - 0.001, (video.duration * percent) / 100)
      render()
    }
    input.addEventListener('pointerdown', () => {
      enabled = false
      video.pause()
    })
    input.addEventListener('input', () => seek(input.valueAsNumber))
    for (const button of views) {
      button.addEventListener('click', () => seek(Number(button.dataset.position)))
    }
    toggle.addEventListener('click', () => {
      enabled = video.paused
      sync()
    })
    controls.querySelector('.replay').addEventListener('click', () => {
      video.currentTime = 0
      enabled = true
      sync()
    })
    video.addEventListener('play', render)
    video.addEventListener('pause', render)
    video.addEventListener('timeupdate', render)
    video.addEventListener('loadedmetadata', () => (controls.hidden = false))
    video.addEventListener('error', () => (controls.hidden = true))
    controls.hidden = !video.readyState
    reduced.addEventListener('change', () => {
      enabled = !reduced.matches
      sync()
    })
    watchVisibility(
      video,
      (inView) => {
        visible = inView
        sync()
      },
      0.25,
    )
  }

  // Click the scale to select a speed. Turn the rim or drag the center to fine-tune it.
  function speedDial(panel, onChange) {
    const knob = panel.querySelector('.dial')
    const face = knob.querySelector('svg')
    const input = knob.querySelector('input')
    const value = panel.querySelector('.value')
    const sweep = 135
    const max = Number(input.max)
    const count = max / Number(input.step)
    for (let i = 0; i <= count; i++) {
      const tick = document.createElementNS(face.namespaceURI, 'path')
      const major = i % 5 === 0
      tick.setAttribute('d', major ? 'M0 -31v-8' : 'M0 -31v-4')
      tick.setAttribute('stroke', major ? 'currentColor' : 'var(--hair)')
      tick.setAttribute('stroke-width', major ? '1.5' : '1.1')
      tick.setAttribute('transform', 'rotate(' + sweep * ((2 * i) / count - 1) + ')')
      face.append(tick)
    }
    function setSpeed(next) {
      // The native range input applies the same limits and steps to all input methods.
      input.value = next
      const speed = input.valueAsNumber
      knob.style.setProperty('--angle', sweep * ((2 * speed) / max - 1) + 'deg')
      value.textContent = speed + '×'
      input.setAttribute('aria-valuetext', speed ? speed + ' times normal speed' : 'Still')
      onChange(speed)
    }
    let drag
    function move(e) {
      if (!drag || drag.id !== e.pointerId) return
      if (!drag.radial) {
        const distance = e.clientX - drag.x + (drag.y - e.clientY)
        setSpeed(drag.start + distance / 100)
        return
      }
      const dx = e.clientX - drag.cx,
        dy = drag.cy - e.clientY
      if (Math.hypot(dx, dy) < 8) return
      const angle = (Math.atan2(dx, dy) * 180) / Math.PI
      // Do not jump between the end stops when the pointer crosses the bottom.
      if (Math.abs(angle) > sweep && Math.abs(angle - drag.angle) > 180) return
      drag.angle = angle
      setSpeed((max * (1 + angle / sweep)) / 2)
    }
    knob.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      input.focus({ preventScroll: true })
      const { x, y, width, height } = knob.getBoundingClientRect()
      const cx = x + width / 2,
        cy = y + height / 2
      const radial = Math.hypot(e.clientX - cx, e.clientY - cy) > width * 0.2
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        cx,
        cy,
        radial,
        angle: 0,
        start: input.valueAsNumber,
      }
      knob.setPointerCapture(e.pointerId)
      move(e)
    })
    knob.addEventListener('pointermove', move)
    knob.addEventListener('lostpointercapture', () => {
      drag = null
    })
    input.addEventListener('input', () => setSpeed(input.value))
    const reset = () => setSpeed(reduced.matches ? 0 : input.defaultValue)
    reduced.addEventListener('change', reset)
    reset()
    panel.hidden = false
    return setSpeed
  }

  // Each film has its own clock. Keep the unplayed part of a frame when
  // the dial turns, the page is hidden or the drawing leaves the viewport.
  function playback(film, { start = 0, next, duration, render }) {
    const viewport = film.querySelector('.frames')
    const strip = viewport.querySelector('img')
    const panel = film.querySelector('.speed')
    const toggle = film.querySelector('.toggle')
    let frame = start,
      speed = 0,
      resumeSpeed = Number(panel.querySelector('input').defaultValue),
      visible = false,
      timer,
      started,
      remaining

    function draw(n) {
      frame = n
      strip.style.top = -n * 100 + '%'
      remaining = duration(n)
      render(n)
    }
    function advance() {
      timer = undefined
      draw(next(frame))
      schedule(speed, visible)
    }
    function schedule(rate, inView) {
      if (timer !== undefined) {
        clearTimeout(timer)
        remaining = Math.max(0, remaining - (performance.now() - started) * speed)
        timer = undefined
      }
      speed = rate
      visible = inView
      if (!visible || !speed) return
      started = performance.now()
      timer = setTimeout(advance, remaining / speed)
    }
    draw(frame)
    const setSpeed = speedDial(panel, (rate) => {
      if (rate) resumeSpeed = rate
      schedule(rate, visible)
      if (toggle) {
        toggle.setAttribute('aria-pressed', String(rate > 0))
        toggle.setAttribute('aria-label', rate ? 'Pause the removal sequence' : 'Play the removal sequence')
      }
    })
    watchVisibility(viewport, (inView) => schedule(speed, inView))
    function playPause() {
      setSpeed(speed ? 0 : resumeSpeed)
    }
    if (toggle) toggle.addEventListener('click', playPause)
    return {
      get frame() {
        return frame
      },
      playPause,
      seek(n) {
        if (speed) setSpeed(0)
        draw(n)
      },
    }
  }

  function loop(film) {
    // The assembly strip has 19 exploded frames followed by 22 removal poses.
    // Each pose records pull, slide, press, opening angle, tilt and travel.
    const states = [
      [0, 0, 0, 0, 0, 0],
      [9, 0, 0, 0, 0, 0],
      [18, 0, 0, 0, 0, 0],
      [18, 0, 4, 0, 0, 0],
      [18, 5.5, 4, 0, 0, 0],
      [18, 11, 4, 0, 0, 0],
      [18, 11, 0, 0, 0, 0],
      ...[3, 8, 14, 20, 25, 28].map((a) => [18, 11, 0, a, 0, 0]),
      ...[3, 7, 11].map((a) => [18, 11, 0, 28, a, 0]),
      ...[10, 22, 40, 60, 78, 92].map((d) => [18, 11, 0, 28, 11, d]),
    ]
    // First show how the layers fit, then follow the removal study from its closed position.
    const seated = 19
    const last = seated + states.length - 1
    // This is an illustration of the bench test. The lifting distances in the
    // exploded view are for separation. Only the removal sequence uses test poses.
    function reading(frame) {
      const n = frame - seated
      if (frame === 0) return ['Exploded view', '17 parts']
      if (frame <= 6) return ['Backplate', '5 mm thick']
      if (frame <= 11) return ['Power cable', '5 m']
      if (n < 0) return ['Cable coil', '8 turns']
      if (n === 0) return ['Tray closed', '0°']
      const [pull, slide, press, open, tip, out] = states[n]
      if (n <= 2) return ['Plug travel', pull + ' mm']
      if (n === 3) return ['Thumb slide', press + ' mm']
      if (n <= 6) return ['Latch travel', slide + ' mm']
      if (n <= 12) return ['Tray angle', open + '°']
      if (n <= 15) return ['Battery tilt', tip + '°']
      return ['Battery travel', out + ' mm']
    }
    const holds = { 0: 1600, 6: 350, 11: 400, 19: 750, 21: 440, 25: 380, 31: 580, 34: 420, 40: 1250 }

    const label = film.querySelector('.phase')
    const measure = film.querySelector('.reading')
    let direction = 1
    playback(film, {
      next(frame) {
        if (frame === 0) direction = 1
        if (frame === last) direction = -1
        return frame + direction
      },
      duration(frame) {
        if (direction === -1 && frame > 0) return 80
        return holds[frame] || 110
      },
      render(frame) {
        const [part, value] = reading(frame)
        label.parentNode.style.setProperty('--travel', (frame * 100) / last + '%')
        label.textContent = part
        measure.textContent = value
      },
    })
  }

  function removal(film) {
    const controls = film.querySelector('.controls')
    const input = controls.querySelector('.scale input')
    const buttons = [...controls.querySelectorAll('[data-stop]')]
    const stops = buttons.map((b) => +b.dataset.stop)
    const holds = [1200, 1100, 1000, 1500, 1850, 2400]
    const viewport = film.querySelector('.frames')
    const last = stops.at(-1)
    let drag
    function render(frame) {
      // Space the named positions evenly while preserving all the intermediate poses.
      let segment = stops.findIndex((s) => s > frame) - 1
      if (segment < 0) segment = stops.length - 2
      const fraction = (frame - stops[segment]) / (stops[segment + 1] - stops[segment])
      input.value = Math.round((segment + fraction) * 6)
      const current = stops.findIndex((stop) => stop >= frame)
      buttons.forEach((b, i) => b.setAttribute('aria-current', String(i === current)))
      input.setAttribute(
        'aria-valuetext',
        buttons[current].textContent + ', frame ' + (frame + 1) + ' of ' + (last + 1),
      )
      const [number, label, line] = cues[current]
      film.querySelector('.cue .mono').textContent = number
      film.querySelector('h3').textContent = label
      film.querySelector('.instruction').textContent = line
    }
    const clock = playback(film, {
      start: reduced.matches ? 15 : 0,
      // Always show the instructions in removal order.
      next: (frame) => (frame + 1) % (last + 1),
      duration: (frame) => holds[stops.indexOf(frame)] || 125,
      render,
    })
    function seek(n) {
      clock.seek(Math.min(last, Math.max(0, Math.round(n))))
    }
    input.addEventListener('pointerdown', () => seek(clock.frame))
    input.addEventListener('input', () => {
      const t = +input.value
      const i = Math.min(stops.length - 2, Math.floor(t / 6))
      seek(stops[i] + (stops[i + 1] - stops[i]) * (t / 6 - i))
    })
    input.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      seek(clock.frame + (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1))
    })
    buttons.forEach((button, i) => button.addEventListener('click', () => seek(stops[i])))
    viewport.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return
      drag = { x: e.clientX, y: e.clientY, start: clock.frame }
      viewport.setPointerCapture(e.pointerId)
    })
    viewport.addEventListener('pointermove', (e) => {
      if (!drag || !e.isPrimary) return
      const dx = e.clientX - drag.x
      if (!drag.moved) {
        // A vertical scroll can drift sideways before the browser takes over.
        const dy = e.clientY - drag.y
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= 4) return
        if (Math.abs(dy) > Math.abs(dx)) {
          drag = null
          return
        }
        drag.moved = true
      }
      seek(drag.start + (dx * last * 1.45) / viewport.clientWidth)
    })
    viewport.addEventListener('pointerup', (e) => {
      if (drag && !drag.moved && e.isPrimary) clock.playPause()
    })
    viewport.addEventListener('lostpointercapture', () => (drag = null))
    controls.hidden = false
  }
  loop(document.querySelector('#top'))
  removal(document.querySelector('#motion'))
  cabin(document.querySelector('#cabin'))
})()
