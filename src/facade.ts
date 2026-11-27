import * as T from 'three'

export type Style = {
  stone: string
  trim: string
  base: string
  gap: number
  arched?: boolean
  rusticated?: boolean
  ornate?: boolean
  tall?: boolean
}

export const randomSeed = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4_294_967_296
}

export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function facade(style: Style, width: number, height: number, levels: number, seed: number, door: boolean) {
  const bays = Math.max(1, Math.round(width / style.gap))
  const pixelsWide = Math.max(160, Math.min(1536, Math.round(width * 41)))
  const pixelsHigh = Math.max(280, Math.min(920, Math.round(height * 42)))
  return canvasTexture(pixelsWide,pixelsHigh,(ctx)=>{
    const rand=randomSeed(seed)
    const u=pixelsWide/width,v=pixelsHigh/height
    ctx.scale(u,v)
    const shade=ctx.createLinearGradient(0,0,0,height)
    shade.addColorStop(0,style.trim)
    shade.addColorStop(0.13,style.stone)
    shade.addColorStop(1,style.stone)
    ctx.fillStyle=shade
    ctx.fillRect(0,0,width,height)
    for(let i=0;i<Math.min(15500,width*height*21);i++){
      ctx.fillStyle=rand()>0.51?'#62645d12':'#faf8d612'
      ctx.fillRect(rand()*width,rand()*height,.03+rand()*.25,.035+rand()*.25)
    }
    const plinth=.76
    ctx.fillStyle=style.base
    ctx.fillRect(0,height-plinth,width,plinth)
    ctx.strokeStyle='#514d435d'
    ctx.lineWidth=.022
    for(let x=0.6;x<width;x+=1.1){
      ctx.beginPath()
      ctx.moveTo(x,height-plinth)
      ctx.lineTo(x,height)
      ctx.stroke()
    }
    function band(y:number,size:number) {
      ctx.fillStyle='#443f372e'
      ctx.fillRect(0,y+.09,width,size)
      ctx.fillStyle=style.trim
      ctx.fillRect(0,y,width,size)
      ctx.fillStyle='#f4efe070'
      ctx.fillRect(0,y,width,.035)
    }
    const floorHeight=(height-1.1)/levels
    band(.31,.24)
    band(.62,.19)
    if(style.ornate) {
      for(let x=.36;x<width-.2;x+=.49){
        ctx.fillStyle='#51473e3b';ctx.fillRect(x,.64,.105,.18)
        ctx.fillStyle=style.trim;ctx.fillRect(x+.018,.64,.053,.15)
      }
    }
    for(let i=0;i<levels;i++){
      const top=height-(i+1)*floorHeight
      const base=i===0
      const windowY=top+floorHeight*(base?.32:.41)
      const bay=width/bays
      const winW=Math.min(1.72,Math.max(.62,bay*(style.ornate?.56:.49)))
      const winH=Math.min(2.61, floorHeight*(base?.69:style.tall?.68:.60))
      if (base && style.rusticated) {
        for(let row=0.29;row<floorHeight-.29;row+=.43){
          const a=top+row
          ctx.fillStyle='#514f4139';ctx.fillRect(0,a,width,.028)
          ctx.fillStyle='#e9e2cc70';ctx.fillRect(0,a+.028,width,.023)
          for(let x=(row%.86<.3?.37:.89);x<width;x+=1.31){
            ctx.fillStyle='#60594b2c';ctx.fillRect(x,a-.41,.024,.41)
          }
        }
      }
      for(let j=0;j<bays;j++){
        const x=bay*(j+.5)
        const isDoor=base && door && j===Math.floor(bays*.51)
        if(isDoor){
          const entryW=Math.min(2.25,bay*.84)
          ctx.fillStyle=style.trim;ctx.fillRect(x-entryW*.59,top+.22,entryW*1.18,floorHeight-.18)
          ctx.fillStyle='#403b32';ctx.fillRect(x-entryW/2,top+.33,entryW,floorHeight-.33)
          ctx.fillStyle='#524033';ctx.fillRect(x-entryW/2+.10,top+.48,entryW-.20,floorHeight-.48)
          ctx.strokeStyle='#96806b85';ctx.lineWidth=.024
          for(const xx of [x-entryW*.27,x+entryW*.05]){
            ctx.strokeRect(xx,top+.77,entryW*.22,floorHeight*.34)
            ctx.strokeRect(xx,top+floorHeight*.61,entryW*.22,floorHeight*.27)
          }
          continue
        }
        const y=windowY-winH*.28
        const left=x-winW/2
        const arch=!!style.arched && (i===1||base)
        if(style.ornate) {
          ctx.fillStyle='#544b4028';ctx.fillRect(left-.17,y-.18,winW+.41,winH+.37)
          ctx.fillStyle=style.trim;ctx.fillRect(left-.12,y-.20,winW+.24,winH+.3)
          if (i===1) {
            ctx.beginPath()
            ctx.moveTo(left-.22,y-.17);ctx.lineTo(x,y-.60);ctx.lineTo(left+winW+.22,y-.17)
            ctx.closePath();ctx.fill()
          }
        }
        if(arch){
          ctx.fillStyle=style.trim
          ctx.beginPath()
          ctx.ellipse(x,y+.25,winW/2+.13,.39,0,Math.PI,2*Math.PI)
          ctx.lineTo(x+winW/2+.13,y+winH+.10);ctx.lineTo(x-winW/2-.13,y+winH+.10)
          ctx.closePath();ctx.fill()
        }
        const windowShade=ctx.createLinearGradient(left,y,left+winW,y+winH)
        windowShade.addColorStop(0,'#383c35')
        windowShade.addColorStop(.23,rand()>.62?'#818981':'#667276')
        windowShade.addColorStop(1,rand()>.54?'#515b56':'#333e3d')
        ctx.fillStyle=windowShade;ctx.fillRect(left,y,winW,winH)
        if(arch){
          ctx.beginPath();ctx.ellipse(x,y+.17,winW/2,.25,0,Math.PI,2*Math.PI);ctx.fill()
        }
        const frame=(base||rand()>.54)?'#817565':'#babbb0'
        ctx.strokeStyle=frame
        ctx.lineWidth=.052
        ctx.strokeRect(left+.035,y+.045,winW-.07,winH-.085)
        ctx.beginPath();ctx.moveTo(x,y+.045);ctx.lineTo(x,y+winH-.035)
        ctx.moveTo(left+.04,y+winH*.34);ctx.lineTo(left+winW-.04,y+winH*.34);ctx.stroke()
        ctx.fillStyle='#292b2660';ctx.fillRect(left+.018,y+.015,winW-.036,.065)
        ctx.fillStyle=style.trim;ctx.fillRect(left-.14,y+winH,winW+.28,.12)
        ctx.fillStyle='#49464164';ctx.fillRect(left-.14,y+winH+.12,winW+.28,.06)
        if (style.ornate && i===1) {
          ctx.fillStyle=style.trim
          ctx.beginPath();ctx.ellipse(x,y-.18,.095,.16,0,0,Math.PI*2);ctx.fill()
        }
        if(style.ornate && (j===0||j===bays-1)&&i>0){
          ctx.fillStyle=style.trim
          ctx.fillRect(j===0?.12:width-.34,top+.05,.22,floorHeight-.11)
        }
      }
      if(i===0 || (style.ornate && i%2===1))band(top-.05,.10)
    }
  })
}
