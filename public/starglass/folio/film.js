;(() => {
  const wrap = document.querySelector('#motion .detail')
  const button = wrap.querySelector('.frames')
  const video = button.querySelector('video')
  const number = wrap.querySelector('.cue .mono')
  const title = wrap.querySelector('.cue h3')
  const instruction = wrap.querySelector('.instruction')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const plugTravel = wrap.dataset.plugTravel || '18 mm'
  const cues = [
    [0, plugTravel, 'Park the plug', 'Slide the round pad to the left. The plug stays in the mount.'],
    [1.5, '10 mm', 'Release the door', 'Support the door. Slide the front button right to withdraw both pins.'],
    [2.6, '54°', 'Lower the door', 'Keep one hand under the door as it pivots. The block tilts with it.'],
    [4.35, '20 mm', 'Lift the block', 'Lift away from the door until the block clears the lip.'],
    [5.15, '114 mm', 'Draw it out', 'Follow the angle of the door. Bring the block toward you and lower it.'],
    [7.45, '54°', 'Close the door', 'Raise the empty door until it sits flush. Keep the plug parked.'],
    [8.75, '10 mm', 'Slide to lock', 'Move the button left. Check both pins while supporting the door.'],
    [10, '10 mm', 'Release the door', 'Support the empty door. Slide the front button to the right.'],
    [11.3, '54°', 'Lower the door', 'Lower the empty door to its stop.'],
    [12.65, '114 mm', 'Return the block', 'Line the block up with the door. Slide it over the lip.'],
    [14.85, '20 mm', 'Set it down', 'Set the block inside the raised edges of the door.'],
    [15.9, '54°', 'Raise the door', 'Hold the block in place as the door pivots back into the shell.'],
    [17.45, '10 mm', 'Slide to lock', 'Slide the button left. Keep supporting the door and check both pins.'],
    [18.55, plugTravel, 'Return the pad', 'Slide the round pad to the right to bring the plug back to the block.'],
  ]

  let last
  function caption() {
    let i = cues.length - 1
    while (i > 0 && cues[i][0] > video.currentTime) i--
    if (last === i) return
    last = i
    number.textContent = cues[i][1]
    title.textContent = cues[i][2]
    instruction.textContent = cues[i][3]
  }

  // Each animation keeps its own pause state while offscreen or in a hidden tab.
  function autoplay(button, label, run, threshold = 0) {
    let enabled = !reduced.matches
    let visible = false
    function toggle(next) {
      enabled = next
      sync()
    }
    function sync() {
      button.setAttribute('aria-pressed', String(enabled))
      button.setAttribute('aria-label', (enabled ? 'Pause' : 'Play') + ' the ' + label)
      run(enabled && visible && !document.hidden)
    }
    button.addEventListener('click', () => toggle(!enabled))
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', () => toggle(!reduced.matches))
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= threshold
      sync()
    }, { threshold }).observe(button)
    sync()
    return () => toggle(false)
  }

  function playback(button, video, label, threshold) {
    button.setAttribute('aria-description', video.getAttribute('aria-label'))
    video.controls = false
    video.setAttribute('aria-hidden', 'true')
    button.disabled = false
    const pause = autoplay(button, label, playing => {
      if (!playing) return video.pause()
      video.play().catch(error => {
        if (error.name !== 'AbortError') pause()
      })
    }, threshold)
    return pause
  }

  // Keep the closed view in place if a layer is missing or scripting is off.
  const assembly = document.querySelector('.assembly')
  if (assembly) {
    Promise.all([...assembly.querySelectorAll('img')].map(image => image.decode())).then(() => {
      assembly.setAttribute('aria-description', 'The shell lifts to reveal the battery, cable and mount, then the parts fit back together.')
      assembly.disabled = false
      autoplay(assembly, 'assembly animation', playing => {
        if (playing) assembly.classList.add('ready')
        assembly.classList.toggle('running', playing)
      })
      reduced.addEventListener('change', () => {
        if (reduced.matches) assembly.classList.remove('ready')
      })
    }, () => { /* The poster still describes the assembled mount. */ })
  }

  const orbit = document.querySelector('#assembly .orbit')
  if (orbit) {
    const movie = orbit.querySelector('video')
    const caption = orbit.querySelector('figcaption')
    const views = ['Isometric', 'Underside', 'Front', 'Glass side', 'From the glass', 'Side']
    // The camera reaches a new stop every four seconds. Label the nearest one.
    let previous = -1
    function viewpoint() {
      const index = Math.round(movie.currentTime / 4) % views.length
      if (index === previous) return
      previous = index
      caption.textContent = '0' + (index + 1) + ' / 06  ' + views[index]
    }
    movie.addEventListener('timeupdate', viewpoint)
    movie.addEventListener('seeked', viewpoint)
    playback(orbit.querySelector('button'), movie, 'six assembly views', 0.2)
    viewpoint()
  }

  const cabin = document.querySelector('#cabin video')
  const control = document.createElement('button')
  control.type = 'button'
  control.className = 'cabin-film'
  control.setAttribute('aria-describedby', 'cabin-description')
  cabin.before(control)
  control.append(cabin)
  playback(control, cabin, 'cabin view', 0.25)

  const pause = playback(button, video, 'removal sequence', 0)
  video.addEventListener('timeupdate', caption)
  video.addEventListener('playing', caption)
  video.addEventListener('seeked', caption)
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    pause()
    const start = last === undefined ? 4.2 : video.currentTime
    const end = Number.isFinite(video.duration) ? video.duration - 0.01 : start
    video.currentTime = Math.min(end, Math.max(0, start + (event.key === 'ArrowLeft' ? -0.25 : 0.25)))
  })
})()
