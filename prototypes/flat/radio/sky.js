import { makePlane } from './biplane.js'
import { airspace, aligned, clamp, legSeconds } from './course.js'

const { sin, cos, round, min, max, abs, PI } = Math
const tau = 2 * PI
const mod = (x,n) => (x%n+n)%n
const smooth = t => t*t*(3-2*t)
const mix = (a,b,f) => a+(b-a)*f
const cream = '#fff9db'

// Each row holds zenith, horizon, surf, deep water and distant land colours.
const skies = [
  [0x299cf4, 0xbdf8ff, 0x35cacf, 0x1258ac, 0x5ab4ca],
  [0x8a6cc9, 0xffd197, 0xf5926b, 0x4f397f, 0xb06380],
  [0x090e3f, 0x8463b9, 0x375293, 0x0b1c55, 0x353571]
]
function daylight(time) {
  const step = clamp(Math.floor(time / legSeconds - .5),0,1)
  const f = smooth(clamp((time/legSeconds - step - .60)/.7))
  const palette = skies[step].map((a,i) => {
    const b = skies[step+1][i]
    return 'rgb('+[16,8,0].map(k=>round(((a>>k)&255)*(1-f)+((b>>k)&255)*f)).join(',')+')'
  })
  return { palette, dusk:step+f, night:step*f }
}

// Draw overlapping lobes into a small sprite once. Whole pixel runs keep
// the cloud edges crisp when the camera passes through their layer.
function cloud(seed) {
  const canvas = document.createElement('canvas')
  canvas.width=144
  canvas.height=68
  const c=canvas.getContext('2d')
  const puffs=[]
  for(let i=-5;i<=5;i++) {
    const radius = 14+(5-abs(i))*2+5*sin(seed+i*4.3)
    puffs.push([72+i*11,51-radius*.66+sin(i+seed)*4,radius])
  }
  for (const [dy,paint] of [[5,'#6eb8e0'],[0,'#d1eaff'],[-6,'#fffcec']]) {
    c.fillStyle=paint
    for(const [x,y,r] of puffs) {
      for(let j=-Math.floor(r);j<r;j++) {
        const dx=round(Math.sqrt(r*r-j*j))
        c.fillRect(round(x)-dx,round(y)+j+dy,dx*2,1)
      }
    }
  }
  return canvas
}

export function createSky(canvas, renderer, models) {
  const ctx=canvas.getContext('2d',{alpha:false})
  const plane=makePlane(renderer)
  const clouds=[cloud(9),cloud(1),cloud(5)]
  let seed=75
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const glints=Array.from({length:1600},()=>[random()*6,random()*4-2,random()])
  let w, h, horizon, portrait, field
  function resize() {
    const scale = max(1, min(canvas.clientWidth/276,canvas.clientHeight/304),
      canvas.clientWidth/740, canvas.clientHeight/640)
    w=canvas.width=round(canvas.clientWidth/scale)
    h=canvas.height=round(canvas.clientHeight/scale)
    ctx.imageSmoothingEnabled=false
    portrait=w<h*1.03
    field=airspace(w,h)
    return field
  }
  function block(x,y,width,height,paint){
    ctx.fillStyle=paint
    ctx.fillRect(round(x),round(y),round(width),round(height))
  }
  function disc(x,y,r,paint) {
    for(let i=-Math.floor(r);i<=r;i++){
      const a=round(Math.sqrt(r*r-i*i))
      block(x-a,y+i,a*2,1,paint)
    }
  }
  function gradient(top,bottom,from,to,x=0,width=w) {
    const wash=ctx.createLinearGradient(0,top,0,bottom)
    wash.addColorStop(0,from)
    wash.addColorStop(1,to)
    block(x,top,width,bottom-top,wash)
  }
  function sparkle(x,y,r,paint) {
    block(x-r,y,2*r+1,1,paint)
    block(x,y-r,1,2*r+1,paint)
  }
  function landscape(t,trip,departure) {
    const {palette,dusk,night}=daylight(trip.time)
    const [sky,air,surf,deep,land]=palette
    const sx=round(w*mix(.83,.76-.46*dusk/2,departure)-trip.x*6)
    const sy=round(horizon-h*(.20-.115*sin(dusk*PI*.5)))
    const radius=min(w,h)*.086
    gradient(0,horizon,sky,air)
    if(night>0){
      for(let i=0;i<146;i++){
        const x=mod(i*313.7+trip.x*5,w), y=mod(i*i*7.13,horizon)
        ctx.globalAlpha=night*(.64+.35*sin(i+t*2))
        sparkle(x,y,i%14===0?1:0,cream)
      }
      ctx.globalAlpha=night*.36
      for(let x=0;x<w;x+=3){
        const y=round(h*.26+16*sin(x*.022+t*.6)+6*cos(x*.04))
        gradient(y-48,y,'#39ffd800','#4cffccdf',x,3)
        gradient(y,y+12,'#4cffccdf','#39ffd800',x,3)
      }
      ctx.globalAlpha=1
    }
    const halo=ctx.createRadialGradient(sx,sy,radius,sx,sy,radius*3.8)
    halo.addColorStop(0,night>.5?'#bcf9ff8f':'#fff5a4ca')
    halo.addColorStop(1,'#fff1a900')
    block(0,0,w,horizon,halo)
    disc(sx,sy,radius,night>.5?'#cfffff':'#fff9bf')

    for(let j=0;j<16;j++){
      const size=.28+.09*(j%5)
      const x=mod(j*57.4+t*(1+j%4)-trip.x*12,w+140)-70
      const y=horizon-h*(.08+mod(j*35.7,31)/100)
      ctx.globalAlpha=(.54+.33*sin(j*3))*(1-.86*night)
      ctx.drawImage(clouds[j%3],round(x-72*size),round(y-33*size),round(144*size),round(68*size))
    }
    ctx.globalAlpha=1
    for(let i=0;i<2;i++){
      ctx.globalAlpha=.46+i*.41
      for(let x=0;x<w;x++){
        const u=x+trip.x*(8+i*12)+i*134
        const y=round((.5+.5*cos(u*.039))*(12+5*sin(u*.09))+3*cos(u*.15)+8-i*5)
        block(x,horizon-y,1,y+1,land)
      }
    }
    ctx.globalAlpha=1
    gradient(horizon,h,surf,deep)
    // A plane of glints recedes towards the vanishing point. Z moves at
    // constant speed, so the nearby wavelets travel faster than distant ones.
    for(const [distance,across,size] of glints){
      const z=.28+mod(distance-t*.17-trip.time*.57,6)
      const depth=.42/z
      const x=w*.5+across*w*depth-trip.x*field.x*.7*depth
      const y=horizon+(h-horizon)*depth
      if(x<0||x>=w||y>=h) continue
      const lit=abs(x-sx)<(radius+depth*55)*size
      block(x,y,1+depth*(6+12*size),1,lit?'#fff5abbb':sin(t*2+size*28)>.97?'#efffffcc':'#b3f8ff4f')
    }
    for(let i=0;i<8;i++){
      const x=mod(w*.24-i*10+sin(t*.22+i)*6-trip.x*13,w)
      const y=horizon-34+cos(i*.7+t*.6)*12
      for(let j=-3;j<=3;j++) block(x+j,y+abs(j)*sin(i+4*t)*.49,1,1,'#172e55')
    }
  }

  function island(stop,x,y,size,yaw,t,fade=1) {
    const tile=models[stop.id](Number(stop.dataset.yaw)+yaw,.29+size*.105,t)
    const left=round(x-renderer.cx*size)
    const width=round(tile.width*size)
    ctx.globalAlpha=.36*fade
    for(let row=0;row<62;row+=3){
      ctx.drawImage(tile,0,renderer.cy-row,tile.width,3,
        left+round(sin(row*.35+t*3)*size*4),round(y+row*size),width,Math.ceil(3*size))
    }
    ctx.globalAlpha=fade
    ctx.drawImage(tile,left,round(y-renderer.cy*size),width,round(tile.height*size))
    ctx.globalAlpha=1
  }

  // At the end of each leg a little striped parachute carries the letter
  // from the aircraft down to the dock as the island passes alongside.
  function delivery(trip,x,y,scale,dist) {
    const f=clamp((4.1-dist)/2.7)
    if(f<=0 || f>=1) return
    const travel=smooth(clamp(f*1.7))
    const u=mix(w*.5+trip.x*field.x,x,travel)+sin(f*12)*6
    const v=mix(h*.60+trip.y*field.y,y-69*scale,travel)-sin(PI*f)*h*.26
    ctx.globalAlpha=clamp(min(f,1-f)*8)
    const ink='#502540'
    for(let j=0;j<15;j++) {
      block(u-12+j*.6,v-19+j,1,1,ink)
      block(u+12-j*.6,v-19+j,1,1,ink)
    }
    for(let i=-14;i<=14;i++){
      const height=round(Math.sqrt(196-i*i)*.82)
      block(u+i,v-18-height,1,height+1,ink)
      if(height) block(u+i,v-17-height,1,height,abs(i)<4||abs(i)>9?'#ff503a':cream)
    }
    block(u-10,v-6,21,14,ink)
    block(u-9,v-5,19,12,cream)
    for(let i=-9;i<=9;i++) block(u+i,v+2-abs(i)*.72,1,2,'#da5038')
    ctx.globalAlpha=1
  }

  function islands(route,trip,t,departure) {
    for(let i=route.length-1;i>=0;i--){
      const dist=(i+1)*legSeconds-trip.time
      if((dist>16 && (i>1 || departure===1)) || dist<-.4) continue
      const perspective=1/(1+dist*.31)
      const side=i%2===0?1:-1
      const x=w*.5+(side*(w*.26+field.x*.9)-trip.x*field.x*.43)*perspective
      const y=horizon+h*.51*perspective
      const scale=min(w,h)*.0062*perspective
      const yaw=side*(perspective-.41)*1.7
      const opacity=clamp((16-dist)/5)
      if(departure===1) {
        island(route[i],x,y,scale,yaw,t,opacity)
        delivery(trip,x,y,scale,dist)
      } else {
        const dockX=i===0?(portrait?.17:.81):(portrait?.89:.535)
        const dockY=i===0?(portrait?.20:.26):.07
        const dockSize=i===0?(portrait?.0029:.0031):.00135
        island(route[i],mix(w*dockX,x,departure),mix(horizon+h*dockY,y,departure),
          mix(min(w,h)*dockSize,scale,departure),mix(i?.18:.14*sin(t*.33),yaw,departure),
          t,mix(1,opacity,departure))
      }
    }
  }

  function drawPlane(x,y,size,yaw,pitch,bank,t) {
    const tile=plane(yaw,pitch,t,bank)
    ctx.drawImage(tile,round(x-renderer.cx*size),round(y-renderer.cy*size),
      round(tile.width*size),round(tile.height*size))
  }

  function hoop(x,y,r,onTarget,t,opacity) {
    // Pixel annulus with a dark rim, lit outer edge and moving studs.
    const light=onTarget?'#bcff99':'#fff99b'
    const face=onTarget?'#39e796':'#ffc624'
    const shade=onTarget?'#118066':'#e36a21'
    const thickness=max(5,round(r*.19))
    const outer=r+thickness
    ctx.globalAlpha=opacity
    for(let dy=-outer;dy<=outer;dy++){
      if(y+dy<0 || y+dy>h) continue
      const dx=round(Math.sqrt(outer*outer-dy*dy))
      const hole=abs(dy)>=r?0:round(Math.sqrt(r*r-dy*dy))
      for(const sign of [-1,1]){
        const start=sign===1?x+hole:x-dx
        const width=dx-hole
        block(start,y+dy,width,1,'#532b46')
        if(width>2) block(start+1,y+dy,width-2,1,shade)
        if(width>3) block(start+1,y+dy,width-3,1,dy<-r*.4?light:face)
      }
    }
    for(let i=0;i<10;i++){
      const a=t*.75+i*tau/10
      const radius=r+thickness*.52
      sparkle(x+radius*cos(a),y+radius*sin(a),round(thickness*.25),cream)
    }
    ctx.globalAlpha=1
  }

  function flight(trip,t,departure) {
    const x=w*.5+field.x*trip.x, y=h*.60+field.y*trip.y
    const vanX=w*.5-field.x*.20*trip.x, vanY=horizon-field.y*.13*trip.y
    for(let j=0;j<18;j++){
      const z=.35+mod(j*1.79-t*.69,5)
      const cx=vanX+((j%2?1:-1)*w*(.72+sin(j)*.18)-trip.x*field.x*.5)/z
      const cy=vanY-(.08+.13*cos(j*.77))*h/z
      const size=1.36/z
      ctx.globalAlpha=clamp(1-z/4)*.8*departure
      ctx.drawImage(clouds[j%3],round(cx-size*72),round(cy-size*34),round(size*144),round(size*68))
    }
    ctx.globalAlpha=1
    for(let i=0;i<52;i++){
      const angle=i*2.6
      const z=.26+mod(i*2.438-t,3.6)
      const u=w*cos(angle)*.49, v=h*sin(angle)*.46
      const streak=clamp(1.5-z)*9
      if(!streak) continue
      for(let j=0;j<streak;j++){
        const k=1/z+j*.004
        block(vanX+u*k,vanY+v*k,1,1,'#fffddf99')
      }
    }
    for(let i=min(trip.next+2,trip.gates.length-1);i>=trip.next-1;i--){
      const gate=trip.gates[i]
      if(!gate) continue
      const eta=gate.time-trip.time
      const distance=1+eta*.9
      const u=w*.5+gate.x*field.x
      const v=h*.60+gate.y*field.y
      if(eta<0) {
        if(eta>-.68 && gate.hit) {
          if(eta>-.32) hoop(round(u),round(v),round(field.radius*(1-eta*3)),true,t,1+eta/.32)
          for(let j=0;j<44;j++){
            const a=j*2.4
            const d=field.radius*(1-eta*(1.4+.55*sin(j)))
            ctx.globalAlpha=clamp((eta+.68)*2)
            sparkle(u+d*cos(a),v+d*sin(a)+eta*eta*55,j%4?1:2,j%2?cream:'#ffc424')
          }
          ctx.globalAlpha=1
        }
        continue
      }
      const current=i===trip.next
      // The nearest hoop moves towards its actual crossing point early,
      // so following its centre with a mouse is a valid steering strategy.
      const approach=mix(1/distance,1,smooth(clamp(1-eta/2.4)))
      const cx=round(mix(vanX,u,approach)), cy=round(mix(vanY,v,approach))
      hoop(cx,cy,round(field.radius/distance),current && aligned(trip,gate,field) && eta<1.45,t,
        departure*(current?1:clamp(1-eta/6)*.69))
    }

    const scale=field.radius*.0101
    const bank=trip.bank+.035*sin(t*3)
    for(const side of [-1,1]){
      const wingX=x+cos(bank)*side*74*scale
      const wingY=y+(-22+sin(bank)*side*74)*scale
      for(let j=0;j<19;j++){
        const p=j/18
        ctx.globalAlpha=(1-p)*.76*departure
        const spread=p*scale*(side*23-trip.vx*18)
        block(wingX+spread,wingY+p*scale*65,2,2,cream)
      }
    }
    ctx.globalAlpha=1
    if(departure===1) drawPlane(x,y,scale,-trip.bank*.43,.37-trip.pitch,bank,t)
  }

  function paint(route,trip,t,menu,quiet=false) {
    const departure=menu||trip.done?0:quiet?1:smooth(clamp(trip.time/1.05))
    horizon=round(h*mix(portrait?.28:.54,.435,departure)-trip.y*field.y*.1)
    landscape(t,trip,departure)
    if(trip.done) {
      const k=min(w,h)
      for(let i=0;i<90;i++){
        const x=w*(portrait?.52:.76)+k*.40*cos(2.4*i)
        const y=h*(portrait?.235:.48)+k*.30*sin(3.6*i)
        sparkle(x,y,i%4?1:2,i%3?'#ffcf5d':cream)
      }
      island(route[trip.leg],w*(portrait?.53:.74),h*(portrait?.35:.76),
        k*(portrait?.0034:.0042),0,t)
      drawPlane(w*(portrait?.22:.56),h*(portrait?.17:.24),k*.00195,-2.0,.24,.15,t)
      return
    }
    islands(route,trip,t,departure)
    if(!menu) flight(trip,t,departure)
    if(departure<1){
      const k=min(w,h)
      const scale=portrait?min(k*.0051,h*.003):min(k*.0052,w*.0029)
      const x=w*(portrait?.53:.726), y=h*(portrait?.21:.345)+3*sin(t*1.7)
      for(let j=0;j<13;j++){
        const phase=mod(j+t*8,13)
        ctx.globalAlpha=(1-phase/13)*(1-departure)
        block(x-(46+phase*8)*scale,y+phase*scale*.63+sin(t*5-phase)*2,scale*4,1,cream)
      }
      ctx.globalAlpha=1
      drawPlane(mix(x,w*.5+field.x*trip.x,departure),mix(y,h*.60+field.y*trip.y,departure),
        mix(scale,field.radius*.0101,departure),mix(-2.13+.13*sin(t*.73),-trip.bank*.43,departure),
        mix(.28,.37-trip.pitch,departure),mix(.06+.10*sin(t),trip.bank,departure)+.28*sin(PI*departure),t)
    }
  }

  return {paint,resize}
}
