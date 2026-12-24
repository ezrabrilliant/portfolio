// Pixel sky, sea and foreground around the rotating 3D islands.
const coast = (() => {
  const canvas = document.querySelector('canvas')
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
  const leaves = sprite(164,120,foliage)
  const clouds = sprite(164,92,()=>cloud(82,78,55))

  // Daylight, sunset, midnight and the warm morning over the village.
  const palettes = [
    ['#64c7f6','#cbf6f3','#26b7d1','#1665ac','#87cde0','#509bbc','#fff6b1'],
    ['#ff9184','#ffe8a1','#e7826b','#803d76','#fca26d','#af5864','#fff7bb'],
    ['#101545','#64489d','#3c3487','#101b51','#4c4088','#262863','#b4fcff'],
    ['#75d8d9','#fff8ac','#43bea7','#197d88','#98ce88','#499776','#fff498']
  ].map(row=>row.map(hex=>hex.slice(1).match(/../g).map(n=>parseInt(n,16))))

  function colors(p) {
    const i=floor(p)
    const t=clamp((p-i-.24)/.52)
    const transition=t*t*(3-2*t)
    return palettes[i].map((rgb,j)=>{
      const end=palettes[Math.min(3,i+1)][j]
      return 'rgb('+rgb.map((v,c)=>round(v+(end[c]-v)*transition)).join(',')+')'
    })
  }
  function draw(image,x,y,scale=1) {
    ctx.drawImage(image,round(x),round(y),round(image.width*scale),round(image.height*scale))
  }
  function background(p,t,night) {
    const [sky,mist,water,deep,far,near,sun]=colors(p)
    fade(0,horizon,sky,mist)
    // Late afternoon passes through a bright golden sky.
    if(p<1){
      ctx.globalAlpha=sin(p*Math.PI)**6
      fade(0,horizon,'#70cdec','#ffdf93')
      ctx.globalAlpha=1
    }
    const sx=round(w*(portrait?.82:.666)+sin(p*3.14)*w*.095)
    const sy=horizon-(portrait?94:102)-round(sin(p*4)*15)
    ctx.globalAlpha=.15
    oval(sx,sy,31,31,sun)
    ctx.globalAlpha=1
    oval(sx,sy,23,23,sun)
    if(night>0){
      ctx.globalAlpha=night
      seed=97
      for(let i=0;i<98;i++) {
        const x=(random()*w+w-p*.06*w)%w, y=random()*horizon*.74
        rect(x,y,1,1,cream)
        if(sin(t+i)>.96) {
          rect(x-1,y,3,1,cream)
          rect(x,y-1,1,3,cream)
        }
      }
      ctx.globalAlpha=1
    }
    // Repeat the clouds and hills at increasing distances from the camera.
    ctx.globalAlpha=1-clamp(night*1.8)*.94
    for(let i=0;i<9;i++){
      const scale=[.42,.27,.75,1.1,.5,.62,1,.34,.8][i]
      const x=(.1+i*.31-p*.29)*w
      const y=horizon-([3,6,24,57,29,11,25,65,12][i])
      draw(clouds,x-82*scale+sin(t*.2+i)*5,y-78*scale,scale)
    }
    ctx.globalAlpha=1
    for(let i=0;i<2;i++){
      for(let j=0;j<w;j++){
        const u=j+p*w*(.32+i*.22)
        const depth=6+sin(u*.047+i)*5+sin(u*.103)*2+sin(u*.02+i*2)*5
        rect(j,horizon-depth+i*5,1,25,i?near:far)
      }
    }
    fade(horizon,h,water,deep)
    seed=17
    for(let i=0;i<w*1.55;i++) {
      const x=(random()*w+w*3-p*w*.62)%w, y=horizon+random()*(h-horizon)
      const glow=abs(x-sx)<random()*35
      rect(x,y,random()*11,1,glow?'#fffaaa77':sin(t*2+i)>.94?'#fffde9':'#e1fff92b')
    }
  }


  // At constant magnification, turn through the harbour as the visitor
  // scrolls. Most of each stop is spent in orbit, with a short lateral
  // crossing to the next island. A horizontal drag adds an independent yaw.
  const orbit = document.querySelector('.orbit')
  const turns = [0,0,0,0]
  const startAngle = [-.53,.42,-.3,.58]
  const radians = Math.PI / 180
  let drag = null

  function heading(index,p){
    return startAngle[index] + turns[index] + (p-index)*6.5
  }
  function spin(delta) {
    orbit.classList.add('used')
    turns[round(position)] += delta
    requestRender()
  }
  orbit.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0) return
    drag={id:event.pointerId,x:event.clientX}
    orbit.setPointerCapture(event.pointerId)
  })
  orbit.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId) return
    spin((event.clientX-drag.x)*Math.PI/orbit.clientWidth)
    drag.x=event.clientX
  })
  orbit.addEventListener('lostpointercapture',()=>{drag=null})
  orbit.addEventListener('keydown',event=>{
    if(event.key==='Home') spin(-turns[round(position)])
    else if(event.key==='ArrowRight' || event.key==='ArrowUp') spin(15*radians)
    else if(event.key==='ArrowLeft' || event.key==='ArrowDown') spin(-15*radians)
    else return
    event.preventDefault()
  })

  function paint(p,t) {
    const night=clamp(1-abs(p-2)*1.65)
    ctx=canvas.getContext('2d')
    background(p,t,night)
    const focus=w*(portrait ? .54 : .747)
    const travel=210
    const push=sin(p*Math.PI)**2
    const dialAngle=heading(round(p),p)
    const degrees=String((round(dialAngle/radians)%360+360)%360)
    if(orbit.getAttribute('aria-valuenow')!==degrees) orbit.setAttribute('aria-valuenow',degrees)
    ctx=scenery.getContext('2d')
    ctx.clearRect(0,0,w,h)
    ctx.globalAlpha=clamp(1-abs(p-2)*2)*.68
    draw(skyline,focus-155+(2-p)*travel*.5,horizon-185)
    ctx.globalAlpha=1
    for(let i=0;i<islands.length;i++){
      const delta=i-p
      if(abs(delta)>.66) continue
      ctx.globalAlpha=clamp((.66-abs(delta))/.1)
      const slide=clamp((abs(delta)-.34)/.32)
      const x=focus+Math.sign(delta)*travel*slide*slide*(3-2*slide)
      const pitch=(20+9*push+3*sin(delta*2*Math.PI))*radians
      const island=islands[i](heading(i,p),pitch,t)
      const waterline=horizon+(portrait ? 1 : 4)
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

    // A small boat passes in front of the distant hills.
    const x=w*(portrait ? .16 : .36)-p*w*.8+sin(t*.4)*4,y=horizon+16+sin(t*1.6)
    rect(x,y-23,1,24,ink)
    for(let i=0;i<20;i++){
      rect(x-1-i*.5,y-21+i,i*.5,1,cream)
      if(i>5) rect(x+2,y-21+i,(i-5)*.55,1,'#ffac57')
    }
    rect(x-12,y,24,2,ink)
    rect(x-10,y+2,19,2,red)
    rect(x-13,y+4,26,1,cream)

    for(let i=0;i<4 && night<.5;i++){
      const a=focus-78+sin(t*.11+i-p*5)*14+i*8,b=horizon-94+cos(i*7+t*.45)*10-i*6
      for(let j=-4;j<=4;j++) rect(a+j,b+abs(j)*sin(t*3+i)*.44+(j===0?1:0),1,1,ink)
    }


    // Foreground shrubs slide past the lens.
    for(let i=0;i<7;i++){
      const x=focus+((i-.5)*.5-p)*travel*2.5
      draw(leaves,x-82,h-63)
    }
    draw(leaves,-89,h-79)
    draw(leaves,w-72,h-84)
    const planeX=round(w*(portrait?.065:.51)+push*w*(portrait?.32:.09))
    const cruise = portrait ? horizon-105 : horizon-143
    const planeY=round(cruise-(portrait?4:27)*push+sin(t*1.5)*3)
    for(let i=1;i<6;i++) rect(planeX-i*6,planeY+11+sin(i+t*4)*2,4,1,'#fffde3bb')
    draw(biplane,planeX,planeY)
    rect(planeX+32,planeY+7+sin(t*20)*3,2,9-sin(t*20)*6,cream)
  }

  let animation, last = 0
  function render(now) {
    animation = undefined
    if(!w) return
    if(reduced.matches) {
      paint(round(position),1)
      return
    }
    if(last===0 || now-last>66) {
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
  reduced.addEventListener('change',requestRender)
  return value=>{
    position=value
    requestRender()
  }
})()
