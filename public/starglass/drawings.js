;(() => {
  const plates = [...document.querySelectorAll('.plate')]
  const dialog = document.querySelector('#drawing')
  const title = dialog.querySelector('h3')
  const image = dialog.querySelector('img')
  let index = 0

  function show(i) {
    index = (i + plates.length) % plates.length
    const plate = plates[index]
    const drawing = plate.querySelector('img')
    image.src = drawing.src
    image.alt = drawing.alt
    title.textContent = plate.querySelector('.mono').textContent + ' / ' + plate.querySelector('strong').textContent
  }

  plates.forEach((plate, i) => {
    plate.addEventListener('click', () => {
      show(i)
      dialog.showModal()
    })
  })
  dialog.querySelectorAll('[data-step]').forEach((button) => {
    button.addEventListener('click', () => show(index + Number(button.dataset.step)))
  })
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(index - 1)
    if (event.key === 'ArrowRight') show(index + 1)
  })
})()
