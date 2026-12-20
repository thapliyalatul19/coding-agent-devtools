// Source commit 8ff436f
for (const box of document.querySelectorAll('[data-copy]')) {
  box.hidden = false
  box.onclick = async () => {
    const pre = document.getElementById(box.dataset.copy)
    try {
      await navigator.clipboard.writeText(pre.textContent)
      box.nextElementSibling.textContent = ' Copied'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(pre)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      box.nextElementSibling.textContent = ' Selected. Use your device’s Copy command.'
    }
  }
}
const find = document.getElementById('find')
if (find) {
  find.hidden = false
  const cards = [...document.querySelectorAll('#choices > a')]
  find.querySelector('input').oninput = event => {
    const words = event.target.value.toLowerCase().trim().split(/\s+/)
    for (const card of cards) {
      const text = (card.textContent + ' ' + card.getAttribute('href')).toLowerCase()
      card.hidden = !words.every(word => text.includes(word))
    }
    const n = cards.filter(card => !card.hidden).length
    document.querySelector('#count').textContent = n ? n + (n === 1 ? ' match' : ' matches') : 'No matches. Clear the filter to show all tools.'
  }
}

// Keep the plain timestamps readable when JavaScript is unavailable.
for (const button of document.querySelectorAll('button[data-video]')) {
  const player = document.getElementById(button.dataset.video)
  if (!player) continue
  button.hidden = false
  button.nextElementSibling.hidden = true
  button.addEventListener('click', () => {
    player.currentTime = Number(button.dataset.at)
    player.scrollIntoView({ block: 'nearest' })
    player.play().catch(() => player.focus())
  })
}
for (const player of document.querySelectorAll('video')) {
  player.addEventListener('play', () => {
    for (const other of document.querySelectorAll('video')) {
      if (other !== player) other.pause()
    }
  })
}
function revealScreenshots() {
  const target = document.getElementById(location.hash.slice(1))
  if (target && target.matches('details.stillset')) target.open = true
}
window.addEventListener('hashchange', revealScreenshots)
revealScreenshots()
