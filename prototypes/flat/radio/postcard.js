// A print-sized souvenir. Project the visitor's actual camera angle into
// a square illustration instead of cropping text or controls from the page.
;(() => {
  const dialog = document.querySelector('#postcard')
  const paper = dialog.querySelector('canvas')
  const save = dialog.querySelector('a')
  const ink = '#142845'
  const cream = '#fff7df'

  function illustrate({ island, palette, plane, cloud, night }) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 250
    const ctx = tile.getContext('2d')
    ctx.imageSmoothingEnabled = false
    const [sky, mist, water, deep, far, near, sun] = palette
    const gradient = ctx.createLinearGradient(0,0,0,250)
    gradient.addColorStop(0, sky)
    gradient.addColorStop(.715, mist)
    gradient.addColorStop(.716, water)
    gradient.addColorStop(1, deep)
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,250,250)
    ctx.fillStyle = sun
    for(let i=-24;i<=24;i++){
      const r=Math.round(Math.sqrt(576-i*i))
      ctx.fillRect(185-r,47+i,2*r,1)
    }
    if(night){
      for(let i=0;i<116;i++) ctx.fillRect(i*37%250, i*i*9%152,1,1)
    }
    ctx.globalAlpha=night?.14:1
    ctx.drawImage(cloud,-40,89,150,80)
    ctx.drawImage(cloud,180,22,120,70)
    ctx.globalAlpha=1
    for(let x=0;x<250;x++){
      for(const j of [0,1]){
        const y=166+Math.round(Math.sin(x*.074+j)*7+Math.sin(x*.153)*3)+j*8
        ctx.fillStyle=j?near:far
        ctx.fillRect(x,y,1,179-y)
      }
      ctx.fillStyle='#fff8d866'
      ctx.fillRect(x*17%250,180+x*x%69,7,1)
    }
    ctx.drawImage(plane,27,39)
    ctx.fillStyle=cream
    for(let i=0;i<5;i++)ctx.fillRect(6*i,49+i%2,3,1)
    ctx.globalAlpha=.28
    for(let i=0;i<62;i+=2)ctx.drawImage(island,0,166-i,240,2,5+Math.round(Math.sin(i*.4)*4),187+i,240,2)
    ctx.globalAlpha=1
    ctx.drawImage(island,5,23)
    return tile
  }

  function print(view) {
    const ctx=paper.getContext('2d')
    ctx.imageSmoothingEnabled=false
    ctx.fillStyle=cream
    ctx.fillRect(0,0,1080,1350)
    for(let i=0;i<36;i++){
      ctx.fillStyle=i%2?'#ff6243':ink
      ctx.fillRect(i*30,0,25,12)
      ctx.fillRect(i*30,1338,25,12)
    }
    ctx.fillStyle=ink
    ctx.font='56px Pixel, monospace'
    ctx.fillText('EZRA FM',40,81)
    ctx.font='28px Mono, monospace'
    ctx.textAlign='right'
    ctx.fillText('SURABAYA, ID  /  '+view.frequency+' MHz',1040,75)
    ctx.textAlign='left'
    ctx.fillRect(36,106,1008,1008)
    ctx.drawImage(illustrate(view),40,110,1000,1000)
    ctx.font='94px Pixel, monospace'
    ctx.fillText(view.name,40,1215,990)
    ctx.font='30px Mono, monospace'
    ctx.fillText('ezrabrilliant.com',42,1290)
    ctx.textAlign='right'
    ctx.fillText(view.track.toUpperCase(),1038,1290)
    ctx.textAlign='left'
  }

  document.querySelector('#photo').onclick=async()=>{
    dialog.showModal()
    const view=coast.snapshot()
    await document.fonts.ready
    if(!dialog.open) return
    print(view)
    paper.setAttribute('aria-label',view.name+' island postcard')
    save.download='ezra-fm-'+view.id+'.png'
    save.href=paper.toDataURL('image/png')
  }
  dialog.onclose=()=>save.removeAttribute('href')
})()
