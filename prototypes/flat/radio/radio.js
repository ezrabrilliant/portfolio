const find = selector => document.querySelector(selector)
const stations = [
  ['88.1','Coastal Intro','Ezra Brilliant','Surabaya, Indonesia','I’m a developer building bots, games and web tools for online communities.','/work/'],
  ['92.4','Market Tide','GTID','Web · Solo developer','I track prices for 16,088 Growtopia items so players can check a trade before they commit.','/work/gtid/'],
  ['98.6','Midnight Bot','Ezra Bot','Discord · Developer','My bot watches Growtopia for players across more than 200 Discord servers.','/work/ezra-bot/'],
  ['104.2','Village Echo','Petak Umpet','Roblox · Sole programmer','I coded a multiplayer game of hide-and-seek set in an Indonesian village.','/work/petak-umpet/']
]
let current = 0
const [previous,play,next] = document.querySelectorAll('.controls button')
const menu = find('#stations')
function tune(index) {
  current = (index+stations.length)%stations.length
  const [frequency,track,title,category,copy,url] = stations[current]
  find('main').classList.toggle('dark',current>1)
  find('h1').textContent = title
  find('.tag').textContent = category
  find('section p').textContent = copy
  find('#action').href = url
  find('#action').firstChild.nodeValue = current?'View project ':'Tune into work '
  find('small').textContent = 'FM '+frequency+' · 0'+(current+1)+' / 04'
  find('strong').textContent = track
  coast(current)
  beat = 0
}
stations.forEach(([frequency,,title],index)=>{
  const button = document.createElement('button')
  button.textContent = frequency+'  '+title
  button.onclick = ()=>{ tune(index);menu.close() }
  menu.append(button)
})
find('#action').onclick = event=>{
  if(current===0 && !event.metaKey && !event.ctrlKey){
    event.preventDefault()
    tune(1)
  }
}
previous.onclick = ()=>tune(current-1)
next.onclick = ()=>tune(current+1)
find('.track').onclick = ()=>menu.showModal()
find('#about').onclick = ()=>find('#bio').showModal()
for(const dialog of document.querySelectorAll('dialog')){
  dialog.querySelector('button').onclick = ()=>dialog.close()
}
for(let i=0;i<22;i++){
  const bar = document.createElement('i')
  bar.style.height = 6+Math.round(30*Math.abs(Math.sin(i*.78)*Math.sin(i*.26)))+'px'
  bar.style.animationDelay = -i*.37+'s'
  find('.wave').append(bar)
}

// Short original pentatonic loops, synthesized locally after a user gesture.
const scores = [
  [0,7,12,16,14,7,4,7,-5,4,7,12,9,7,4,2],
  [4,9,11,16,14,11,9,4,2,7,11,14,16,14,11,7],
  [-3,4,9,11,12,16,11,9,-5,2,7,9,11,14,7,2],
  [0,4,7,9,12,9,7,4,5,9,12,14,16,12,9,7]
]
let audio, timer, beat=0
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
  find('.wave').classList.toggle('playing',!!timer)
}
