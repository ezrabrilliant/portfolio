const find = selector => document.querySelector(selector)
const stations = [...document.querySelectorAll('main section')]
const presets = [...document.querySelectorAll('.presets a')]
const [previous, play, next] = document.querySelectorAll('.controls button')
const dial = find('.dial')
const bio = find('#bio')
let current = -1
let audio, timer, beat = 0

// The document is the timeline. Scrolling, anchors and browser history all drive
// the same continuous camera position, even if text wraps onto another line.
function syncRadio() {
  const y = Math.max(0, window.scrollY)
  const last = stations.length - 1
  const from = Math.max(0, stations.findLastIndex(section => section.offsetTop <= y))
  const start = stations[from].offsetTop
  const height = stations[from].offsetHeight
  const viewport = window.innerHeight
  // On short screens, let the visitor read to the bottom before travelling.
  const extra = Math.max(0, height - viewport)
  const fraction = Math.max(0, y - start - extra) / (height - extra)
  const position = Math.min(last, from + fraction)
  const index = Math.round(position)
  const shift = index === from ? Math.max(0, y - start - extra) : y - stations[index].offsetTop
  stations[index].style.setProperty('--pan', shift + 'px')
  dial.style.setProperty('--needle', 100 * position / last + '%')
  coast(position)

  if (index === current) return
  stations.forEach((section, i) => section.classList.toggle('offstage', i !== index))
  presets[current]?.removeAttribute('aria-current')
  presets[index].setAttribute('aria-current', 'location')
  const { fm, track } = stations[index].dataset
  find('small').textContent = 'FM ' + fm + ' · 0' + (index + 1) + ' / 0' + stations.length
  find('strong').textContent = track
  current = index
  beat = 0
}

// Keep all four project links in the tab order. Reveal a destination even
// when keyboard focus gets there before the browser has scrolled to it.
stations.forEach(section => section.addEventListener('focusin', () => {
  if (section.classList.contains('offstage')) section.scrollIntoView({ behavior: 'instant' })
}))

function jump(step) {
  const index = (current + step + stations.length) % stations.length
  stations[index].scrollIntoView({ block: 'start' })
}
previous.onclick = () => jump(-1)
next.onclick = () => jump(1)
find('#about').onclick = () => bio.showModal()
bio.querySelector('button').onclick = () => bio.close()

window.addEventListener('scroll', syncRadio, { passive: true })
window.addEventListener('resize', syncRadio)
const resize = new ResizeObserver(syncRadio)
stations.forEach(section => resize.observe(section))
syncRadio()

// Short original pentatonic loops, synthesized locally after a user gesture.
const scores = [
  [0,7,12,16,14,7,4,7,-5,4,7,12,9,7,4,2],
  [4,9,11,16,14,11,9,4,2,7,11,14,16,14,11,7],
  [-3,4,9,11,12,16,11,9,-5,2,7,9,11,14,7,2],
  [0,4,7,9,12,9,7,4,5,9,12,14,16,12,9,7]
]
function tone(note,volume) {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  const now = audio.currentTime
  osc.frequency.value = 261.63*2**(note/12)
  gain.gain.setValueAtTime(0,now)
  gain.gain.linearRampToValueAtTime(volume,now+.025)
  gain.gain.exponentialRampToValueAtTime(.0001,now+1.3)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(now+1.35)
}
function tick(){
  const note = scores[current][beat]
  tone(note,.075)
  if(beat%4===0) tone(note-12,.095)
  beat=(beat+1)%16
  timer=setTimeout(tick,[290,240,410,205][current])
}
play.onclick = ()=>{
  if(timer){
    clearTimeout(timer)
    timer=null
    audio.suspend()
  }else{
    audio ??= new AudioContext()
    audio.resume()
    tick()
  }
  play.setAttribute('aria-label',timer?'Pause music':'Play music')
  find('.play path').setAttribute('d',timer?'M4 2h4v16H4zm8 0h4v16h-4z':'M4 1v18l15-9z')
}
