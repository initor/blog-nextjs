;(() => {
  const hand = document.querySelector('.revisions #hand')
  const slider = hand.querySelector('#step')
  const buttons = hand.querySelectorAll('[data-t]')
  const mini = hand.querySelector('#mini')
  const door = hand.querySelector('#door')
  const clash = hand.querySelector('#clash')
  const numbers = hand.querySelector('#numbers')
  const explain = hand.querySelector('#explain')

  function pose(t) {
    const wrong = t < 0
    const gate = wrong ? 85 : Math.min(85, t * 0.85)
    const angle = Math.max(0, Math.min(10, (t - 100) * 0.1))
    const travel = wrong ? 12 : Math.max(0, (t - 200) * 0.12)
    mini.setAttribute('transform', `translate(${travel} 0) rotate(${angle} -140.25 28.38178)`)
    door.setAttribute('transform', `translate(156.25 20.38178) rotate(${-gate})`)
    clash.setAttribute('opacity', wrong ? 0.72 : 0)
    numbers.textContent = `Gate ${gate.toFixed(1)}° · Tilt ${angle.toFixed(1)}° · Slide ${travel.toFixed(1)} mm`
    slider.setAttribute('aria-valuetext', numbers.textContent)
    const hint = wrong
      ? 'The case hits the fixed pivot. The gate opens, but the pivot stays in place. Tilt the Mini first.'
      : t === 0
        ? 'Support the center with your left palm. Press the latch with your right thumb and slide it inward.'
        : t < 100
          ? 'Keep the Mini steady. Wait for both pins to retract before you open the gate.'
          : t < 200
            ? 'When the gate stops, support the Mini with both hands. Tilt the near edge below the gate.'
            : 'Slide the Mini about 12 mm toward you. Lower it only when it clears the far support.'
    if (explain.textContent !== hint) explain.textContent = hint
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.t) === t)))
  }

  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      const t = Number(b.dataset.t)
      slider.value = t < 0 ? 100 : t
      pose(t)
    }),
  )
  slider.addEventListener('input', () => pose(slider.valueAsNumber))
  pose(slider.valueAsNumber)
  hand.querySelector('.rev-static').hidden = true
  hand.querySelector('.rev-controls').hidden = false

  function openHand() {
    if (location.hash === '#hand') {
      hand.closest('details').open = true
      hand.scrollIntoView({ block: 'start' })
    }
  }
  openHand()
  window.addEventListener('hashchange', openHand)
})()
