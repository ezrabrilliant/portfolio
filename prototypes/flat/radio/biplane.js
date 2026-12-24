// The nose faces -Z. Both sets of wings, the landing gear and the pilot
// pass through the same depth buffer as the island models.
const vermilion = 0xf3422d, wine = 0xa72539, orange = 0xff7b31
const cream = 0xfff6d7, ink = 0x212c4a, yellow = 0xffbf28, steel = 0x778ca0

function airframe(box) {
  // Stepped cowling, brass engine band and tapered fuselage.
  for (const [z, width, height, length, paint] of [
    [-41,10,10,8,ink], [-35,17,16,10,yellow], [-29,22,21,6,ink],
    [-24,26,25,6,yellow], [-8,26,25,26,vermilion], [12,21,20,15,vermilion],
    [25,17,16,12,vermilion], [38,13,12,15,vermilion], [50,9,9,11,vermilion]
  ]) {
    box(0,-height/2+2,z,width,height,length,paint)
    if (paint === vermilion) {
      box(0,1,z,width+1,3,length,cream)
      box(0,-height/2,z,width-2,3,length,wine)
    }
  }
  for (const side of [-1,1]) {
    for (let i=0;i<4;i++) box(side*13,6,-17+i*4,2,4,2,ink)
    box(side*11,-17,-13,3,13,3,ink)
    box(side*12,-23,-13,6,10,11,ink)
    box(side*12,-21,-13,6,6,15,ink)
    box(side*12,-20,-13,7,4,5,steel)
  }
  // Twin wings with cream tips, brass navigation lamps and roundels.
  for (const [y,z,span] of [[-6,-4,69],[21,-14,77]]) {
    box(0,y,z,span*2,4,23,vermilion)
    box(0,y+1,z-12,span*2-4,3,3,orange)
    box(0,y,z+12,span*2-8,2,3,wine)
    for (const side of [-1,1]) {
      box(side*span,y,z,5,4,16,vermilion)
      box(side*(span-5),y-.5,z,5,5,23,cream)
      box(side*(span-13),y-.5,z,3,5,23,cream)
      box(side*(span+3),y+1,z-4,2,3,4,side<0?0xff5050:0x6effac)
      box(side*37,y+4,z,12,1,9,cream)
      box(side*37,y+4,z,8,1,13,cream)
      box(side*37,y+5,z,6,1,6,yellow)
    }
  }
  for (const x of [-50,-19,19,50]) {
    box(x,-4,-11,2,26,2,ink)
    box(x,-4,-3,2,26,2,ink)
    box(x,12,-11,2.5,5,2.5,yellow)
  }
  // Tail feathers, a rudder and the white airmail chevrons.
  box(0,3,46,56,3,13,vermilion)
  box(0,3,46,61,3,9,vermilion)
  for (const sign of [-1,1]) box(sign*23,3,46,5,4,13,cream)
  box(0,5,48,5,13,15,vermilion)
  box(0,11,51,5,15,11,vermilion)
  box(0,16,51,6,5,11,cream)
  box(0,5,56,4,20,3,wine)

  // Cockpit, pilot with leather cap, goggles, ear cups and a yellow scarf.
  box(0,12,8,21,4,18,ink)
  box(0,15,1,17,9,3,0x73dce8)
  box(0,15,12,14,13,13,0xffbb6b)
  box(0,25,12,17,8,16,0x7c4134)
  box(0,31,12,12,4,12,0xc0713e)
  box(0,20,17,16,9,7,0x663039)
  box(0,25,12,18,3,17,ink)
  box(0,16,12,19,3,18,yellow)
  for (const side of [-1,1]) {
    box(side*8,21,14,4,7,7,0xab573b)
    box(side*5,24,4,8,6,3,ink)
    box(side*5,26,2,5,3,2,0x7adcf5)
  }
}

function movingParts(box,t) {
  for (let i=-7;i<=7;i++) {
    const angle = t*36
    box(Math.cos(angle)*i*3,Math.sin(angle)*i*3,-43,3,4,2,Math.abs(i)>5?yellow:ink)
  }
  box(0,-1,-46,6,6,4,cream)
  for (let i=0;i<13;i++) {
    box(-5-i*.72,16+Math.sin(i*.54-t*8)*i*.32,22+i*2,6,2,3,i>9?orange:yellow)
  }
}

export function makePlane(renderer) {
  const model = renderer.bake(airframe,movingParts)
  return (yaw,pitch,time,bank) => model(yaw,pitch,time,0,bank)
}
