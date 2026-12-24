import { routes, newTrip, advance, clamp, legSeconds, ringsPerLeg } from './course.js'
import { createSky } from './sky.js'

export function createFlight({ dialog, renderer, models, stations, play, playing, chime, land }) {
  const get = id => dialog.querySelector('#'+id)
  const canvas = get('sky')
  const sky = createSky(canvas, renderer, models)
  const track = get('flight-track').firstElementChild
  const target = { x:0, y:0 }
  const keys = new Set()
  const arrows = { ArrowLeft:'a', ArrowRight:'d', ArrowUp:'w', ArrowDown:'s' }
  let view, routeIndex, route, trip, field, previousTime, animation, drag
  let hintUntil = 0
  let menuTime = 0
  let quiet = false

  function redraw() {
    sky.paint(route,trip,menuTime+trip.time,view==='ready',quiet)
  }

  function resize() {
    if (!dialog.open || !canvas.clientWidth) return
    field = sky.resize()
    redraw()
  }
  new ResizeObserver(resize).observe(canvas)

  function run(now) {
    animation = null
    if (!dialog.open || document.hidden) return
    if (view==='ready' && previousTime!=null && now-previousTime<40) {
      animation=requestAnimationFrame(run)
      return
    }
    const dt = previousTime == null ? 0 : clamp((now-previousTime)/1000,0,.1)
    previousTime = now
    if (view === 'ready') {
      menuTime += dt
      redraw()
      if (!quiet) animation = requestAnimationFrame(run)
      return
    }
    if (view !== 'flying') return
    const dx = Number(keys.has('d'))-Number(keys.has('a'))
    const dy = Number(keys.has('s'))-Number(keys.has('w'))
    target.x = clamp(target.x+dx*dt*1.76,-1,1)
    target.y = clamp(target.y+dy*dt*2.1,-1,1)
    const leg = trip.leg
    advance(trip,target,field,dt,gate=>{
      updateScore()
      if (gate.hit) chime(trip.streak)
      const notice = trip.streak > 1 ? trip.streak+' in a row!' : 'Ring collected!'
      hint(gate.hit ? notice : 'Missed it! Aim for the next ring.',.86)
    })
    if (leg !== trip.leg) updateDestination()
    if (trip.time > hintUntil && get('flight-hint').textContent) get('flight-hint').textContent=''
    track.style.transform = 'scaleX('+trip.time/(route.length*legSeconds)+')'
    redraw()
    if (trip.done) show('finished')
    else animation = requestAnimationFrame(run)
  }

  function hint(message,duration) {
    get('flight-hint').textContent = message
    hintUntil = trip.time + duration
  }
  function updateScore() {
    get('ring-count').textContent = trip.score+' / '+trip.gates.length
  }
  function updateDestination() {
    get('destination').textContent = 'Land at '+route[trip.leg].dataset.name+' ↗'
  }
  function visit(stop) {
    dialog.close()
    land(stations.indexOf(stop))
  }

  function itinerary() {
    const stops = route.map((stop,i)=>{
      const button = document.createElement('button')
      button.onclick = () => visit(stop)
      const icon = document.createElement('canvas')
      icon.width = 240
      icon.height = 224
      icon.setAttribute('aria-hidden','true')
      icon.getContext('2d').drawImage(models[stop.id](Number(stop.dataset.yaw),.39,1),0,0)
      const name = document.createElement('span')
      name.textContent = stop.dataset.name
      button.append(icon,name)
      if (view === 'finished') {
        const tally = document.createElement('b')
        const stopGates = trip.gates.slice(i*ringsPerLeg,(i+1)*ringsPerLeg)
        tally.textContent = stopGates.filter(gate=>gate.hit).length+' / '+ringsPerLeg
        button.append(tally)
      }
      return button
    })
    get('stamps').replaceChildren(...stops)
  }

  function cancel() {
    if (animation != null) cancelAnimationFrame(animation)
    animation = null
    previousTime = null
    drag = null
    keys.clear()
  }
  function show(next) {
    cancel()
    view = dialog.dataset.view = next
    canvas.tabIndex = view === 'flying' ? 0 : -1
    const title = get('flight-title')
    const copy = get('flight-copy')
    const launch = get('takeoff')
    if (view==='flying') {
      updateScore()
      updateDestination()
      hint(matchMedia('(pointer:coarse)').matches?'Drag anywhere to steer':'Move your mouse or use the arrow keys',2)
      canvas.focus({preventScroll:true})
    } else {
      if (view==='ready') {
        title.textContent = 'Air Mail'
        copy.textContent = quiet
          ? 'Choose an island below, or start a flight with motion to collect rings.'
          : 'Fly through the golden rings. Pick an island to land on at any time.'
        get('route-name').textContent = 'Route 0'+(routeIndex+1)+' / 0'+routes.length
        launch.textContent = 'Take off →'
      } else if (view==='paused') {
        title.textContent = 'Paused'
        copy.textContent = 'Resume your flight or pick an island to open its project.'
        launch.textContent = 'Resume →'
      } else {
        title.textContent = trip.score===trip.gates.length ? 'Perfect flight!' : 'Mail delivered!'
        copy.textContent = trip.score+' of '+trip.gates.length+' rings collected. Pick an island to explore its project.'
        launch.textContent = 'Next route →'
      }
      itinerary()
      if (view!=='ready') launch.focus({preventScroll:true})
    }
    redraw()
    if (view==='flying' || (view==='ready' && !quiet)) animation=requestAnimationFrame(run)
  }

  function choose(index) {
    routeIndex = (index+routes.length)%routes.length
    route = routes[routeIndex].map(id=>stations.find(stop=>stop.id===id))
    trip = newTrip(routeIndex)
    target.x = target.y = 0
    show('ready')
  }
  function pause() {
    if (view==='flying' && dialog.open) show('paused')
  }
  function syncSound() {
    get('flight-sound').setAttribute('aria-pressed',String(playing()))
  }
  get('flight-sound').onclick = () => { play.click(); syncSound() }
  get('back-route').onclick = () => choose(routeIndex-1)
  get('forward-route').onclick = () => choose(routeIndex+1)
  get('destination').onclick = () => visit(route[trip.leg])
  get('pause').onclick = pause
  get('takeoff').onclick = () => {
    if (view==='finished') choose(routeIndex+1)
    else show('flying')
  }
  get('restart').onclick = () => { choose(routeIndex); show('flying') }
  dialog.addEventListener('close', cancel)
  document.addEventListener('visibilitychange',()=>{
    if (!dialog.open) return
    if (document.hidden) pause()
    else if (view==='ready' && !quiet && animation==null) animation=requestAnimationFrame(run)
  })
  window.addEventListener('blur',pause)

  // Mouse coordinates are absolute. A touch can start anywhere without
  // teleporting the aircraft underneath the player's thumb.
  function steer(event) {
    if (view!=='flying' || !event.isPrimary) return
    if (event.pointerType==='mouse') {
      target.x = clamp((event.clientX/innerWidth-.5)*canvas.width/field.x,-1,1)
      target.y = clamp((event.clientY/innerHeight-.6)*canvas.height/field.y,-1,1)
    } else if (drag?.id===event.pointerId) {
      target.x = clamp(target.x+(event.clientX-drag.x)*canvas.width/field.x*1.3/innerWidth,-1,1)
      target.y = clamp(target.y+(event.clientY-drag.y)*canvas.height/field.y*1.3/innerHeight,-1,1)
      drag.x=event.clientX
      drag.y=event.clientY
    }
  }
  canvas.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || view!=='flying') return
    canvas.setPointerCapture(event.pointerId)
    drag={id:event.pointerId,x:event.clientX,y:event.clientY}
    steer(event)
  })
  canvas.addEventListener('pointermove',steer)
  canvas.addEventListener('lostpointercapture',()=>{drag=null})
  dialog.addEventListener('keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const code = arrows[event.key] || event.key.toLowerCase()
    if (code==='p' && !event.repeat) {
      if (view==='paused') show('flying')
      else pause()
    } else if (view==='flying' && ['w','a','s','d'].includes(code)) {
      event.preventDefault()
      keys.add(code)
    }
  })
  dialog.addEventListener('keyup',event=>keys.delete(arrows[event.key]||event.key.toLowerCase()))

  return {
    start(id) {
      quiet = document.documentElement.classList.contains('still')
      field = sky.resize()
      syncSound()
      choose(Math.max(0,routes.findIndex(ids=>ids.includes(id))))
      get('takeoff').focus({preventScroll:true})
    }
  }
}
