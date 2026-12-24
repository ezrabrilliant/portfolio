const select = selector => document.querySelector(selector)
const stations = [...document.querySelectorAll('main section')]
const [previous, play, next] = document.querySelectorAll('.controls button')
const dial = select('.dial')
const frequency = select('#frequency')
const atlas = select('#atlas')
const places = select('.places')
const visited = new Set()
let current = -1
let audio, timer, beat = 0
let visitTimer

// Use the rendered model for every map symbol. Only build the thumbnails
// when requested, yielding to the browser between small batches.
const pins = stations.map((station,index)=>{
  const pin = document.createElement('a')
  pin.href = '#' + station.id
  const thumbnail = document.createElement('canvas')
  thumbnail.width = 240
  thumbnail.height = 224
  thumbnail.setAttribute('aria-hidden','true')
  const title = document.createElement('span')
  title.textContent = index ? station.dataset.name : 'Intro'
  pin.append(thumbnail,title)
  places.append(pin)
  pin.onclick = event=>{
    if(event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    atlas.close()
    jump(index,true)
  }
  return pin
})
let drawn = 0
function drawPins(){
  if(!atlas.open) return
  const end = Math.min(drawn+3,stations.length)
  for(;drawn<end;drawn++){
    const station = stations[drawn]
    const model = dioramas[station.id](Number(station.dataset.yaw),.38,1)
    pins[drawn].querySelector('canvas').getContext('2d').drawImage(model,0,0)
  }
  if(drawn<stations.length) requestAnimationFrame(drawPins)
}

// The route follows the responsive grid, including on phone rotation.
const route = document.createElementNS('http://www.w3.org/2000/svg','svg')
route.classList.add('route')
route.setAttribute('aria-hidden','true')
const path = document.createElementNS(route.namespaceURI,'path')
path.setAttribute('stroke','#29738f')
path.setAttribute('stroke-width','2')
path.setAttribute('stroke-dasharray','4 7')
path.setAttribute('stroke-linecap','round')
path.setAttribute('fill','none')
route.append(path)
places.append(route)
new ResizeObserver(()=>{
  if(!atlas.open) return
  const columns = Number(getComputedStyle(places).getPropertyValue('--columns'))
  pins.forEach((pin,i)=>{
    const row=Math.floor(i/columns)
    const column=i%columns
    pin.style.gridArea=(row+1)+' / '+(row%2?columns-column:column+1)
  })
  const points=pins.map(pin=>[pin.offsetLeft+pin.offsetWidth/2,pin.offsetTop+pin.offsetHeight*.4])
  path.setAttribute('d','M'+points.join(' L'))
}).observe(places)

function recordVisit(index){
  if(index>0){
    visited.add(index)
    pins[index].classList.add('visited')
  }
  select('#progress').textContent = visited.size + ' of ' + (stations.length-1) + ' projects visited'
}
for(const button of document.querySelectorAll('.open-map')){
  button.onclick=()=>{
    recordVisit(current)
    atlas.showModal()
    drawPins()
    pins[current].focus({preventScroll:true})
    atlas.scrollTop = Math.max(0,pins[current].offsetTop-atlas.clientHeight*.35)
  }
}
for(const dialog of document.querySelectorAll('dialog')){
  dialog.querySelector('.close').onclick=()=>dialog.close()
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog) return
    const box=dialog.getBoundingClientRect()
    if(event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close()
  })
}

const preview = select('#preview')
const media = select('#media')
for(const button of document.querySelectorAll('.preview')){
  button.onclick=()=>{
    const section=button.closest('section')
    select('#preview-name').textContent=section.dataset.name
    const movie=button.dataset.file.endsWith('.mp4')
    const asset=document.createElement(movie?'video':'img')
    asset.src='/media/'+button.dataset.file
    if(movie){
      asset.controls=true
      asset.playsInline=true
      asset.poster='/media/sop-guide.jpg'
      asset.onplay=()=>{ if(timer) play.click() }
    }else asset.alt=section.dataset.name+' preview'
    media.replaceChildren(asset)
    const links=[...section.querySelectorAll('.actions a')].map(a=>a.cloneNode(true))
    links.forEach(link=>{link.hidden=false})
    select('#preview .actions').replaceChildren(...links)
    preview.showModal()
  }
}
preview.onclose=()=>media.replaceChildren()

for(const button of document.querySelectorAll('[data-sample]')){
  button.onclick=()=>document.getElementById(button.dataset.sample).showModal()
}
document.querySelectorAll('.answer').forEach((answer,i)=>{
  answer.onclick=()=>{ select('#sample-quiz [role=status]').textContent=i?'Try again. Think about the work they’ll be doing.':'Correct. The app serves 18 different job roles.' }
})
const orders={A:12,B:8,C:5}
const deliveries={B:8,C:3,A:12}
for(const [selector,rows] of [['#ordered',orders],['#delivered',deliveries]]){
  for(const [id,quantity] of Object.entries(rows)){
    select(selector).append(document.createElement('br'),id+' · '+quantity)
  }
}
select('#sample-report .box').onclick=()=>{
  const missing=Object.entries(orders).filter(([id,total])=>deliveries[id]<total)
  const flags=missing.map(([id,total])=>'Order '+id+' is short by '+(total-deliveries[id])+'.')
  const sheets=Array.from({length:15},()=>document.createElement('i'))
  select('#sheets').replaceChildren(...sheets)
  if(!document.documentElement.classList.contains('still')){
    sheets.forEach((s,i)=>s.animate([{transform:'translateY(-12px)',opacity:0},{transform:'none',opacity:1}],{duration:180,delay:40*i,fill:'backwards'}))
  }
  select('#sample-report [role=status]').textContent=flags.join(' ')+' The full tool produces 15 sheets per run.'
}

frequency.max=stations.length-1
frequency.oninput=()=>jump(Number(frequency.value),true)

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
  coast.seek(position)

  if (index === current) return
  stations.forEach((section, i) => section.classList.toggle('offstage', i !== index))
  pins[current]?.removeAttribute('aria-current')
  pins[index].setAttribute('aria-current','location')
  frequency.value=index
  const { name, track }=stations[index].dataset
  frequency.setAttribute('aria-valuetext', index ? name : 'Intro')
  const fm=(88.1 + 19.8*index/last).toFixed(1)
  const pad=n=>String(n).padStart(2,'0')
  const counter=pad(index+1)+' / '+pad(stations.length)
  select('.track small').textContent='FM '+fm+' · '+counter
  select('.track small').dataset.count=counter
  select('.track strong').textContent=track
  current=index
  beat=0
  clearTimeout(visitTimer)
  visitTimer=setTimeout(()=>{
    recordVisit(index)
    const hash=index ? '#' + stations[index].id : ''
    if(location.hash!==hash) history.replaceState(history.state,'',location.pathname+location.search+hash)
  },450)
}

// Keep links in the tab order and expose their chapter when focused.
stations.forEach(section => section.addEventListener('focusin', () => {
  if(section.classList.contains('offstage')) section.scrollIntoView({behavior:'instant'})
}))
function jump(index,instant=false){
  const target=stations[(index+stations.length)%stations.length]
  target.scrollIntoView({block:'start',behavior:instant || Math.abs(current-index)>1 || index<0 || index>=stations.length ? 'instant':'auto'})
  if(instant) syncRadio()
}
previous.onclick = () => jump(current-1)
next.onclick = () => jump(current+1)
select('#about').onclick = () => select('#bio').showModal()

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
// The dial displays the frequencies actually playing through Web Audio.
const bars = dial.querySelector('canvas').getContext('2d')
const bins = new Uint8Array(512)
let analyser, meterFrame
function spectrum(){
  bars.clearRect(0,0,216,16)
  if(!timer || document.documentElement.classList.contains('still') || document.querySelector('dialog[open]')) return
  analyser.getByteFrequencyData(bins)
  bars.fillStyle='#ff9647bc'
  for(let i=0;i<36;i++){
    const height=Math.round(16*bins[i+2]/255)
    bars.fillRect(i*6+2,16-height,4,height)
  }
  meterFrame=requestAnimationFrame(spectrum)
}
// A dialog or reduced motion pauses the meter, independently of playback.
function syncMeter(){
  cancelAnimationFrame(meterFrame)
  spectrum()
}
for(const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close',syncMeter)
new MutationObserver(syncMeter).observe(document.documentElement,{attributes:true,attributeFilter:['class']})

function tone(note,volume,delay=0,wave='sine') {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  const now = audio.currentTime+delay
  osc.type=wave
  osc.frequency.value = 261.63*2**(note/12)
  gain.gain.setValueAtTime(0,now)
  gain.gain.linearRampToValueAtTime(volume,now+.025)
  gain.gain.exponentialRampToValueAtTime(.0001,now+1.3)
  osc.connect(gain).connect(analyser)
  osc.start(now)
  osc.stop(now+1.35)
}
const key = ()=>[0,2,-3,5,-2][Math.floor(current/scores.length)]
select('.orbit').addEventListener('islandtap',()=>{
  if(!timer) return
  const root=scores[current%scores.length][0]+key()
  for(const [i,n] of [0,7,12].entries()) tone(root+n,.04,.07*i,'triangle')
})
function tick(){
  const tune=current%scores.length
  const note = scores[tune][beat] + key()
  tone(note,.075,0,tune%2?'triangle':'sine')
  if(beat%4===0) tone(note-12,.095,0,'triangle')
  beat=(beat+1)%16
  timer=setTimeout(tick,[290,240,410,205][tune])
}
play.onclick = ()=>{
  if(timer){
    clearTimeout(timer)
    timer=null
    audio.suspend()
  }else{
    if(!audio){
      audio=new AudioContext()
      analyser=audio.createAnalyser()
      analyser.fftSize=bins.length*2
      analyser.connect(audio.destination)
    }
    audio.resume()
    tick()
  }
  syncMeter()
  play.setAttribute('aria-label',timer?'Pause music':'Play music')
  select('.play path').setAttribute('d',timer?'M4 2h4v16H4zm8 0h4v16h-4z':'M4 1v18l15-9z')
}

// Keep the optional flight and its artwork out of the initial page load.
const flightDialog = select('#flight')
let flight
for (const launch of document.querySelectorAll('.fly')) {
  launch.onclick = async () => {
    const fromMap = atlas.open
    if (fromMap) atlas.close()
    flightDialog.showModal()
    try {
      const { createFlight } = await import('./flight.js')
      if (!flightDialog.open) return
      flight ??= createFlight({
        dialog: flightDialog, renderer: islandRenderer, models: dioramas,
        stations, play, playing: () => Boolean(timer),
        chime: streak => {
          if (!timer) return
          const note = key() + [12,16,19,21][(streak-1)%4]
          tone(note,.06)
          tone(note+7,.045,.08)
        },
        land: index => jump(index,true)
      })
      flight.start(fromMap ? stations[current].id : null)
    } catch (error) {
      console.error('Air Mail failed to load', error)
      select('#flight-copy').textContent = 'The flight couldn’t load. Close this window to keep exploring the islands.'
    }
  }
}
