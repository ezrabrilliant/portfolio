// A side-scrolling camera looking across four islands. Cache the pixel art
// separately at each depth so a scroll frame only needs to project the layers.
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
  function lighthouse(x,y) {
    const box=(a,b,c,d,e)=>rect(x+a,y+b,c,d,e)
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
      box(20-i,36+i,22+i*2,2,ink);box(21-i,36+i,20+i*2,1,red)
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

  // Each island has the same waterline. The left and right banks extend
  // beyond the buildings so the camera can see around them as it passes.
  function island(left,right) {
    for(let i=left;i<right;i+=3){
      const edge = Math.min(i-left,right-i)
      const top = 141+Math.max(0,22-edge)*.55+sin(i*.07)*2+random()*2
      const foot = 169+Math.min(edge*.38,11)+random()*6
      rect(i-3,foot,12,2,'#adf8ed')
      rect(i,top,5,foot-top+1,ink)
      rect(i,top,4,(foot-top)*.87,random()<.5?'#455477':'#596584')
      rect(i,top,2,(foot-top)*random(),'#ae8c82')
      rect(i,top-3,5,6+random()*6,'#23634f')
      rect(i,top-4,5,4+random()*4,'#61b446')
      rect(i,top-4,5,2,'#c4de4b')
    }
  }
  function greenery(x,y,count) {
    for(let i=0;i<count;i++) bush(x+i*6,y+random()*6,4+floor(random()*8))
  }
  function coastIsland() {
    island(69,237)
    lighthouse(123,75)
    greenery(79,141,6)
    greenery(166,135,10)
  }

  // A port bazaar with a striped canvas awning, hanging lights and crates.
  const wood = '#733a39', amber = '#ffb33b', sunlit = '#ffdc6d'
  function crate(x,y) {
    rect(x,y,18,16,wood)
    rect(x+1,y+1,16,14,'#d06c35')
    for(let i=2;i<=14;i+=4) rect(x+i,y+1,1,14,'#a34c32')
    rect(x+1,y+1,16,2,amber)
    rect(x+1,y+12,16,2,amber)
    line(x+2,y+2,x+13,y+12,'#ffae48',2)
  }
  function market() {
    for(let i=0;i<8;i++){
      const x=32+i*25
      rect(x,144,9,34,wood)
      rect(x,148,2,28,'#d67446')
      rect(x-4,175,18,1,cream)
      line(x+8,162,x+22,145,wood,4)
    }
    rect(22,140,205,9,ink)
    rect(22,141,205,4,'#bb5737')
    rect(22,140,205,2,'#ffc460')
    for(const x of [34,78,161,204]){
      const y=x===78||x===161?58:82
      rect(x,y,5,58,wood)
      rect(x,y,2,59,'#ffab57')
      rect(x-1,y,7,2,ink)
    }
    for(let i=0;i<43;i++){
      const y=83-i*.54+sin(i*.073)*13
      rect(35+i,y,1,1,ink)
      rect(206-i,y,1,1,ink)
      if(i%8===4) for(const x of [34+i,205-i]){
        oval(x,y+4,2,3,red)
        rect(x-1,y+2,3,4,cream)
      }
    }
    rect(80,73,81,64,'#572740')
    for(let i=0;i<10;i++) rect(81+i*8,85,6,40,'#904337')
    for(let i=0;i<26;i++){
      const x=78-floor(i*.6)
      const width=241-2*x
      rect(x-1,55+i,width+2,1,wood)
      for(let j=0;j<9;j++) rect(x+j*width/9,55+i,width/9,1,j%2?cream:'#ed5036')
    }
    for(let i=0;i<9;i++){
      const x=63+i*13
      oval(x+6,81,6,6,wood)
      oval(x+6,80,6,5,i%2?'#ffd596':'#ba3042')
    }
    for(let i=0;i<50;i++){
      const x=80+random()*80
      oval(x,118-random()*6,3,3,['#ff9127','#b8cf45','#f44d3d'][i%3])
      rect(x-1,115,2,1,sunlit)
    }
    rect(72,119,96,21,wood)
    for(let i=0;i<11;i++) rect(74+i*8,121,7,18,'#c76530')
    rect(69,118,102,5,'#843437')
    rect(69,118,102,2,'#ffdb7a')
    for(const [x,y] of [[48,124],[59,108],[67,124],[165,124],[178,108],[184,124]]) crate(x,y)
    for(const x of [41,91,157,212]){
      for(let i=0;i<4;i++){
        rect(x,136-4*i,10,4,'#ab5018')
        rect(x,136-4*i,9,3,amber)
        rect(x,136-4*i,9,1,cream)
      }
    }
  }
  function jewel(){
    for(let i=0;i<34;i++){
      const r = i<11 ? 13+i : 34-i
      rect(24-r,3+i,r*2+1,1,ink)
      rect(25-r,3+i,r*2-1,1,i<11?'#bafaff':'#157acc')
      rect(24,3+i,r-1,1,i<11?'#50ddff':'#2d55ae')
      const inner = floor(r*.47)
      rect(24-inner,3+i,inner*2,1,i<11?'#efffff':'#35dafa')
    }
    rect(2,13,45,1,cream)
  }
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
  function consoleDeck(){
    for(const x of [40,196]){
      rect(x,108,5,45,ink)
      for(let i=0;i<4;i++) rect(x-6+i*2,107-i*5,18-i*4,4,ink)
      rect(x,86,5,4,'#ff608b')
      rect(x+1,86,3,2,cream)
    }
    for(let i=0;i<6;i++){
      const x=50+i*24,y=118+floor(sin(i*.63)*10)
      rect(x,y,21,17,ink)
      rect(x+2,y+2,17,12,'#155984')
      for(let j=0;j<6;j++) rect(x+3,y+3+j*2,random()*15,1,'#58f2e1')
      rect(x+8,y+17,4,17,ink)
    }
    for(let j=0;j<31;j++){
      const x=22+abs(15-j)
      rect(x,145+j,240-2*x,1,ink)
      if(j===1||j===7||j===29) rect(x,145+j,240-2*x,1,'#52e6f6')
    }
    for(let x=46;x<190;x+=12){
      rect(x,157,9,10,'#513a8c')
      rect(x,158,9,3,'#de66fb')
    }
  }
  function bot() {
    // Porcelain shell and a glass visor.
    rect(49,4,3,18,ink)
    oval(50,6,5,5,red)
    oval(49,5,2,2,cream)
    for(const x of [5,84]){
      rect(x,33,12,23,ink)
      rect(x+2,35,8,17,'#a893ff')
      rect(x+4,37,3,11,'#76ffff')
    }
    oval(50,72,21,19,ink)
    oval(50,72,19,16,'#8787da')
    oval(48,71,16,14,cream)
    rect(42,71,14,6,ink)
    rect(45,72,8,3,'#42e3e8')
    for(let i=0;i<51;i++){
      const r=37-Math.max(0,8-Math.min(i,50-i))
      rect(50-r,i+16,r*2+1,1,ink)
      if(i>1&&i<49){
        rect(52-r,i+16,r*2-3,1,i>42?'#8483d4':'#b2ccfc')
        if(i<40) rect(52-r,i+16,r*2-10,1,'#fffce8')
      }
    }
    rect(22,30,54,27,ink)
    rect(19,34,60,19,ink)
    rect(25,32,47,2,'#40548c')
    rect(23,46,6,2,'#ff79a3')
    rect(68,46,6,2,'#ff79a3')
    rect(45,48,7,2,'#5cf4ff')
    rect(43,46,2,2,'#5cf4ff')
    rect(52,46,2,2,'#5cf4ff')
  }

  function palm(x,y,height) {
    for(let i=0;i<height;i++){
      const drift=sin(i/height*1.57)*13
      rect(x-drift,y-i,7-i*.04,1,wood)
      if(i%7) rect(x-drift,y-i,3,1,'#d98548')
    }
    x-=13
    y-=height
    for(const direction of [-1,1]) for(let j=0;j<3;j++){
      for(let i=0;i<32-j*4;i++){
        const b=y-sin(i*.09)*(10+j*6)+i*(.47-j*.31)
        const a=x+i*direction
        rect(a,b,1,4+random()*6,'#147159')
        rect(a,b,1,2+random()*3,j===1?'#52ba36':'#84d438')
      }
    }
    oval(x+1,y+3,3,4,wood)
    oval(x+6,y+2,3,3,'#996341')
  }
  function village(){
    island(18,229)
    palm(196,139,70)
    palm(56,143,53)
    greenery(24,137,26)
    for(let i=0;i<6;i++) rect(71+i*19,103,8,38,wood)
    rect(65,63,107,51,wood)
    for(let j=0;j<11;j++){
      rect(68,65+j*4,100,3,'#f3ac52')
      rect(68,65+j*4,100,1,'#ffd577')
    }
    rect(103,77,24,35,wood)
    rect(106,80,18,32,ink)
    for(const x of [76,139]){
      rect(x-2,81,20,21,wood)
      rect(x,83,16,16,'#23485b')
      for(let j=0;j<4;j++) rect(x+1+j*4,83,1,16,'#e49051')
      rect(x-3,99,22,2,'#9f5032')
    }
    for(let i=0;i<40;i++){
      const r=17+floor(i*1.25)
      rect(118-r,33+i,r*2,2,wood)
      if(i%6<5) rect(119-r,33+i,r*2-2,1,i<20?'#db4b2e':'#ec6b35')
      for(let j=0;j<2*r;j+=7) rect(118-r+j,33+i,1,1,'#a5372a')
    }
    rect(99,31,39,3,wood)
    rect(51,73,134,4,wood)
    rect(60,110,117,6,wood)
    for(let i=0;i<7;i++){
      rect(102-i,114+i*4,27+i*2,4,wood)
      rect(102-i,114+i*4,27+i*2,2,'#ffa95d')
    }
    rect(79,24,2,52,wood)
    rect(57,25,22,7,red)
    rect(57,32,22,7,cream)
    greenery(34,141,9)
    greenery(149,137,11)
    // A washing line between the stilts and the trees.
    for(let i=0;i<60;i++) rect(165+i,108+4*sin(i*.053),1,1,ink)
    rect(224,104,2,36,wood)
    for(let j=0;j<3;j++){
      const x=172+j*16,y=j===1?112:110
      const color=[cream,'#fa5637','#56cbdf'][j]
      rect(x,y,13,5,color)
      rect(x+2,y,9,11,color)
    }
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
  const scenes = [coastIsland, market, consoleDeck, village].map(draw=>sprite(246,195,draw))
  const skyline = sprite(310,200,city)
  const diamond = sprite(50,40,jewel)
  const robot = sprite(100,96,bot)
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

  function character(index,t,p) {
    if(index===1){
      const y=9+round(4*sin(t*2))
      draw(diamond,96,y)
      for(let i=0;i<5;i++){
        const x=88+i*16,b=y+round(sin(i*5)*16+15)
        rect(x,b,1,1,cream)
        if(sin(i*4+t*4)>.15){
          rect(x-2,b,5,1,cream)
          rect(x,b-2,1,5,cream)
        }
      }
    }
    if(index===2){
      const y=12+round(4*sin(t*2))
      for(let i=0;i<4;i++) rect(107+i*6,y+84,5,10+sin(t*12+i)*4,'#76fdff')
      draw(robot,70,y)
      const blink=cos(t*2)>.986
      for(const x of [101,129]) rect(x+round(4*(p-2)),y+37,7,blink?2:9,'#69faff')
      for(const x of [73,166]){
        const b=y+70+round(4*sin(t*3+x))
        oval(x,b,8,11,ink)
        oval(x,b-1,6,8,cream)
        oval(x,b+2,3,4,'#78c7ff')
      }
      for(const x of [42,198]) for(let j=0;j<2;j++){
        const radius=round((t*11+j*14)%28)
        for(let i=-radius;i<=radius;i++){
          rect(x+i,85-Math.sqrt(radius**2-i*i),1,1,'#8bffff')
        }
      }
    }
    if(index===3){
      const y=93+round(9*sin(t*1.4))
      rect(106,y,16,113-y,ink)
      rect(108,y+2,12,Math.min(10,110-y),'#ffae62')
      for(const x of [110,117]) rect(x,y+4,2,3,ink)
    }
  }

  // Project each plane about the horizon. The camera moves sideways and
  // pushes in between stops, so nearby objects travel farther and grow faster.
  function paint(p,t) {
    const night=clamp(1-abs(p-2)*1.65)
    ctx=canvas.getContext('2d')
    background(p,t,night)
    ctx=scenery.getContext('2d')
    ctx.clearRect(0,0,w,h)
    const focus=w*(portrait?.58:.755)
    const push=sin(p*Math.PI)**2
    const travel=Math.max(w,330)
    const project=(delta,depth)=>{
      const scale=depth/(depth-.28*push)
      return { x:focus+delta*travel*scale/depth, scale }
    }
    // Slow down around each stop without snapping or capturing wheel events.
    const offset=delta=>delta*(.15+1.6*delta*delta)
    const cityView=project(offset(2-p),1.5)
    ctx.globalAlpha=clamp(1-abs(p-2)*1.35)
    draw(skyline,cityView.x-155*cityView.scale,horizon-185*cityView.scale,cityView.scale)
    ctx.globalAlpha=1

    for(const [i,scene] of scenes.entries()){
      const view=project(offset(i-p),1)
      if(view.x<-125*view.scale || view.x>w+125*view.scale) continue
      ctx.save()
      ctx.translate(round(view.x),horizon)
      ctx.scale(view.scale,view.scale)
      ctx.translate(-120,-150)
      ctx.drawImage(scene,0,0)
      character(i,t,p)
      ctx.restore()
    }
    // Atmospheric haze behind the captions on wide screens.
    if(!portrait){
      ctx.globalCompositeOperation='destination-in'
      rect(0,0,w,h,mistMask)
      ctx.globalCompositeOperation='source-over'
    }
    ctx=canvas.getContext('2d')
    ctx.drawImage(scenery,0,0)

    // A small boat passes in front of the distant hills.
    const x=w*(portrait?.22:.36)-p*travel*.78+sin(t*.4)*4,y=horizon+16+sin(t*1.6)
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

    // Foreground shrubs slide past the lens. The plane banks between islands.
    for(let i=0;i<7;i++){
      const view=project((i-.5)*.5-p,.55)
      const size=view.scale*(i%2?1.15:1)
      draw(leaves,view.x-82*size,h-65*size,size)
    }
    draw(leaves,-89,h-79)
    draw(leaves,w-72,h-84)
    const planeX=round(w*(portrait?.065:.51)+push*w*(portrait?.32:.09))
    const cruise = portrait ? horizon-105 : horizon-143
    const planeY=round(cruise-(portrait?4:27)*push+sin(t*1.5)*3)
    const size=1+push*1.1
    for(let i=1;i<6;i++) rect(planeX-i*6,planeY+11*size+sin(i+t*4)*2,4,1,'#fffde3bb')
    draw(biplane,planeX,planeY,size)
    rect(planeX+32*size,planeY+(7+sin(t*20)*3)*size,2,(9-sin(t*20)*6)*size,cream)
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
