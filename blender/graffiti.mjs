// Vector originals for the game and Blender. Run like capture.mjs.
import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const browser = await chromium.launch({headless:true,
  args:['--single-process','--no-zygote','--disable-webgl','--disable-crashpad-for-testing']})
try {
  const page = await browser.newPage()
  const {webp,tiles} = await page.evaluate(paint)
  const target = new URL('../src/sikeyrosa/assets/',import.meta.url)
  await writeFile(new URL('spray.webp',target),Buffer.from(webp,'base64'))
  await writeFile(new URL('spray.json',target),JSON.stringify(tiles,null,2)+'\n')
} finally { await browser.close() }

function paint() {
  const sheet=document.createElement('canvas')
  sheet.width=2048
  sheet.height=1536
  const out=sheet.getContext('2d')
  const tile=document.createElement('canvas')
  tile.width=512
  tile.height=384
  const c=tile.getContext('2d',{willReadFrequently:true})
  const tiles=[]
  let seed=12101997
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const path=d=>typeof d==='string'?new Path2D(d):d
  const disk=(x,y,r)=>{const a=new Path2D(); a.arc(x,y,r,0,Math.PI*2);return a}
  const fill=(d,ink)=>{c.fillStyle=ink;c.fill(path(d),'evenodd')}
  const line=(d,ink,w)=>{c.strokeStyle=ink;c.lineWidth=w;c.stroke(path(d))}
  const move=(x,y,scale,angle,fn)=>{
    c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(angle);fn();c.restore()
  }
  function gradient(y,h,...colors) {
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  const black='#18142a', white='#fff4d8', acid='#deff41', blue='#32dded', red='#ff4339', pink='#ff438d'
  function spray(x,y,r,ink,n=110) {
    c.save()
    c.fillStyle=ink
    for(let i=0;i<n;i++) {
      const t=rand()*6.283,a=rand()**1.5*r
      c.globalAlpha=.22+rand()*.78
      c.fill(disk(x+Math.cos(t)*a,y+Math.sin(t)*a,.34+rand()**5*3.1))
    }
    c.restore()
  }
  function runs(ink,...drops) {
    for(const [x,y,length,w=3] of drops) {
      move(x,y,1,0,()=>{
        fill('M-'+w+' 0Q-1 6 -1 '+length+'H1L'+w+' 0Z',ink)
        fill(disk(0,length,w*.65),ink)
      })
    }
  }
  function shine(x,y,s,ink=white) {
    move(x,y,s,.16,()=>fill('M0 -21L2 -3L15 0L2 2L0 19L-2 2L-15 0L-2 -2Z',ink))
  }
  function bolts(ink) {
    fill('M-150 -18L-232 -78L-170 -63L-182 -98L-102 -40L-153 -55Z M118 57L208 40L189 60L235 54L152 101L165 75Z',ink)
    line('M-166 -24L-218 -43M164 82L213 71',ink,4)
  }
  function relief(draw,ink,outline,pop,step=9) {
    move(0,step,1,0,()=>draw(outline,17))
    draw(pop,20);draw(outline,14);draw(ink,0)
    move(-1,-2,1,0,()=>draw('#ffffff27',0))
  }
  // Slightly broken edges, overspray and pigment wear, baked once for mobile.
  function piece(name,style,draw) {
    const i=tiles.length
    c.reset()
    c.save();c.translate(256,192)
    c.lineJoin=c.lineCap='round'
    draw()
    c.restore()
    const src=c.getImageData(0,0,512,384).data
    const result=c.createImageData(512,384), p=result.data
    let l=511,t=383,r=0,b=0
    for(let y=4;y<380;y++) for(let x=4;x<508;x++){
      const j=4*(y*512+x)
      const dx=Math.round(Math.sin(.21*y)*.38+rand()*1.7-.85)
      const k=j+4*(dx+512*Math.round(rand()*1.28-.64))
      if(!src[k+3])continue
      const grain=.88+rand()*.17
      for(let f=0;f<3;f++)p[j+f]=src[k+f]*grain
      p[j+3]=src[k+3]*(rand()<.04?rand()*.7:1)
      if(p[j+3]>40){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
    }
    const x=i%4*512, y=Math.floor(i/4)*384
    out.putImageData(result,x,y)
    tiles.push({name,style,x:x+l-2,y:y+t-2,w:r-l+5,h:b-t+5})
  }

  const glyph='M-81 -77H33Q48 -77 53 -64L103 64Q108 78 96 82Q88 85 81 74L22 -15Q13 -29 5 -19Q1 -15 5 -2L7 9Q9 20 -3 20Q-11 20 -15 26L-40 57Q-47 65 -54 59Q-59 55 -55 46L-10 -45Q-5 -54 -14 -56Q-18 -57 -23 -52L-31 -43Q-37 -36 -45 -36H-81C-110 -36 -110 -77 -81 -77Z'
  piece('Aphex Twin','Negative stencil',()=>{
    spray(-119,-91,61,white,230); spray(109,79,68,white,230)
    fill(disk(0,0,142),'#121722')
    line(disk(0,0,139),white,16)
    fill(glyph,white)
    runs(white,[-85,-47,80],[-76,-44,28],[-65,121,54,4],[25,134,41],[34,131,18],[125,60,37])
    c.globalCompositeOperation='destination-out'
    line('M-165 -15L-117 -15M121 -15L163 -15M0 -159V-124M0 123V157',black,5)
  })
  piece('Aphex Twin','Acid chrome',()=>{
    bolts(pink); spray(-121,49,66,pink);spray(122,-72,62,acid)
    fill(disk(0,0,142),black)
    const metal=gradient(-95,182,white,'#c7fcff','#5bb4da','#344674','#7ef9cb',white)
    line(disk(0,0,146),acid,9)
    line(disk(0,0,130),'#b275ff',3)
    move(-4,-2,1.08,-.09,()=>{relief((ink,w)=>{line(glyph,ink,w||1);fill(glyph,ink)},metal,black,pink)})
    line('M-94 -66L-32 -73M37 -65L66 2',white,3)
    shine(-73,-65,1.3);shine(130,53,1.5)
    runs(pink,[69,84,48],[76,85,22],[-111,-33,90])
  })
  piece('Aphex Twin','Speed cut',()=>{
    spray(99,-51,82,red,260)
    fill('M-224 67L-79 -50L-201 -34L80 -137L196 -113L102 -82L226 -40L60 108L-151 135L-78 94Z',red)
    line('M-204 93L-43 50M-180 112L-132 101M123 -98L205 -131',white,5)
    move(0,0,1.37,0,()=>{line(glyph,black,12);fill(glyph,white)})
    line('M-153 28L-78 -17M99 -50L181 -65',black,5)
    runs(red,[-45,94,58,4],[-33,94,29],[75,80,40])
  })

  // Two rows of chisel strokes. Their long descenders interlock.
  const signature = [
    'M-131 -73C-163 -82 -218 -18 -164 -35L-119 -66L-70 -122L-125 -54L-138 -29',
    'M-24 -68Q-47 -87 -83 -47Q-110 -9 -60 -27L-14 -64L-49 -20L-12 -40',
    'M97 -102L107 -121Q86 -139 47 -85L-8 0M-8 -41L118 -87',
    'M182 -103L89 -17M132 -103L202 -85',
    'M-191 42L-208 141M-203 50Q-144 -5 -137 31Q-141 84 -181 76L-203 39',
    'M-92 26L-126 76Q-118 91 -43 34L-78 82',
    'M-21 75L10 30L-25 73L48 25L31 71L86 35',
    'M135 -5L62 119M81 63L162 34M104 52L156 91',
  ]
  function daft(ink,w){
    for(const d of signature) line(d,ink,w+17)
    fill('M182 -83L229 -73L196 -91Z M-215 123L-220 159L-201 132Z M142 86L179 100L150 75Z M97 48L222 17L159 44Z M-14 -52L-28 -29L6 -45Z',ink)
  }
  piece('Daft Punk','Disco throw-up',()=>{
    spray(122,57,89,pink,200);spray(-130,-70,81,blue,200)
    const steel=gradient(-120,232,'#ceeaff',white,'#847ab4','#473a98','#e58fe4',white,blue)
    relief(daft,steel,black,blue,12)
    shine(81,-119,1.4);shine(-154,66,1.7);shine(102,44,1.2)
  })
  piece('Daft Punk','Fat cap',()=>{
    spray(-156,55,80,red,290);spray(89,-74,74,red,270)
    move(10,-6,1,.04,()=>daft(black,10))
    for(let j=0;j<13;j++)move(rand()*22-11,rand()*19-9,1,rand()*.09-.05,()=>daft('#ff3d2038',-12))
    daft('#ff5732',2)
    runs(red,[-161,-35,31],[-132,63,61],[-69,69,34],[82,-50,60],[154,89,29])
    line('M-133 121Q11 87 188 101L152 109',white,5)
  })
  piece('Daft Punk','Sketch outline',()=>{
    bolts('#8743df')
    move(4,4,1,-.04,()=>{daft('#853bed',20);daft(black,13);daft(acid,8);daft('#282346',-2)})
    line('M-196 -114L-178 -93L-176 -132L-148 -110L-150 -139',acid,5)
    spray(119,56,61,white);shine(109,-92,1.1)
  })

  function ant(ink){
    fill('M-88 -12L-70 -30L-50 -35L-27 -25L-19 -14L-11 -16L-6 -23L12 -21L23 -14L32 -13L42 -25L56 -24L72 -10L77 1L69 11L59 5L53 15L66 24L54 26L37 15L34 5L21 6L14 17L-8 19L-16 12L-30 17L-57 32L-78 26L-89 16Z',ink)
    line('M-4 -9L-22 -46L-58 -68L-80 -79 M7 -9L19 -47L61 -55L77 -73 M15 -6L49 -42L92 -45 M-8 6L-27 36L-63 49L-76 73 M-1 5L20 52L61 80 M17 0L42 38L76 56 M60 -16L77 -5L84 12L89 6',ink,7)
    line('M63 1Q64 31 85 30M44 4L55 35L77 49',ink,4)
  }
  piece('The Prodigy','Pest control',()=>{
    spray(126,-58,78,black,325);spray(-114,51,70,'#ffb500',290)
    fill(disk(0,0,148),'#ffb000')
    line(disk(0,0,148),black,11)
    move(-2,-3,1.29,-.31,()=>ant(black))
    runs(black,[-68,28,63,5],[-80,34,32],[56,36,53],[51,138,39])
    line('M-146 -35Q-92 -196 79 -129',white,4)
  })
  const prodigy='M-194 40V-22M-194 -8C-193 -34 -157 -32 -157 -6C-157 16 -194 17 -194 -8 M-137 -22V10M-137 -10Q-129 -26 -116 -22 M-103 -7C-103 -31 -66 -31 -66 -7C-66 16 -103 16 -103 -7 M-14 -43V10M-14 -7C-14 -31 -50 -31 -50 -7C-50 17 -14 17 -14 -7 M7 -22V9 M7 -40V-39 M60 -7C60 -30 26 -30 26 -7C26 15 60 15 60 -7 M58 -17L65 -25 M36 9L25 22H51Q68 23 54 37H30 M81 -22L96 10M111 -22L90 32L80 35'
  piece('The Prodigy','Pill',()=>{
    const pill=new Path2D()
    pill.roundRect(-232,-69,464,138,69)
    move(0,9,1,0,()=>line(pill,red,13))
    fill(pill,black);line(pill,white,6)
    line(prodigy,white,16);line(prodigy,red,8)
    fill(disk(171,0,49),white);move(171,0,.47,0,()=>ant(black))
    runs(red,[-151,68,19],[91,68,35],[96,68,20])
  })
  piece('The Prodigy','Toxic stencil',()=>{
    bolts(acid)
    spray(-106,-35,91,acid,420);spray(112,17,89,acid,330)
    move(6,4,1.69,.13,()=>{ant(black);move(-5,-5,1,0,()=>ant(acid))})
    c.globalCompositeOperation='destination-out'
    line('M-175 -8H170M-106 49H-1M11 -95V119',black,5)
  })

  const bird='M-153 -87H-67Q-40 -87 -18 -70L0 -94L18 -70Q44 -87 62 -87H153Q148 -62 124 -59C28 -46 -31 17 35 76Q39 87 28 81L10 61L24 90Q25 99 14 95L3 66L7 99Q0 112 -7 99L-3 66L-14 95Q-25 99 -24 90L-10 61L-28 81Q-39 87 -35 76C31 17 -28 -46 -124 -59Q-148 -62 -153 -87Z'
  const halo='M-71 -100Q0 -166 71 -100M-99 -37Q-95 34 -35 58M99 -37Q95 34 35 58'
  const tiesto='M-202 -21H-146M-174 -21V24M-131 -21V24 M-96 -21H-103Q-115 -21 -115 -7V11Q-115 24 -103 24H-54M-98 1H-66Q-52 1 -52 -11Q-52 -21 -62 -21M-87 -26H-86M-70 -26H-69 M23 -21H-24Q-45 -21 -39 -4Q-37 1 -23 1H13Q33 1 25 19L16 24H-40 M43 -21H101M72 -21V24M126 -21H182Q198 -21 198 -6V11Q198 24 182 24H126Q114 24 114 11V-6Q114 -21 126 -21Z'
  piece('Tiësto','Wing fade',()=>{
    spray(133,-86,71,blue);spray(-125,-97,84,white)
    move(0,20,1.22,0,()=>{
      relief((ink,w)=>{line(halo,ink,9+w);line(bird,ink,w||1);fill(bird,ink)},
        gradient(-100,181,white,blue,'#a662eb'),black,'#70caff')
      line('M-122 -79H-74M110 -79H72',white,4)
    })
    shine(75,-76,1.1);shine(-118,-26,.72)
  })
  piece('Tiësto','Trance tag',()=>{
    spray(-179,61,72,blue,174);spray(125,40,59,pink,165)
    move(0,-26,.88,0,()=>{line(halo,black,20);line(halo,pink,10);line(bird,black,12);fill(bird,white)})
    move(0,105,1,0,()=>{line(tiesto,black,26);line(tiesto,blue,13)})
    runs(blue,[18,127,23],[72,127,32],[174,128,18])
  })
  piece('Tiësto','Roller',()=>{
    move(0,0,1.07,-.04,()=>{
      c.scale(1,1.42)
      line(tiesto,'#331a4b',34);line(tiesto,'#e661cb',23);line(tiesto,white,11)
      line('M-212 40Q-102 59 203 44L111 54','#fd9c43',5)
    })
    spray(-86,-48,42,white);shine(130,20,1.1)
  })
  piece('Gorillaz','Drip tag',()=>{
    const d='M-171 -32Q-210 -57 -224 6Q-229 40 -193 29L-163 0L-199 5 M-155 -8Q-142 -47 -129 -30C-102 12 -167 48 -155 -8 M-107 -43L-94 32M-118 -37C-45 -80 -28 -23 -98 -7L-46 43 M-48 -48L-38 26 M-52 -71L-50 -70 M-21 -45L-20 23L13 19 M3 -61L11 -6L40 -11 M117 -5C114 -48 43 -28 48 10C50 45 119 27 117 -5 M47 -57Q129 -96 121 -51L116 14L141 25 M114 -65L210 -77L130 12Q150 5 226 22'
    spray(109,-34,86,red,225);spray(-169,0,58,red,199)
    move(0,4,1,-.035,()=>line(d,black,24))
    for(let j=0;j<20;j++)move(rand()*18-9,rand()*17-9,1,0,()=>line(d,'#f5303033',rand()*4))
    line(d,red,14);line(d,'#ffb888',2)
    runs(red,[-220,19,44],[-99,22,55],[-94,26,20],[-17,18,18],[102,23,59],[136,19,31],[223,16,30])
  })
  piece('Nine Inch Nails','Industrial stencil',()=>{
    move(0,-5,1,-.055,()=>{
      c.lineJoin='miter'; c.lineCap='butt'
      fill('M-206 -94H206V94H-206Z',black)
      line('M-200 -88H200V88H-200Z',white,13)
      line('M-148 56V-40L-66 37V-56 M0 -56V56 M148 56V-40L66 37V-56',white,31)
      c.globalCompositeOperation='destination-out'
      line('M-176 -99V95M179 -99V95M-210 -13H210M-40 81V96M40 -96V-81',black,5)
      for(let j=0;j<68;j++) c.fillRect(rand()*406-203,rand()*179-90,rand()*23,rand()*2.2)
    })
    spray(162,-92,44,white,115);runs(white,[-179,85,40],[-167,85,17],[99,73,28])
  })
  piece('Jamiroquai','Bubble',()=>{
    const s='M-211 6Q-210 23 -194 21Q-173 22 -177 8V-12 M-160 -12H-143Q-123 -12 -126 8L-123 22M-129 5Q-160 -4 -161 12Q-159 29 -126 16 M-107 -12V21M-107 -3Q-83 -28 -78 0V21M-78 -3Q-52 -30 -51 1V21 M-35 -12V21M-35 -32V-31M-19 -12V21M-19 -2Q-8 -22 27 -8C68 12 38 32 9 21C-12 13 3 -5 27 -8 M96 -12V36M96 0Q87 -18 66 -10C40 1 65 34 96 16 M112 -11V8C112 27 148 28 148 9V-12 M165 -12H183Q201 -12 199 8L202 22M197 5Q167 -4 164 12Q164 29 199 16 M219 -12V21M219 -32V-31'
    c.scale(1,1.5)
    line(s,white,24);line(s,black,18);line(s,gradient(-15,44,'#fff686','#ffa01d','#fe4464'),9)
    line('M-189 38Q-61 52 68 36',pink,6)
    shine(-35,-31,.61);shine(118,11,.59)
  })
  piece('Linkin Park','Hybrid stencil',()=>{
    c.lineJoin='bevel';c.lineCap='butt'
    c.scale(1,1.36)
    const s='M-187 -24V23H-157M-144 -24V28M-124 -28V23L-91 -23V28M-71 -25V28M-38 -25L-70 0L-37 25M-24 -25V28M-5 -28V23L26 -23V28 M54 28V-20H72Q92 -20 81 0L54 3 M84 27L102 -22L120 27M89 9H113 M132 28V-20H149Q170 -20 161 -1L134 2L164 25M178 -25V28M209 -24L179 1L209 26'
    line('M-185 -45H-219V44H-185M186 -45H232V44H186','#ff533a',12)
    line(s,black,15);line(s,white,10)
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<80;i++)c.fillRect(rand()*414-208,rand()*53-26,rand()*15,rand()*2.5)
  })
  return {webp:sheet.toDataURL('image/webp',.91).split(',')[1],tiles}
}
