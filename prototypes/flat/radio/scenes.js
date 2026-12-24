// Model IDs match the scroll destinations. Animated props share the depth
// buffer with the landscape, including the rear of every building.
const dioramas = (() => {
  const { scene, drum, land, pine, roof, white, blue, red, gold,
    wood, timber, grass, violet, neon, steel } = islandKit
  const { sin, cos, round, floor, PI } = Math
  const pink = 0xff6c95, teal = 0x19a79c, black = 0x1c1b3d, silver = 0xaec7eb

  function deck(box, wall, trim) {
    drum(box,0,0,0,68,8,blue)
    drum(box,0,8,0,76,6,trim)
    drum(box,0,14,0,80,8,wall)
    for(let j=0;j<12;j++){
      const a=j*PI/6
      box(65*cos(a),22,65*sin(a),6,3,6,trim)
    }
  }

  function tree(box,x,z,color) {
    box(x,22,z,6,28,6,wood)
    for(const [dx,dy,dz,r] of [[0,41,0,18],[9,50,-4,12],[-7,54,5,11]]){
      drum(box,x+dx,dy,z+dz,r,13,color)
    }
  }

  // Floating sword in a shrine of black ink and cherry blossom.
  function shrine(box) {
    deck(box,0x40305c,pink)
    tree(box,-41,-30,pink)
    tree(box,47,-16,0xf979bd)
    for(const x of [-34,34]){
      box(x,22,-33,8,81,8,red)
      box(x,22,-33,11,14,11,black)
      for(const z of [26,45]){
        box(x,22,z,4,17,4,wood)
        box(x,39,z,10,10,10,gold)
        box(x,49,z,14,3,14,black)
      }
    }
    box(0,86,-33,98,6,8,red)
    box(0,98,-33,111,7,15,black)
    box(0,101,-33,115,2,16,gold)
    for(let i=0;i<5;i++) drum(box,0,22+i*4,10,26-i*3,4,i%2?steel:blue)
  }
  function blade(box,t,pulse) {
    const y=43+3*sin(2*t)+19*pulse
    for(let j=0;j<15;j++){
      const width=Math.min(12,2+j*2)
      box(0,y+4*j,10,width,4,6,white)
      box(-width/4,y+4*j,10,width/2,4,7,neon)
    }
    box(0,y+60,10,42,5,10,gold)
    box(0,y+65,10,8,19,8,black)
    for(let i=0;i<4;i++) box(0,y+65+i*5,10,9,2,9,pink)
    box(0,y+84,10,10,5,10,gold)
  }

  function studio(box) {
    deck(box,0xeadbb8,teal)
    // Storyboard and a three-legged camera.
    box(0,22,-26,10,25,9,blue)
    box(0,46,-26,109,74,8,blue)
    box(0,50,-21,100,66,3,white)
    for(let i=0;i<3;i++){
      const x=i*32-32
      box(x,79,-19,25,22,2,[red,teal,gold][i])
      if(i<2)box(x+16,88,-19,7,3,2,blue)
      box(x,66,-19,24,4,2,steel)
      box(x,60,-19,15,2,2,silver)
    }
    for(let j=0;j<10;j++) for(const s of [-1,1]) box(-41+s*(11-j),22+j*4,30,4,4,5,blue)
    box(-41,62,30,24,16,18,blue)
    box(-41,68,20,14,12,8,black)
    for (const x of [-47,-35]) drum(box,x,78,30,6,8,steel)
  }
  function presenter(box,t,pulse) {
    box(20,22,22,20,24,13,blue)
    box(20,46,22,31,26,20,gold)
    box(20,72,22,28,23,24,0xffb883)
    box(20,95,22,31,6,27,black)
    for(const x of [13,26]) box(x,83,34,4,4,2,blue)
    box(19,77,34,6,2+sin(t*8),2,red)
    for(let i=0;i<=8;i++){
      const a=.8+.4*sin(t*3)+pulse
      box(36+i*cos(a)*4,64+i*sin(a)*4,22,6,6,6,i<7?gold:0xffb883)
    }
  }

  function launchpad(box) {
    deck(box,steel,neon)
    drum(box,0,22,0,42,6,black)
    drum(box,0,28,0,29,3,gold)
    for(const x of [-48,48]){
      box(x,22,-21,9,55,9,silver)
      for(let j=0;j<5;j++) box(x,32+10*j,-21,10,3,10,red)
      box(x,77,-21,7,6,7,gold)
      for(let j=0;j<3;j++) {
        box(x,22+13*j,28,17,13,16,timber)
        box(x,22+13*j,28,4,13,17,white)
      }
    }
  }
  function rocket(box,t,pulse){
    const y=46+22*pulse+sin(t*2)*3
    for(let i=-2;i<=2;i++) box(5*i,y-13+sin(t*14+i)*5,0,5,20,10,i%2?red:gold)
    drum(box,0,y,0,15,8,black)
    drum(box,0,y+8,0,21,49,white)
    for(let i=0;i<7;i++) drum(box,0,y+57+i*4,0,21-3*i,4,red)
    box(0,y+27,21,21,21,4,blue)
    box(0,y+29,24,15,16,3,neon)
    for(const s of [-1,1]) for(let i=0;i<6;i++) box(s*(19+i*3),y-4,0,4,33-4*i,7,red)
  }

  function restaurant(box){
    land(box)
    box(0,22,-15,99,44,56,wood)
    for(let i=-3;i<=3;i++)box(i*13,34,14,11,27,3,i===0?black:gold)
    for(let j=0;j<9;j++) box(0,66+j*3,-15,120,3,76-j*8,j%2?0xbc2d28:red)
    for(const x of [-46,46]){
      box(x,50,20,11,18,11,red)
      box(x,60,20,12,5,12,white)
      box(x,68,20,3,7,3,blue)
    }
    // Rooster sign.
    drum(box,0,87,-12,18,24,white)
    box(0,110,-12,10,9,9,red)
    box(0,93,8,10,6,9,gold)
    for(const x of [-7,7])box(x,101,5,3,4,4,blue)
    box(-18,22,39,50,12,18,blue)
    for(let i=0;i<6;i++){
      box(i*8-38,34,40,3,3,26,wood)
      box(i*8-38,37,40,7,5,14,0xf9792b)
    }
    box(32,22,33,22,20,18,timber)
  }
  function grill(box,t,pulse){
    for(let i=0;i<9;i++){
      const phase=(t*.6+i*.21)%1
      const size=2+phase*6
      box(-19+sin(i)*17+8*sin(phase*3),44+phase*(30+30*pulse),40,size,size,size,white)
    }
  }

  function courthouse(box){
    land(box)
    for(let i=0;i<4;i++)box(0,22+i*4,0,102-i*6,4,83-i*6,silver)
    for(const x of [-36,-12,12,36])for(const z of [-23,23]){
      box(x,38,z,9,41,9,white)
      for(const y of [38,74])box(x,y,z,13,5,13,gold)
    }
    box(0,79,0,103,6,72,white)
    for(let i=0;i<6;i++)box(0,85+3*i,0,103-i*16,3,70,0x4168af)
    box(0,103,0,6,32,6,gold)
    for(const x of [-53,53])pine(box,x,0,49)
  }
  function scales(box,t,pulse){
    const lift=sin(t*2)*5+11*pulse
    for(let i=-10;i<=10;i++)box(i*3,130+lift*i/10,0,4,3,4,gold)
    for(const s of [-1,1]){
      box(s*30,114+s*lift,0,1,16,1,wood)
      drum(box,s*30,110+s*lift,0,11,4,gold)
    }
  }

  function engine(box){
    deck(box,blue,red)
    for(const x of [-46,46]){
      box(x,22,-17,27,38,50,steel)
      for(let i=0;i<5;i++) box(x,29+i*5,9,18,2,2,gold)
      drum(box,x,60,-23,10,34,silver)
      drum(box,x,89,-23,12,6,red)
    }
    box(0,22,6,45,60,36,0xb44530)
    box(0,79,6,100,9,37,timber)
    box(0,26,25,34,33,4,black)
    for(let i=0;i<5;i++) box(0,33+i*4,28,19,2,2,neon)
  }
  function wheel(box,t,pulse){
    const a=t*.6+pulse*1.4
    for(let i=0;i<40;i++){
      const b=a+i*PI/20
      box(cos(b)*30,107+sin(b)*30,12,i%4?7:13,i%4?7:13,13,red)
      if(i%5===0)for(let j=1;j<6;j++)box(cos(b)*j*5,107+sin(b)*j*5,12,6,6,10,timber)
    }
    drum(box,0,99,12,11,17,gold)
  }
  function cinema(box){
    deck(box,0x482456,pink)
    box(0,22,-24,124,88,10,black)
    box(0,28,-18,114,76,3,0x5263be)
    for(let i=-4;i<=4;i++){
      box(i*13,28,-15,13,12+round(9*cos(i*2)),2,blue)
      box(i*13,106,-18,6,4,3,gold)
    }
    for(let j=0;j<3;j++)for(let i=-2;i<=2;i++){
      box(i*22,22,4+j*20,18,9,14,red)
      box(i*22,30,9+j*20,18,10,5,0xaa2447)
    }
    box(0,22,59,15,34,13,black)
    box(0,48,52,10,7,4,white)
  }
  function screening(box,t,pulse){
    const x=30*sin(t*.8+3*pulse)
    for(let j=0;j<8;j++)box(x+j*2,56+j*2,-13,4,32-4*j,2,white)
    for(let i=1;i<10;i++)box(0,50+i,49-6*i,2+i,1,2,gold)
  }

  function workshop(box){
    land(box)
    for(const x of [-28,28]){
      for(const z of [-19,20]) box(x,22,z,9,28,9,wood)
      box(x,47,0,11,19,53,timber)
      box(x,46,-21,9,56,10,wood)
    }
    box(0,44,0,58,8,47,timber)
    box(0,52,6,45,7,34,teal)
    for(let i=0;i<3;i++)box(0,61+i*13,-21,53,10,10,timber)
    for(const x of [-49,46]){
      for(let i=0;i<5;i++)box(x,22+i*5,2,12,4,46,wood)
      pine(box,x,-23,38)
    }
  }
  function bee(box,t,pulse){
    const x=32*sin(t*1.6), y=100+10*cos(t*2)+pulse*11
    for(let j=-2;j<=2;j++) box(x+j*5,y,14,5,14,13,j%2?black:gold)
    for(const side of [-1,1]) box(x,y+13+sin(t*20)*3,14+side*7,13,5,12,white)
  }

  function petShop(box){
    land(box)
    box(28,22,-18,45,32,43,0xffbf69)
    box(28,22,4,20,23,2,wood)
    roof(box,28,54,-18,54,50)
    tree(box,-39,-24,0x67bd46)
    for(let i=-5;i<=5;i++)box(i*8,22,-46,6,15,4,white)
    drum(box,27,22,33,12,7,red)
    drum(box,27,29,33,10,2,timber)
  }
  function puppy(box,t,pulse){
    const y=22+pulse*18
    box(-16,y+12,2,32,32,41,0xeb9b4e)
    for(const s of [-1,1]) {
      for(const z of [-10,19]) box(-16+s*10,y,z,11,19,12,white)
      box(-16+s*22,y+35,12,11,29,17,wood)
      box(-16+s*10,y+55,34,5,6,3,black)
    }
    box(-16,y+36,12,40,34,42,0xffb870)
    box(-16,y+37,34,20,13,12,white)
    box(-16,y+46,41,9,6,4,black)
    box(-16,y+31,40,7,7+2*sin(t*5),3,pink)
    box(-16,y+30,3,35,6,40,red)
    for(let j=0;j<6;j++)box(-16+sin(t*6)*3*j,y+22+j*4,-21-j*3,7,7,7,timber)
  }

  function quiz(box){
    deck(box,teal,white)
    for(let i=-1;i<=1;i++){
      const h=i===0?42:i<0?28:19
      box(i*36,22,0,34,h,47,i?silver:gold)
      for(let j=0;j<2-i;j++)box(i*36-7+j*7,29,24,4,10,3,blue)
    }
    for(const s of [-1,1]) {
      box(s*55,22,-26,3,64,3,blue)
      box(s*55,68,-26,5,17,26,red)
    }
  }
  function trophy(box,t,pulse){
    const y=69+3*sin(t*2)+pulse*15
    box(0,y,0,36,7,28,blue)
    box(0,y+7,0,9,15,9,gold)
    for(let j=0;j<6;j++)drum(box,0,y+21+j*5,0,10+2*j,5,gold)
    for(const s of [-1,1]){
      box(s*21,y+43,0,15,5,6,gold)
      box(s*28,y+28,0,5,19,6,gold)
      box(s*21,y+27,0,16,5,6,gold)
    }
  }
  function mill(box){
    land(box)
    for(let i=0;i<5;i++) drum(box,0,22+i*14,-7,30-i*3,14,white)
    for(let i=0;i<6;i++)drum(box,0,92+i*4,-7,25-4*i,4,teal)
    box(0,23,23,14,21,5,wood)
    for(let j=0;j<2;j++)for(const s of [-1,1]){
      box(s*42,22,8-j*21,21,21,18,teal)
      for(let i=0;i<=j+1;i++)box(s*42,43+i*4,8-j*21,18,3,15,white)
    }
  }
  function blades(box,t,pulse){
    for(let s=0;s<4;s++){
      const a=t*.55+PI*s/2+pulse*PI
      for(let j=1;j<12;j++){
        const width=j<5?4:9
        box(cos(a)*4*j,84+sin(a)*4*j,26,width,width,5,j%3?timber:wood)
      }
    }
    box(0,78,27,13,13,11,red)
  }
  function tower(box){
    deck(box,blue,violet)
    for(let i=0;i<10;i++) {
      const x=26-2*i
      for(const s of [-1,1]){
        for(const z of [-1,1])box(x*s,22+i*10,x*z,5,11,5,red)
        box(0,22+i*10,x*s,2*x,3,4,white)
        box(x*s,22+i*10,0,4,3,2*x,white)
      }
    }
    box(0,119,0,24,6,24,blue)
    box(0,123,0,4,24,4,silver)
    box(0,145,0,8,7,8,red)
    for(const s of [-1,1]){
      box(s*46,22,16,29,25,26,steel)
      for(let j=0;j<3;j++)box(s*46,26+j*7,30,19,3,2,neon)
    }
  }
  function transmission(box,t,pulse){
    for(let j=0;j<3;j++){
      const r=(t*18+17*j+pulse*34)%51
      for(let i=0;i<26;i++){
        const a=i*2*PI/26
        box(cos(a)*r,113+.62*r,sin(a)*r,3,2,3,neon)
      }
    }
  }
  function terminal(box){
    land(box)
    box(0,22,-8,80,16,53,silver)
    box(0,38,-10,99,77,56,white)
    box(0,115,-10,83,5,50,white)
    box(0,47,19,83,61,5,blue)
    box(0,50,22,77,55,2,black)
    for(let j=-4;j<=4;j++)box(-28-3*Math.abs(j),78+j*3,24,5,5,2,grass)
    box(0,22,41,82,5,25,silver)
    for(let i=-5;i<=5;i++)for(let j=0;j<3;j++)box(i*7,27,34+j*7,6,3,5,j===2?blue:white)
    for(let i=0;i<9;i++)box(50,65+i*4,-10,3,2,26,blue)
  }
  function type(box,t,pulse){
    const count=pulse>.1?8:floor(t*4)%9
    for(let i=0;i<count;i++)box(-18+5*i,76,24,4,4+5*sin(i)**2,2,neon)
    if(cos(t*8)>-.3)box(-18+5*count,70,24,6,3,2,white)
  }
  function arcade(box){
    deck(box,0x723482,pink)
    box(0,22,0,68,100,55,blue)
    box(0,67,28,62,51,5,black)
    box(0,117,0,76,18,65,red)
    for(let i=-3;i<=3;i++)box(i*9,120,33,5,12,2,gold)
    box(0,59,35,73,9,27,violet)
    box(-21,66,38,4,10,4,silver)
    box(-21,75,38,10,9,10,red)
    for(let i=0;i<3;i++)drum(box,5+10*i,68,39,4,3,i%2?gold:red)
    for(const s of [-1,1]){
      box(s*34,22,0,5,98,57,red)
      for(let i=0;i<5;i++) box(s*37,45+i*9,0,2,7,42-i*5,gold)
    }
  }
  function coin(box,t,pulse){
    const w=3+Math.abs(cos(t*3+5*pulse))*16
    for(let i=-3;i<=3;i++)box(0,94+4*i,32,w*(1.6-i*i*.11),4,3,gold)
    box(0,89,34,w*.42,14,2,white)
  }
  function observatory(box){
    deck(box,blue,neon)
    for(let j=0;j<4;j++)drum(box,0,22+j*5,0,46-j*7,5,j%2?steel:violet)
    for(const s of [-1,1]) {
      box(56*s,22,0,8,74,8,silver)
      box(56*s,96,0,12,7,12,neon)
    }
  }
  function globe(box,t,pulse){
    const y=96+4*sin(t*1.5)+pulse*7
    for(let j=-6;j<=6;j++){
      const lat=j*.23, r=41*cos(lat)
      const n=round(r*.82)
      for(let i=0;i<n;i++){
        const a=i*2*PI/n
        const green=sin(a*4+lat*5)+cos(lat*8-a*2)>.36
        box(r*cos(a+t*.35),y+41*sin(lat)-4,r*sin(a+t*.35),10,10,10,Math.abs(j)>4?white:green?grass:0x2bb3ff)
      }
    }
    for(let i=0;i<38;i++){
      const a=i*PI/19+t
      box(63*cos(a),y+17*sin(a),63*sin(a),4,3,4,i%5?gold:white)
    }
  }

  return {
    intro: scene(islandKit.lighthouse), gtid: scene(islandKit.market,islandKit.gem),
    glyph: scene(shrine,blade), videos: scene(studio,presenter),
    'orbit-store': scene(launchpad,rocket), 'ezra-bot': scene(islandKit.controlRoom,islandKit.bot),
    'petak-umpet': scene(islandKit.village,islandKit.seeker),
    'pos-monosuko': scene(restaurant,grill), pedulipasal: scene(courthouse,scales),
    oxmotion: scene(engine,wheel), cinehub: scene(cinema,screening),
    'bee-furniture-crm': scene(workshop,bee), pawcare: scene(petShop,puppy),
    quizforge: scene(quiz,trophy), report: scene(mill,blades), presence: scene(tower,transmission),
    rea: scene(terminal,type), pay2win: scene(arcade,coin), world: scene(observatory,globe)
  }
})()
