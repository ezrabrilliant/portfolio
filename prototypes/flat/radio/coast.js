// Pixel sky, sea and foreground around the rotating 3D islands.
const coast = (() => {
  const canvas = document.querySelector('#sea')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const scenery = document.createElement('canvas')
  let ctx, w, h, horizon, seed, portrait, mistMask
  let position = 0
  const { sin, cos, round, floor, abs } = Math
  const clamp = n => Math.max(0, Math.min(1, n))
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function rect(x,y,width,height,color) {
    ctx.fillStyle = color
    ctx.fillRect(Math.floor(x),Math.floor(y),Math.ceil(width),Math.ceil(height))
  }
  function oval(x,y,rx,ry,color) {
    for(let j=-ry;j<=ry;j++){
      const radius = Math.round(rx*Math.sqrt(1-(j/ry)**2))
      rect(x-radius,y+j,2*radius+1,1,color)
    }
  }
  function fade(y,end,top,bottom) {
    const gradient = ctx.createLinearGradient(0,y,0,end)
    gradient.addColorStop(0,top)
    gradient.addColorStop(1,bottom)
    rect(0,y,w,end-y,gradient)
  }
  function cloud(x,y,size) {
    const lobes = []
    for(let i=-5;i<=5;i++){
      const r = Math.ceil(size*(.25+.17*random()))
      lobes.push([x+i*size*.19,y-r*.45-size*.48*Math.exp(-i*i/5),r])
    }
    for(const [a,b,r] of lobes) oval(a,b,r,r,'#fffceb')
    for(const [a,b,r] of lobes) oval(a+r*.18,b+r*.44,r,Math.ceil(r*.77),'#d5f3fa')
    for(let i=0;i<25;i++) rect(x+(random()-.72)*size*3,y+random()*5,random()*size,1,'#fffceb')
  }
  const ink='#243558', red='#ef4b3c', cream='#fff9d9'
  function bush(x,y,r) {
    oval(x,y,r,r,'#144456')
    oval(x-1,y-2,r-1,r-1,'#16725f')
    for(let i=0;i<r*4;i++){
      const a=random()*6.28,d=random()*r
      const dx=Math.cos(a)*d,dy=Math.sin(a)*d
      rect(x+dx,y+dy-2,1+random()*3,2,dy+dx*.45<-r*.54?'#a7da48':dy<0?'#4db443':'#218854')
    }
  }

  function line(x,y,endX,endY,color,width=1) {
    const steps = Math.max(1,abs(endX-x),abs(endY-y))
    for(let i=0;i<=steps;i++) rect(round(x+(endX-x)*i/steps),round(y+(endY-y)*i/steps),width,width,color)
  }
  function sprite(width,height,draw) {
    const image = document.createElement('canvas')
    image.width = width
    image.height = height
    ctx = image.getContext('2d')
    seed = 162
    draw()
    return image
  }

  const wood = '#733a39', amber = '#ffb33b'
  function city(){
    for(let i=0;i<2;i++){
      for(let x=0;x<310;){
        const y=50+floor(random()*74)+i*35
        const width=12+floor(random()*26)
        rect(x,y,width,185-y,i?'#202258':'#47408a')
        rect(x+2,y-4,width*.55,4,'#262658')
        rect(x,y,width,2,i?'#21d6e5':'#ba71df')
        rect(x+2,y-13,1,14,ink)
        rect(x+2,y-13,1,2,'#ff79b7')
        for(let a=3;a<width-3;a+=5) for(let b=y+6;b<180;b+=7){
          if(random()>.5) rect(x+a,b,2,3,random()>.6?'#ffad89':'#66c8ff')
        }
        x+=width+2
      }
    }
    rect(0,180,310,5,'#39346c')
    for(let j=0;j<120;j++) rect(random()*310,185+random()*14,random()*6,1,random()>.5?'#4be6ed':'#ffc870')
  }
  function plane(){
    // Tail, cockpit and fuselage.
    rect(1,4,5,9,ink)
    rect(2,5,3,7,red)
    rect(2,7,3,1,cream)
    rect(5,9,25,5,ink)
    rect(8,14,20,2,ink)
    rect(4,10,24,3,red)
    rect(9,13,18,2,'#ab3141')
    rect(7,11,6,1,cream)
    rect(16,5,5,5,wood)
    rect(17,7,4,3,amber)
    rect(19,6,3,2,ink)
    rect(20,6,2,1,'#90f8ff')
    rect(21,8,3,2,'#9bdcff')
    rect(26,7,5,9,ink)
    rect(27,8,3,7,'#ffb73d')
    rect(31,10,2,3,ink)
    // Wing struts and landing gear.
    line(14,4,17,13,ink)
    line(25,4,23,13,ink)
    rect(11,2,17,3,ink)
    rect(10,2,17,2,red)
    rect(10,2,17,1,'#ffad5d')
    rect(17,15,2,3,ink)
    rect(21,15,2,3,ink)
    rect(16,17,3,2,ink)
    rect(21,17,3,2,ink)
    rect(13,13,13,3,ink)
    rect(12,12,13,3,red)
    rect(12,12,13,1,'#ffb73d')
  }
  function foliage(){
    for(let i=0;i<160;i+=4){
      const b=35+abs(80-i)*.5+sin(i*.11)*4
      rect(i,b,5,90,ink)
      bush(i,b,7+floor(random()*12))
      for(let j=0;j<4;j++){
        const u=i+random()*8,v=b+random()*16-11
        rect(u,v,3,2,j%2?'#ff7240':'#fff4aa')
        rect(u+1,v-1,1,2,'#ffcc38')
      }
    }
  }
  const skyline = sprite(310,200,city)
  const biplane = sprite(37,20,plane)
  for (const icon of document.querySelectorAll('.fly canvas')) {
    icon.getContext('2d').drawImage(biplane,0,0)
  }
  const leaves = sprite(164,120,foliage)
  const clouds = sprite(164,92,()=>cloud(82,78,55))

  // A station carries the palette and model name, independent of its index.
  const stops = [...document.querySelectorAll('main section')]
  const models = stops.map(section => dioramas[section.id])
  const palettes = {
    coast:    '51c6fa d5fbfa 23bace 165fb0 85cfe2 4196b4 fff6b1',
    sunset:   'ff888b ffe8a1 e7826b 803d76 fca26d af5864 fff7bb',
    midnight: '101545 64489d 3c3487 101b51 4c4088 262863 b4fcff',
    lagoon:   '75d8d9 fff8ac 43bea7 197d88 98ce88 499776 fff498',
    space:    '140e3c 9151a1 463985 141538 6d4285 39295e ffd8bf',
    mist:     '9cbeff e7f2fd 6ba9dc 386ca5 a49bcd 6779ac fffcf9',
    peach:    'ffb3a1 fff3ce f29c65 9c5057 db9660 ac6366 ffffbb',
    dawn:     'e3bafa fff2dc 8fcdea 6563a5 baafda 7692c9 fff1a9',
    aurora:   '071839 187b95 127c99 1a2458 0b6279 12385b beffdc'
  }
  const skies = stops.map(section => palettes[section.dataset.sky].split(' ').map(
    hex => hex.match(/../g).map(n=>parseInt(n,16))))
  const colors = p => {
    const i=floor(p)
    const t=clamp((p-i-.24)/.52)
    const transition=t*t*(3-2*t)
    return skies[i].map((rgb,j)=>{
      const end=skies[Math.min(stops.length-1,i+1)][j]
      return 'rgb('+rgb.map((v,c)=>round(v+(end[c]-v)*transition)).join(',')+')'
    })
  }
  const wrap=(n,limit)=>((n%limit)+limit)%limit
  function draw(image,x,y,scale=1) {
    ctx.drawImage(image,round(x),round(y),round(image.width*scale),round(image.height*scale))
  }

  // A bounded particle pool. Arrival, touch and drag all use the same clock.
  const sparks=[]
  const pointer={x:0,y:0}
  let swayX=0, swayY=0, still=reduced.matches, actionStart=-10, actionIndex=0
  const clock=()=>performance.now()/1000
  function burst(x,y,count,t,kind) {
    if(still) return
    const palette=kind==='flower' ? ['#ff6583','#ffbbd0','#fff1d1'] :
      kind==='gold' ? ['#ffb326','#ffef82','#fffced'] :
      ['#ffde77','#ff7961','#a5ffef','#ffffff','#ffa2ef']
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2
      const speed=8+Math.random()*(count>5 ? 90 : 24)
      sparks.push({x,y,t,vx:cos(a)*speed,vy:sin(a)*speed-27,
        life:.45+Math.random()*.95,color:palette[i%palette.length]})
    }
    if(sparks.length>180) sparks.splice(0,sparks.length-180)
  }
  function fireworks(t) {
    for(let i=sparks.length-1;i>=0;i--){
      const particle=sparks[i], age=t-particle.t
      if(age>particle.life){sparks.splice(i,1);continue}
      const x=particle.x+age*particle.vx, y=particle.y+age*particle.vy+age*age*51
      ctx.globalAlpha=clamp((particle.life-age)*4)
      rect(x,y,2,2,particle.color)
      if(i%4===0){
        rect(x-1,y+1,5,1,particle.color)
        rect(x+1,y-1,1,5,particle.color)
      }else rect(x-particle.vx*.04,y-(particle.vy+age*102)*.04,1,1,cream)
    }
    ctx.globalAlpha=1
  }
  function activate(){
    orbit.dispatchEvent(new Event('islandtap'))
    if(still) return
    const t=clock()
    actionIndex=round(position)
    actionStart=t
    const x=w*(portrait?.54:.747)
    const id=stops[actionIndex].id
    burst(x,horizon-70,70,t,['gtid','pay2win','quizforge'].includes(id)?'gold':id==='glyph'?'flower':'rainbow')
    requestRender()
  }

  const curtains = ['#4dffe6a0','#e49aff55'].map(color=>sprite(3,57,()=>{
    const gradient=ctx.createLinearGradient(0,0,0,57)
    gradient.addColorStop(0,'#44ffee00')
    gradient.addColorStop(.8,color)
    gradient.addColorStop(1,'#44ffee00')
    rect(0,0,3,57,gradient)
  }))

  function atmosphere(p,t,night,sx,sy) {
    if(night>.05){
      // Northern lights, with a separate near and far curtain.
      for(let j=0;j<2;j++){
        ctx.globalAlpha=night*.48
        for(let i=0;i<w;i+=3){
          const y=horizon*.22+sin(i*.018+t*.33+j)*20+cos(i*.035+p)*9+j*30
          draw(curtains[j],i,y-47)
        }
      }
      ctx.globalAlpha=night
      seed=97
      for(let i=0;i<100;i++){
        const x=wrap(random()*w-p*.06*w,w), y=random()*horizon*.74
        rect(x,y,1,1,cream)
        if(sin(t*2+i)>.96){
          rect(x-1,y,3,1,cream)
          rect(x,y-1,1,3,cream)
        }
      }
      const phase=t%6
      if(phase<1.4){
        const x=w*.96-160*phase,y=6+62*phase
        for(let j=0;j<32;j++){
          ctx.globalAlpha=night*(1-j/32)*sin(phase*2.24)
          rect(x+j*2,y-j*.78,2,1,cream)
        }
      }
    }
    if(night<.95){
      // Shafts of sunlight through gaps in the drifting clouds.
      for(let j=0;j<8;j++){
        const slope=sin(j*9.8+t*.055)*1.55
        ctx.globalAlpha=(1-night)*.095
        ctx.fillStyle='#ffffbf'
        ctx.beginPath()
        ctx.moveTo(sx,sy)
        ctx.lineTo(sx+slope*155,horizon)
        ctx.lineTo(sx+slope*155+18+j*3,horizon)
        ctx.fill()
      }
    }
    ctx.globalAlpha=1
  }

  function drift(p,t,near) {
    const id=stops[round(p)].id
    const petals=['glyph','videos','pawcare'].includes(id)
    const rain=id==='report' || id==='pedulipasal'
    const embers=['oxmotion','pos-monosuko'].includes(id)
    const glyphs=id==='glyph' || id==='rea'
    const depth=near?1:.38
    seed=near?524:326
    for(let i=0;i<(near?28:58);i++){
      const phase=random()*30, speed=depth*(random()+.6)
      const x=wrap(phase*w+(rain?-32:10)*speed*t+sin(t*.7+phase)*11
        -p*w*depth*.75+swayX*depth*28,w)
      const a=(t*speed+(i+1)*137)
      const y=wrap(a*(rain?96:petals?16:embers?-28:-8)+swayY*depth*8,horizon+24)
      if(portrait ? y<horizon-168 : x<w*.46) continue
      ctx.globalAlpha=(near?.86:.57)*(.72+.28*sin(t*2+phase))
      if(rain) line(x,y,x-1,y+5,'#e7ffff')
      else if(glyphs && i%3===0){
        ctx.font='8px monospace'
        ctx.fillStyle=id==='glyph'?'#ffb1cd':'#f8fff8'
        ctx.fillText('<>/*{}+=~'[i%9],x,y)
      }else if(petals){
        rect(x,y,near?3:2,1,'#ff749a')
        rect(x+1,y-1,2,1,'#ffe3eb')
      }else if(embers) rect(x,y,1,near?3:1,i%2?'#ffe937':'#fa623e')
      else{
        rect(x,y,1,1,'#fffadc')
        if(near && sin(t*2+phase)>.65){
          rect(x-1,y,3,1,'#ffed96')
          rect(x,y-1,1,3,'#fff9c2')
        }
      }
    }
    ctx.globalAlpha=1
  }
  function background(p,t,night) {
    const [sky,mist,water,deep,far,near,sun]=colors(p)
    fade(0,horizon,sky,mist)
    const sx=round(w*(portrait?.82:.665)+sin(p*3.14)*w*.095+swayX*3)
    const sy=horizon-(portrait?94:102)-round(sin(p*4)*15)
    const glow=ctx.createRadialGradient(sx,sy,16,sx,sy,85)
    glow.addColorStop(0,night>.5?'#92e9ff50':'#fff6ba90')
    glow.addColorStop(1,'#fffbe000')
    rect(sx-86,sy-86,172,172,glow)
    atmosphere(p,t,night,sx,sy)
    oval(sx,sy,23,23,sun)
    ctx.globalAlpha=1-clamp(night*1.8)*.94
    for(let i=0;i<9;i++){
      const scale=[.42,.27,.75,1.1,.5,.62,1,.34,.8][i]
      const x=wrap((.1+i*.31-p*.29)*w+98,w*2.79)-98
      const y=horizon-([3,6,24,57,29,11,25,65,12][i])
      draw(clouds,x-82*scale+sin(t*.2+i)*5+swayX*8,y-78*scale+swayY*3,scale)
    }
    ctx.globalAlpha=1
    for(let i=0;i<2;i++){
      for(let j=0;j<w;j++){
        const u=j+p*w*(.32+i*.22)-swayX*(4+i*6)
        const depth=6+sin(u*.047+i)*5+sin(u*.103)*2+sin(u*.02+i*2)*5
        rect(j,horizon-depth+i*5,1,25,i?near:far)
      }
    }
    fade(horizon,h,water,deep)
    seed=17
    for(let i=0;i<w*1.55;i++){
      const x=wrap(random()*w-p*w*.62,w), y=horizon+random()*(h-horizon)
      const glow=abs(x-sx)<random()*35
      rect(x+sin(t+y)*2,y,random()*11,1,glow?'#fffaaa77':sin(t*2+i)>.94?'#fffde9':'#e1fff92b')
    }
    drift(p,t,false)
  }
  // At constant magnification, turn through the harbour as the visitor
  // scrolls. Most of each stop is spent in orbit, with a short lateral
  // crossing to the next island. A horizontal drag adds an independent yaw.
  const orbit = document.querySelector('.orbit')
  const turns = stops.map(()=>0)
  const startAngle = stops.map(section=>Number(section.dataset.yaw))
  const cityStops = stops.map(({id})=>['ezra-bot','presence','cinehub'].includes(id))
  const radians = Math.PI / 180
  let drag = null

  function heading(index,p){
    return startAngle[index] + turns[index] + (p-index)*6.5
  }
  function pitchAt(delta) {
    return (20+9*sin(delta*Math.PI)**2+3*sin(delta*2*Math.PI))*radians
  }
  function snapshot(){
    const p=still?round(position):position
    const i=round(p)
    const station=stops[i]
    // The renderer reuses a single frame, so keep a copy for the print job.
    const island=document.createElement('canvas')
    const model=models[i](heading(i,p),pitchAt(i-p),still?1:clock())
    island.width=model.width
    island.height=model.height
    island.getContext('2d').drawImage(model,0,0)
    return {
      ...station.dataset, id:station.id, night:station.classList.contains('night'),
      frequency:(88.1+19.8*i/(stops.length-1)).toFixed(1),
      island, palette:colors(i), plane:biplane, cloud:clouds
    }
  }
  function spin(delta) {
    orbit.classList.add('used')
    turns[round(position)] += delta
    requestRender()
  }
  orbit.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0) return
    drag={id:event.pointerId,x:event.clientX,origin:event.clientX,y:event.clientY,moved:false}
    orbit.setPointerCapture(event.pointerId)
  })
  orbit.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId) return
    if(!drag.moved){
      if(Math.abs(event.clientX-drag.origin)<5) return
      drag.moved=true
    }
    burst(event.clientX*w/canvas.clientWidth,event.clientY*h/canvas.clientHeight,3,clock(),'gold')
    spin((event.clientX-drag.x)*Math.PI/orbit.clientWidth)
    drag.x=event.clientX
  })
  orbit.addEventListener('pointerup',event=>{
    if(drag?.id===event.pointerId && !drag.moved && abs(event.clientY-drag.y)<7) activate()
  })
  window.addEventListener('pointermove',event=>{
    if(still || event.pointerType!=='mouse') return
    pointer.x=event.clientX/window.innerWidth-.5
    pointer.y=event.clientY/window.innerHeight-.5
  },{passive:true})
  orbit.addEventListener('lostpointercapture',()=>{drag=null})
  orbit.addEventListener('keydown',event=>{
    if(event.key==='Enter' || event.key===' ') activate()
    else if(event.key==='Home') spin(-turns[round(position)])
    else if(event.key==='ArrowRight' || event.key==='ArrowUp') spin(15*radians)
    else if(event.key==='ArrowLeft' || event.key==='ArrowDown') spin(-15*radians)
    else return
    event.preventDefault()
  })

  let lastFire=-10
  function paint(p,t) {
    const station=round(p), id=stops[station].id
    const sceneWeight=i=>clamp((.75-abs(p-i))*2)
    const night=stops.reduce((total,stop,i)=>total+(stop.classList.contains('night')?sceneWeight(i):0),0)
    swayX=still?0:swayX+(pointer.x-swayX)*.24
    swayY=still?0:swayY+(pointer.y-swayY)*.24
    if(!still && id==='world' && t-lastFire>.85){
      burst(w*(.54+Math.random()*.4),horizon-82-Math.random()*65,48,t,'rainbow')
      lastFire=t
    }
    ctx=canvas.getContext('2d')
    background(p,t,night)
    // A small boat passes in front of the distant hills.
    const x=wrap(w*(portrait ? .16 : .36)-p*w*.8+sin(t*.4)*4,w*2)
    const y=horizon+16+sin(t*1.6)
    rect(x,y-23,1,24,ink)
    for(let i=0;i<20;i++){
      rect(x-1-i*.5,y-21+i,i*.5,1,cream)
      if(i>5) rect(x+2,y-21+i,(i-5)*.55,1,'#ffac57')
    }
    rect(x-12,y,24,2,ink)
    rect(x-10,y+2,19,2,red)
    rect(x-13,y+4,26,1,cream)
    const focus=w*(portrait ? .54 : .747)+swayX*4
    const travel=210
    const push=sin(p*Math.PI)**2
    const dialAngle=heading(round(p),p)
    const degrees=String((round(dialAngle/radians)%360+360)%360)
    if(orbit.getAttribute('aria-valuenow')!==degrees) orbit.setAttribute('aria-valuenow',degrees)
    ctx=scenery.getContext('2d')
    ctx.clearRect(0,0,w,h)
    ctx.globalAlpha=cityStops.reduce((sum,city,i)=>sum+(city?sceneWeight(i):0),0)*.62
    draw(skyline,focus-155+sin(p*2)*25+swayX*9,horizon-185)
    ctx.globalAlpha=1
    for(let i=Math.max(0,floor(p));i<=Math.min(models.length-1,Math.ceil(p));i++){
      const delta=i-p
      if(abs(delta)>.66) continue
      ctx.globalAlpha=clamp((.66-abs(delta))/.1)
      const slide=clamp((abs(delta)-.34)/.32)
      const x=focus+Math.sign(delta)*travel*slide*slide*(3-2*slide)
      const pitch=pitchAt(delta)
      const pulse=still || actionIndex!==i ? 0 : sin(Math.PI*clamp((t-actionStart)/1.2))
      const yaw=heading(i,p)
      const island=models[i](yaw,pitch,t,pulse)
      const waterline=horizon+(portrait ? 1 : 4)+round(swayY*3)
      // Sample horizontal strips of the current frame below the waterline.
      const alpha=ctx.globalAlpha
      for(let row=0;row<75;row+=2){
        ctx.globalAlpha=alpha*.26*(1-row/75)
        ctx.drawImage(island,0,islandRenderer.cy-row,240,2,
          round(x-islandRenderer.cx+sin(row*.48+t*3)*3),waterline+row+4,240,2)
      }
      ctx.globalAlpha=alpha
      if(i===0){
        const lampX=x-18*cos(yaw)+5*sin(yaw)
        const lampY=waterline-118*cos(pitch)+(5*cos(yaw)+18*sin(yaw))*sin(pitch)
        const sweep=sin(t*1.2+yaw)*(75+65*pulse)
        const beam=ctx.createLinearGradient(lampX,lampY,lampX+sweep,lampY-3)
        beam.addColorStop(0,'#ffef98')
        beam.addColorStop(1,'#fffad600')
        ctx.fillStyle=beam
        ctx.beginPath()
        ctx.moveTo(lampX,lampY)
        ctx.lineTo(lampX+sweep,lampY-16)
        ctx.lineTo(lampX+sweep,lampY+19)
        ctx.fill()
      }
      // Water ripples and a contact shadow tie the model to the sea.
      oval(x,waterline+3,90,round(75*sin(pitch)),'#1129574d')
      for(let j=0;j<32;j++){
        const angle=j*.19635
        rect(x+cos(angle)*88,waterline+sin(angle)*76*sin(pitch)+sin(j+t*2),7,1,'#ffeeda99')
      }
      draw(island,x-islandRenderer.cx,waterline-islandRenderer.cy)
    }
    ctx.globalAlpha=1
    // Atmospheric haze behind the captions on wide screens.
    if(!portrait){
      ctx.globalCompositeOperation='destination-in'
      rect(0,0,w,h,mistMask)
      ctx.globalCompositeOperation='source-over'
    }
    ctx=canvas.getContext('2d')
    ctx.drawImage(scenery,0,0)

    drift(p,t,true)

    for(let i=0;i<4 && night<.5;i++){
      const a=focus-78+sin(t*.11+i-p*5)*14+i*8,b=horizon-94+cos(i*7+t*.45)*10-i*6
      for(let j=-4;j<=4;j++) rect(a+j,b+abs(j)*sin(t*3+i)*.44+(j===0?1:0),1,1,ink)
    }


    // Foreground shrubs slide past the lens.
    for(let i=0;i<7;i++){
      const x=focus+((i-.5)*.5-(p%1))*travel*2.5+swayX*43
      draw(leaves,x-82,h-63)
    }
    draw(leaves,-89+swayX*24,h-79+swayY*16)
    draw(leaves,w-72+swayX*24,h-84+swayY*16)
    const planeX=round(w*(portrait?.065:.51)+push*w*(portrait?.32:.09)+swayX*24+sin(t*.6)*6)
    const cruise = portrait ? horizon-105 : horizon-143
    const planeY=round(cruise-(portrait?4:27)*push+sin(t*1.5)*3)
    for(let i=1;i<6;i++) rect(planeX-i*6,planeY+11+sin(i+t*4)*2,4,1,'#fffde3bb')
    draw(biplane,planeX,planeY)
    fireworks(t)
    rect(planeX+32,planeY+7+sin(t*20)*3,2,9-sin(t*20)*6,cream)
  }

  let animation, last = 0
  function render(now) {
    animation = undefined
    if(!w || document.hidden || document.querySelector("dialog[open]")) return
    if(still) {
      paint(round(position),1)
      return
    }
    // Keep subtle idle animation inexpensive. A tap or camera movement
    // should still respond on the next frame.
    if(last===0 || now-last>66 || now/1000-actionStart<1.2) {
      paint(position,now/1000)
      last=now
    }
    animation=requestAnimationFrame(render)
  }
  function requestRender(){
    last=0
    animation ??= requestAnimationFrame(render)
  }
  function resize() {
    const width=canvas.clientWidth, height=canvas.clientHeight
    portrait=width<=580 || (width<=760 && height>620)
    const scale=portrait?Math.min(width/238,height/506,Math.max(.9,(height-420)/175)):Math.min(width/480,height/295)
    w=canvas.width=scenery.width=round(width/scale)
    h=canvas.height=scenery.height=round(height/scale)
    ctx=canvas.getContext('2d')
    ctx.imageSmoothingEnabled=false
    ctx=scenery.getContext('2d')
    ctx.imageSmoothingEnabled=false
    horizon=portrait ? h-round(145/scale)-39 : round(h*.65)
    const focus=w*(portrait ? .54 : .747)
    orbit.style.left=(focus-95)*width/w+'px'
    orbit.style.top=(horizon-150)*height/h+'px'
    orbit.style.width=190*width/w+'px'
    orbit.style.height=186*height/h+'px'
    mistMask=ctx.createLinearGradient(w*.426,0,w*.565,0)
    mistMask.addColorStop(0,'transparent')
    mistMask.addColorStop(1,'black')
    requestRender()
  }
  new ResizeObserver(resize).observe(canvas)
  document.addEventListener('visibilitychange',requestRender)
  for(const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close',requestRender)
  function setMotion(enabled){
    still=!enabled
    document.documentElement.classList.toggle('still',still)
    document.querySelector('#motion').textContent=enabled?'Motion on':'Motion off'
    document.querySelector('#motion').setAttribute('aria-pressed',String(enabled))
    sparks.length=0
    requestRender()
  }
  setMotion(!reduced.matches)
  document.querySelector('#motion').onclick=()=>setMotion(still)
  reduced.addEventListener('change',()=>setMotion(!reduced.matches))
  function seek(value){
    if(round(position)!==round(value)){
      sparks.length=0
      if(!still) burst(w*(portrait?.54:.747),horizon-74,32,clock(),'rainbow')
    }
    position=value
    requestRender()
  }
  return {seek,snapshot}
})()
