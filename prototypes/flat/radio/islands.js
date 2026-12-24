// Orthographic voxel renderer. Geometry is in world units, +Y is up, +Z is
// the front. Screen pixels have a depth buffer, even on browsers without WebGL.
const islandRenderer = (() => {
  const width = 240, height = 224
  const cx = width / 2, cy = 164
  const frame = document.createElement('canvas')
  frame.width = width
  frame.height = height
  const ctx = frame.getContext('2d')
  const pixels = ctx.createImageData(width, height)
  const depth = new Float32Array(width * height)
  const albedo = new Uint32Array(depth.length)
  const empty = -1000

  // Orthonormal camera basis. Each axis is [screen X, screen Y, depth].
  function camera(yaw, pitch, bank = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const up = Math.sin(pitch), forward = Math.cos(pitch)
    const x = [c, -s * up, -s * forward], y = [0, -forward, up], z = [s, c * up, c * forward]
    if (!bank) return [x, y, z]
    // Roll the aircraft about its longitudinal axis before projecting it.
    const a = Math.cos(bank), b = Math.sin(bank)
    return [x.map((v,i) => a*v - b*y[i]), y.map((v,i) => a*v + b*x[i]), z]
  }
  const sun = camera(.68, .97)

  function shade(color, brightness) {
    const r = Math.min(255, (color >> 16) * brightness)
    const g = Math.min(255, ((color >> 8) & 255) * brightness)
    const b = Math.min(255, (color & 255) * (.27 + .73 * brightness))
    return (r << 16) | (g << 8) | b
  }

  // Rasterize one projected rectangular face. Solve the two in-plane
  // coordinates at the first pixel, then walk across each row by addition.
  function face(buffer, x, y, z, u, du, v, dv, color) {
    const ax = u[0]*du, ay = u[1]*du, az = u[2]*du
    const bx = v[0]*dv, by = v[1]*dv, bz = v[2]*dv
    const det = ax*by - ay*bx
    if (Math.abs(det) < .001) return
    const rx = (Math.abs(ax) + Math.abs(bx)) / 2
    const ry = (Math.abs(ay) + Math.abs(by)) / 2
    const left = Math.max(0, Math.ceil(x - rx)), right = Math.min(width - 1, x + rx)
    const top = Math.max(0, Math.ceil(y - ry)), bottom = Math.min(height - 1, y + ry)
    const stepU = by / det, stepV = -ay / det
    for (let j = top; j <= bottom; j++) {
      let a = ((left-x)*by - (j-y)*bx) / det
      let b = ((j-y)*ax - (left-x)*ay) / det
      let k = j*width + left
      for (let i = left; i <= right; i++, k++, a += stepU, b += stepV) {
        if (Math.abs(a) > .50001 || Math.abs(b) > .50001) continue
        const d = z + a*az + b*bz
        if (d >= buffer[k]) {
          buffer[k] = d
          if (buffer === depth) albedo[k] = color
        }
      }
    }
  }

  function project(boxes, axes, buffer) {
    const [X,Y,Z] = axes
    for (const {x,y,z,size,color} of boxes) {
      const px = cx + X[0]*x + Y[0]*y + Z[0]*z
      const py = cy + X[1]*x + Y[1]*y + Z[1]*z
      const pz = X[2]*x + Y[2]*y + Z[2]*z
      // Exactly one of each opposing pair faces an orthographic camera.
      for (let i = 0; i < 3; i++) {
        const normal = axes[i], sign = Math.sign(normal[2])
        const distance = sign * size[i] / 2
        const a = (i+1)%3, b = (i+2)%3
        const light = .73 + .4 * sun[i][2] * sign
        face(buffer, px + normal[0]*distance, py + normal[1]*distance, pz + normal[2]*distance,
          axes[a], size[a], axes[b], size[b], shade(color, light))
      }
    }
  }

  // Project visible pixels back into the island's baked sunlight depth map.
  // A thin ink edge on the silhouette keeps the result legible at 1x.
  function finish(axes, shadow) {
    const [X,Y,Z] = axes
    const data = pixels.data
    for (let k = 0; k < depth.length; k++) {
      const d = depth[k]
      if (d === empty) {
        data[k*4+3] = 0
        if (depth[k-1] > empty || depth[k+1] > empty || depth[k-width] > empty || depth[k+width] > empty) {
          data[k*4] = 24
          data[k*4+1] = 39
          data[k*4+2] = 75
          data[k*4+3] = 225
        }
        continue
      }
      const a = k%width - cx, b = Math.floor(k/width) - cy
      const x = a*X[0] + b*X[1] + d*X[2]
      const y = a*Y[0] + b*Y[1] + d*Y[2]
      const z = a*Z[0] + b*Z[1] + d*Z[2]
      const sx = Math.round(cx + x*sun[0][0] + z*sun[2][0])
      const sy = Math.round(cy + x*sun[0][1] + y*sun[1][1] + z*sun[2][1])
      const sd = x*sun[0][2] + y*sun[1][2] + z*sun[2][2]
      const dark = shadow[sy*width + sx] > sd + 1.8
      const color = albedo[k]
      data[k*4] = (color >> 16) * (dark ? .62 : 1)
      data[k*4+1] = ((color >> 8) & 255) * (dark ? .72 : 1)
      data[k*4+2] = (color & 255) + (dark ? 9 : 0)
      data[k*4+3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
  }

  function bake(build, animate) {
    const boxes = []
    const shadow = new Float32Array(depth.length).fill(empty)
    function box(x, bottom, z, dx, dy, dz, color) {
      boxes.push({x, y: bottom + dy/2, z, size: [dx,dy,dz], color})
    }
    build(box)
    project(boxes, sun, shadow)
    const count = boxes.length
    return (yaw, pitch, t, pulse = 0, bank = 0) => {
      boxes.length = count
      animate?.(box, t, pulse)
      const axes = camera(yaw, pitch, bank)
      depth.fill(empty)
      project(boxes, axes, depth)
      finish(axes, shadow)
      return frame
    }
  }
  return { bake, cx, cy }
})()

// The miniatures use the same waterline (y = 0). A box is positioned
// by its bottom centre, with width, height and depth in island units.
const islandKit = (() => {
  const { bake } = islandRenderer
  const { sin, cos, round, floor, PI } = Math
  const white = 0xfff7db, blue = 0x273957, red = 0xff4930, gold = 0xffb42e
  const wood = 0x954630, timber = 0xd97d40, grass = 0x92d633
  let seed = 538
  function rand() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }

  // Squared-off round shapes made of overlapping blocks.
  function drum(box, x,y,z, radius,height,color) {
    for (const [a,b] of [[2,1],[1.65,1.65],[1,2]]) {
      box(x,y,z,round(a*radius),height,round(b*radius),color)
    }
  }

  function land(box) {
    const stones = [0x746584,0x907989,0x675e84,0xa58381]
    for (let i=-8; i<=8; i++) for (let j=-7; j<=7; j++) {
      const r = (i/8)**2 + (j/6.7)**2
      if (r > .93+rand()*.17) continue
      const x=i*10, z=j*10
      const height = r > .81 ? 7+floor(rand()*14) : 22
      box(x,0,z,10,height-4,10,stones[floor(rand()*4)])
      box(x,height-4,z,10,4,10,rand()<.3 ? 0x7aca38 : grass)
      if (r > .7) {
        box(x,0,z,12,3,12,0x48456d)
        box(x,0,z,15,1,15,0x96fff5)
      }
      if (r > .58 && rand()<.55) {
        const tall = 4+floor(rand()*7)
        box(x,height,z,9,tall,9,0x259449)
        box(x-1,height+tall,z,7,2,7,0x62be33)
        box(x-2,height+tall+2,z,3,2,3,rand()<.5 ? gold : white)
      }
    }
  }
  function pine(box,x,z,h) {
    box(x,22,z,5,h*.65,5,wood)
    for (let i=0;i<4;i++) {
      const width = round(h*(.51-.1*i))
      box(x,22+h*(.19+i*.19),z,width,h*.24,width,[0x076957,0x08895a,0x28ac4d,0x69c43a][i])
    }
  }
  function roof(box,x,y,z,width,depth) {
    for (let i=0;i<width/4;i++) {
      box(x,y+i*2,z,width-i*4,2,depth,i%3 ? red : 0xdf3827)
    }
    box(x,y+width/2,z,5,2,depth+2,0xa82a28)
  }
  function cottage(box) {
    box(24,22,-3,43,24,35,white)
    box(24,22,-3,45,4,36,0x87adc5)
    for (const side of [-1,1]) {
      for (const x of [12,36]) {
        box(x,30,-3+side*18,7,10,2,blue)
        box(x,32,-3+side*19,4,6,1,0x85ddea)
        box(x,29,-3+side*19,10,2,2,red)
      }
      box(24,22,-3+side*18,9,16,3,wood)
      box(24,37,-3+side*19,13,2,4,red)
    }
    box(46,30,-4,2,9,9,blue)
    box(47,32,-4,1,6,5,0x95e7fe)
    for (let i=0;i<11;i++) box(24,46+i*2,-3,43-i*4,2,35,white)
    roof(box,24,46,-3,52,43)
    box(38,55,-12,6,14,6,wood)
    box(38,69,-12,8,3,8,blue)
  }

  function lighthouse(box) {
    land(box)
    // Pier and a footpath back to the cottage.
    for (let i=0;i<10;i++) box(19,22,18+i*4,13,1,4,0xffd77b)
    for (let i=0;i<9;i++) {
      box(19,15,55+i*4,20,3,3.8,timber)
      if (i%4===0) for (const x of [10,28]) box(x,0,55+i*4,3,22,3,wood)
    }
    cottage(box)
    const x=-18, z=5
    drum(box,x,22,z,23,5,blue)
    for (let i=0;i<10;i++) {
      const r = 19-floor(i*.7)
      drum(box,x,27+i*8,z,r,8,[2,3,6,7].includes(i) ? red : white)
      if (i%2) {
        box(x,26+i*8,z,5,8,r*2+1,blue)
        box(x,26+i*8,z,r*2+1,8,5,blue)
      }
    }
    box(x,27,z+19,10,16,3,wood)
    drum(box,x,107,z,19,4,blue)
    drum(box,x,111,z,12,14,0xffba23)
    box(x,114,z,25,7,8,0xfffa97)
    box(x,114,z,8,7,25,0xfffa97)
    for (const side of [-1,1]) {
      for (let i=-16;i<=16;i+=8) {
        box(x+i,111,z+side*16,1,6,1,blue)
        box(x+side*16,111,z+i,1,6,1,blue)
      }
      box(x,116,z+side*16,33,1,1,blue)
      box(x+side*16,116,z,1,1,33,blue)
      for (const a of [-9,0,9]) {
        box(x+a,111,z+side*10,2,14,2,blue)
        box(x+side*10,111,z+a,2,14,2,blue)
      }
    }
    drum(box,x,125,z,16,3,blue)
    for (let i=0;i<6;i++) drum(box,x,128+i*2,z,15-i*2,2,red)
    box(x,140,z,2,9,2,blue)
    box(x,148,z,4,4,4,gold)
    for (const tree of [[-52,-12,40],[-35,-37,53],[44,25,29],[57,4,39],[24,-37,31],[-51,21,24]]) pine(box,...tree)
    for (let i=0;i<7;i++) {
      box(i*10-30,22,-48,3,11,3,white)
      box(i*10-30,28,-48,10,2,2,white)
    }
  }

  function stall(box,x,y,z,color,width) {
    box(x,y,z,width,16,22,wood)
    box(x,y+15,z,width+3,3,25,timber)
    for (const side of [-1,1]) {
      box(x+side*(width/2-2),y,z,4,44,4,wood)
      box(x+side*(width/2-2),y+29,z+10,5,7,5,gold)
    }
    for (let i=0;i<9;i++) {
      const a=x+(i-4)*width/8
      for (let j=-5;j<=5;j++) {
        box(a,y+51-2*Math.abs(j),z+j*4,width/8,4,4,i%2?white:color)
      }
      for (const side of [-1,1]) {
        box(a,y+35,z+side*21,width/8-1,7,2,i%2?white:color)
      }
      box(a,y+18,z+3,width/9,5,11,[0xef6135,0x93d433,gold][i%3])
    }
  }
  function market(box) {
    // Planks step inward near the corners of the pier.
    for (let i=-10;i<=10;i++) {
      const w = 154-Math.max(0,Math.abs(i)-5)*14
      box(0,14,i*6,w,5,5.8,i%2?0xe3924d:0xffb559)
      if (i%3===0) for (const side of [-1,1]) {
        box(side*(w/2-5),0,i*6,7,23,7,wood)
        box(side*(w/2-5),0,i*6,11,1,11,white)
      }
    }
    stall(box,0,19,3,red,72)
    stall(box,-29,19,-37,0x16a99a,40)
    stall(box,32,19,-33,0x755bc7,42)
    for (const [x,z] of [[-48,25],[40,31],[53,12],[-54,-5],[16,43],[-26,42]]) {
      box(x,19,z,16,14,16,wood)
      for (const y of [20,30]) box(x,y,z,17,2,17,0xffa947)
      for (let i=0;i<5;i++) box(x-5+i*2,21+i*2,z,3,2,17,0xffb655)
      for (let i=0;i<3;i++) drum(box,x,33+i*3,z,5,2.8,gold)
    }
    for (const side of [-1,1]) {
      box(side*61,18,7,3,53,3,wood)
      box(side*61,70,7,10,10,10,gold)
      box(side*61,80,7,12,2,12,red)
      for (let i=0;i<=10;i++) {
        const y=69-10*sin(i*PI/10)
        box(side*(38+i*2.2),y,7,3,1,1,blue)
        if (i%3===1) box(side*(38+i*2.2),y-4,7,3,5,3,white)
      }
    }
  }
  function gem(box,t,pulse) {
    const y=85+3*sin(t*2)+20*pulse
    for (let i=0;i<15;i++) {
      const r=i<11 ? 2+i*1.8 : 20-(i-10)*2
      drum(box,0,y+i*3,4,r,3,i<10 ? 0x039fff : i===10 ? white : 0x51eeff)
      if (i<10) box(0,y+i*3,4,r*.45,3,2*r+.5,0x5ffaff)
    }
    for (let i=0;i<6;i++) {
      const x=28*sin(t+i), z=28*cos(t+i)
      const b=y+19+13*sin(i*5+t*2)
      box(x,b,z,2,6,2,white)
      box(x,b+2,z,6,2,2,white)
    }
  }

  const neon = 0x5dfbff, violet = 0xb791ff, steel = 0x423778
  function controlRoom(box) {
    for (const [y,r,h,color] of [[0,66,6,steel],[6,71,3,neon],[9,78,11,blue],[20,78,2,violet],[22,76,3,steel],[25,50,1,neon],[26,46,3,blue]]) {
      drum(box,0,y,0,r,h,color)
    }
    for (let i=-3;i<=3;i++) {
      for (const s of [-1,1]) {
        box(i*11,12,s*78,7,5,1,0xff66ea)
        box(s*78,12,i*11,1,5,7,neon)
      }
      const z=55-Math.abs(i)*3
      box(i*13,25,z,4,9,4,blue)
      box(i*13,33,z,12,10,3,0x101647)
      box(i*13,34,z+1,10,8,2,0x1468ac)
      for (let j=0;j<3;j++) box(i*13-1,35+j*2,z+2,3+rand()*5,1,1,neon)
    }
    for (const s of [-1,1]) {
      const x=s*58
      box(x,25,0,12,12,14,0x8274c4)
      box(x,37,0,5,47,5,steel)
      for (let i=0;i<5;i++) box(x,40+i*9,0,8,2,8,neon)
      box(x,84,0,3,15,3,blue)
      box(x,99,0,6,6,6,0xff5d79)
    }
    for (let i=-2;i<=2;i++) {
      const x=i*20, h=[51,39,69,35,58][i+2]
      box(x,25,-46,17,h,19,steel)
      box(x,25+h,-46,17,2,19,neon)
      for (let j=0;j<h-5;j+=6) for (const s of [-1,1]) {
        box(x+s*4,27+j,-46,4,3,20,rand()<.6 ? 0x9063d2 : gold)
      }
    }
  }

  function bot(box,t,pulse) {
    const y=53+4*sin(t*2)
    for (let i=-2;i<=2;i++) box(i*6,y-12-3*sin(i+t*9),5,4,15,7,neon)
    box(0,y,5,32,26,26,0xbfcfff)
    box(0,y+4,5,39,18,30,white)
    box(0,y+9,21,14,7,2,blue)
    box(0,y+11,23,10,3,2,neon)
    box(0,y+26,5,18,6,18,blue)
    box(0,y+31,5,61,39,40,0xc6deff)
    box(0,y+35,5,69,31,43,white)
    box(0,y+36,27,55,27,3,0x0e204b)
    box(0,y+40,27,61,19,3,0x0e204b)
    for (const s of [-1,1]) {
      const blink=cos(t*2)>.98
      box(s*14,y+48,29,7,blink?2:10,2,neon)
      box(s*21,y+43,29,6,2,2,0xff8194)
      box(s*36,y+40,5,6,21,17,violet)
      box(s*40,y+43,5,2,15,11,neon)
      const a=y+5+sin(s+t*2)*5+45*pulse
      box(s*35,a,10,13,18,14,0xbacedf)
      box(s*35,a+3,10,16,13,17,white)
      box(s*35,a+6,19,8,6,2,neon)
    }
    box(0,y+42,29,9,2,1,neon)
    box(0,y+70,5,3,12,3,blue)
    box(0,y+82,5,9,8,9,0xff5675)
    for (let i=-2;i<=2;i++) box(i*8,y+44,-17,3,13,2,steel)
  }

  function palm(box,x,z,h) {
    for (let i=0;i<h;i+=5) box(x+round(i*.14),22+i,z,6,5,6,i%2?wood:timber)
    for (let j=0;j<8;j++) {
      const a=j*PI/4
      for (let i=0;i<7;i++) {
        const y=22+h+9*sin(i*.6)-i*(j%2?1:0)
        box(x+round(h*.14+cos(a)*i*4),y,z+round(sin(a)*i*4),8,5,8,i<3?0x98d72b:0x18a649)
      }
    }
    box(x+h*.14,19+h,z,11,5,11,wood)
  }
  function village(box) {
    land(box)
    palm(box,46,-18,64)
    palm(box,-57,-10,50)
    palm(box,7,-48,41)
    // Stilt house with a tiled, stepped hip roof.
    for (const side of [-1,1]) {
      for (const x of [-29,0,29]) box(x,22,side*21,5,19,5,wood)
      box(side*31,43,0,3,30,45,wood)
      box(side*33,53,0,2,12,14,blue)
      for (let j=-1;j<=1;j++) box(side*34,53,j*4,1,12,1,timber)
    }
    box(0,39,0,72,5,55,wood)
    for (let j=0;j<7;j++) box(0,44+j*4,0,62,4,46,j%2 ? 0xf99545 : 0xffb95b)
    for (const z of [23,-23]) {
      box(0,44,z,16,23,2,blue)
      for (const x of [-20,20]) {
        box(x,53,z,12,12,2,blue)
        for (let j=-1;j<=1;j++) box(x+j*4,53,z,1,12,3,wood)
      }
    }
    box(0,72,0,82,4,64,wood)
    for (let i=0;i<14;i++) box(0,76+i*2,0,80-i*4,2,62-i*4,i%3?0xec4d22:0xbc3822)
    box(0,104,0,31,4,6,wood)
    for (let i=0;i<8;i++) {
      box(0,22+i*2.75,48-i*3,19,3,4,wood)
      box(0,24+i*2.75,48-i*3,19,1,4,timber)
    }
    box(-33,45,27,2,66,2,white)
    for (let i=0;i<6;i++) {
      const z=27+sin(i)*2
      box(-35-i*4,104,z,4,7,3,red)
      box(-35-i*4,97,z,4,7,3,white)
    }
    // Laundry on the east side and irrigated beds behind the house.
    for (const z of [5,38]) box(48,22,z,2,27,2,wood)
    box(48,48,21,1,1,34,blue)
    for (let i=0;i<3;i++) box(48,37,11+i*10,2,11,7,[white,red,neon][i])
    for (let j=0;j<3;j++) {
      box(0,22,-31-j*7,57,2,5,0x35aca2)
      for (let i=-5;i<=5;i++) box(i*5,24,-31-j*7,3,4,3,0xf8da39)
    }
  }
  function seeker(box,t,pulse) {
    const y=44+3*sin(t*2)+12*pulse
    box(0,44,25,10,Math.max(1,y-36),6,red)
    box(0,y+8,26,11,10,9,0xffbc78)
    box(0,y+17,26,12,3,10,wood)
    for (const x of [-3,3]) box(x,y+12,31,2,2,1,blue)
  }

  // Build once, on first approach. Stable seeds keep the terrain the same
  // whether a visitor scrolls from the start or jumps from the map.
  function scene(build, animate) {
    let render
    return (...args) => {
      if (!render) {
        seed = 538
        render = bake(build, animate)
      }
      return render(...args)
    }
  }
  return { scene, drum, land, pine, palm, roof, lighthouse, market, gem,
    controlRoom, bot, village, seeker, white, blue, red, gold, wood, timber,
    grass, violet, neon, steel }

})()
