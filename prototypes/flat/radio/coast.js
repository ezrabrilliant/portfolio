// Draw the landscape once per resize. Only the sea glints, sails and gulls move.
const coast = (() => {
  const canvas = document.querySelector('canvas')
  const layer = document.createElement('canvas')
  let tower, ctx, w, h, horizon, station = 0, seed
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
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
  function lighthouse(x,y) {
    const box=(a,b,c,d,e)=>rect(x+a,y+b,c,d,e)
    tower = {x,y}
    // Tapered masonry with a cool shadow down its eastern face.
    for(let i=0;i<68;i++){
      const r=10+Math.floor(i/10)
      const stripe=i>10 && i<29 || i>46 && i<62
      box(-r,i,r*2+1,1,ink)
      box(1-r,i,2*r-1,1,stripe?red:cream)
      box(r*.22,i,r*.78,1,stripe?'#ae3440':'#99b1ca')
      box(1-r,i,3,1,stripe?'#ff8550':'#ffffff')
      if(random()<.4) box(-r+random()*r+2,i,3,1,'#38284f24')
    }
    for(const j of [4,19,35,51]){
      box(-3,j,5,8,ink);box(-2,j+1,2,4,'#4c7291');box(-4,j+7,7,1,'#456082')
    }
    box(-16,-3,33,4,ink);box(-14,1,29,2,'#475774')
    box(-9,-18,19,15,ink);box(-7,-16,15,11,'#ffa337')
    box(-6,-15,9,9,'#ffed82');box(-4,-14,5,7,cream)
    for(let i=-15;i<=15;i+=5) box(i,-10,1,8,ink)
    box(-15,-10,31,1,ink)
    box(0,-34,1,12,ink);box(-1,-35,3,3,red)
    for(let i=0;i<10;i++){
      box(-i-2,i-28,5+i*2,1,ink)
      box(-i,i-28,2*i+1,1,red)
      box(1,i-28,i,1,'#ad3544')
    }
    box(-12,-18,25,2,ink)
    // Keeper's cottage
    box(14,48,34,21,ink);box(16,50,30,18,cream)
    box(37,29,5,13,ink)
    for(let i=0;i<12;i++){
      box(20-i,36+i,22+i*2,2,ink);box(21-i,37+i,20+i*2,1,red)
    }
    for(const i of [19,30,39]) box(i,53,5,8,ink)
    box(29,53,6,15,'#723e42')
  }
  function bush(x,y,r) {
    oval(x,y,r,r,'#144456')
    oval(x-1,y-2,r-1,r-1,'#16725f')
    for(let i=0;i<r*4;i++){
      const a=random()*6.28,d=random()*r
      const dx=Math.cos(a)*d,dy=Math.sin(a)*d
      rect(x+dx,y+dy-2,1+random()*3,2,dy+dx*.45<-r*.54?'#a7da48':dy<0?'#4db443':'#218854')
    }
  }
  function landscape() {
    const mobile=canvas.clientWidth<=760
    const scale=mobile?Math.min(canvas.clientWidth/222,canvas.clientHeight/475):Math.min(canvas.clientWidth/480,canvas.clientHeight/295)
    w=canvas.width=layer.width=Math.round(canvas.clientWidth/scale)
    h=canvas.height=layer.height=Math.round(canvas.clientHeight/scale)
    ctx=layer.getContext('2d')
    seed=162
    horizon=Math.round(h*(mobile?.766:.67))
    fade(0,horizon,'#64c7f6','#cbf6f3')
    const x=Math.floor(w*(mobile?.81:.768)), y=horizon-10
    oval(x-50,y-86,22,22,'#fff6b1')
    cloud(w*.99,horizon-61,61)
    cloud(w*.64,horizon-30,39)
    cloud(w*.12,horizon-12,22)
    cloud(w*.4,horizon-8,14)
    if(!mobile) cloud(w*.5,horizon-98,10)
    for(let i=0;i<2;i++){
      for(let j=0;j<w;j++){
        const depth=5+Math.sin(j*.047+i)*4+Math.sin(j*.103)*1.8+Math.sin(j*.02+i*2)*4+random()*2
        rect(j,horizon-depth+i*5,1,20,i?'#509bbc':'#87cde0')
      }
    }
    fade(horizon,h,'#26b7d1','#1665ac')
    for(let i=0;i<w*2;i++) {
      const a=random()*w,b=horizon+random()*(h-horizon)
      rect(a,b,random()*12,1,random()<.5?'#e1fff940':'#043e8b33')
    }
    lighthouse(x,y-65)
    // Fractured cliff and turf
    for(let i=x-50;i<w;i+=3){
      const top=y+Math.max(0,x-i-22)*.55+Math.sin(i*.07)*3+random()*2
      const foot=horizon+27+(i-x)*.35+random()*6
      rect(i-3,foot,12,2,'#adf8ed')
      rect(i,top,5,foot-top+1,ink)
      rect(i,top,4,(foot-top)*.87,random()<.5?'#455477':'#596584')
      rect(i,top,2,(foot-top)*random(),'#ae8c82')
      rect(i,top-3,5,6+random()*6,'#23634f')
      rect(i,top-4,5,4+random()*4,'#61b446')
      rect(i,top-4,5,2,'#c4de4b')
    }
    for(let i=0;i<17;i++) bush(x-44+random()*31,y+6+random()*6,3+Math.floor(random()*5))
    for(let i=x+38;i<w+8;i+=5) bush(i,y+random()*12-6,5+Math.floor(random()*9))
    for(const side of [0,1]){
      for(let i=0;i<w*.29;i+=4){
        const a=side?w-i:i,b=h-42+i*.36+Math.sin(i*.11)*4
        rect(a,b,5,60,ink)
        bush(a,b,7+Math.floor(random()*12))
        for(let j=0;j<4;j++){
          const u=a+random()*8,v=b+random()*16-11
          rect(u,v,3,2,j%2?'#ff7240':'#fff4aa');rect(u+1,v-1,1,2,'#ffcc38')
        }
      }
    }
    paint(0)
  }
  function paint(t) {
    ctx=canvas.getContext('2d')
    ctx.drawImage(layer,0,0)
    seed=42
    for(let i=0;i<160;i++){
      const x=random()*w,y=horizon+random()*(h-horizon)
      if(x<w*.62 && Math.sin(t*2+i)>.55) rect(x,y,random()*5,1,'#fcffda')
    }
    const x=w*.36+Math.sin(t*.06)*12,y=horizon+16+Math.sin(t*1.6)
    rect(x,y-23,1,24,ink)
    for(let i=0;i<20;i++){
      rect(x-1-i*.5,y-21+i,i*.5,1,cream)
      if(i>5) rect(x+2,y-21+i,(i-5)*.55,1,'#ffac57')
    }
    rect(x-12,y,24,2,ink);rect(x-10,y+2,19,2,red);rect(x-13,y+4,26,1,cream)
    for(let i=0;i<5;i++){
      const a=w*.56+Math.sin(t*.11+i)*21+i*5,b=horizon-85+Math.cos(i*7+t*.45)*11-i*6
      for(let j=-4;j<=4;j++) rect(a+j,b+Math.abs(j)*Math.sin(t*3+i)*.44+(j===0?1:0),1,1,ink)
    }
    if(station){
      ctx.globalCompositeOperation='multiply'
      fade(0,h,['','#ff9ec9','#5458a2','#925483'][station],['','#ffda8b','#638bc4','#ff9168'][station])
      ctx.globalCompositeOperation='source-over'
      if(station>1){
        const {x,y}=tower
        const beam=ctx.createLinearGradient(x-110,0,x,0)
        beam.addColorStop(0,'#ffed9500')
        beam.addColorStop(1,'#ffed9577')
        for(let i=0;i<110;i++){
          const radius=2+Math.floor(i*.16)
          const offset=Math.sin(t*.6)*i*.14
          rect(x-i-2,y-12-radius+offset,1,2*radius,beam)
        }
        oval(x-2,y-12,4,4,'#ffef9c')
        rect(x-4,y-14,4,5,cream)
        rect(x+19,y+53,5,6,'#ffb954')
        rect(x+39,y+53,5,6,'#ffda64')
      }
      if(station>1) for(let i=0;i<80;i++) rect(random()*w,random()*horizon*.48,1,1,cream)
    }
  }
  let last=0
  function frame(now){
    if(!reduced.matches && !document.hidden && now-last>80){paint(now/1000);last=now}
    requestAnimationFrame(frame)
  }
  new ResizeObserver(landscape).observe(canvas)
  requestAnimationFrame(frame)
  return index=>{station=index;paint(0)}
})()
