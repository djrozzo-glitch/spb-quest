import { canvasTexture, randomSeed } from '../facade'

const artists = [
  ['PENDULUM','Impact','#e9c678','#574b39','iris'],
  ['NOISIA','Arial Black','#e4dfce','#546f78','signal'],
  ['High Contrast','Georgia','#b4dbaa','#334f45','record'],
  ['LONDON ELEKTRICITY','Arial Black','#fa8c73','#663a50','lightning'],
  ['DJ MARKY','Impact','#f6dc79','#4f7f75','sun'],
  ['ED RUSH & OPTICAL','Courier New','#bfc1ac','#3c4248','hazard'],
  ['CHASE & STATUS','Impact','#e4e6d9','#3a4b67','stripes'],
  ['Daft Punk','Brush Script MT','#ea8c57','#7e414b','comet'],
  ['JUSTICE','Georgia','#edd2a1','#674443','cross'],
  ['Basement Jaxx','Arial Rounded MT Bold','#d8a1be','#515580','bubble'],
  ['CASSIUS','Arial Black','#96d0d2','#315579','circuit'],
  ['Modjo','Georgia','#e7b9af','#653841','disco'],
  ['deadmau5','Arial Rounded MT Bold','#c5dc85','#344639','mouse'],
  ['ELLEN ALLIEN','Arial Black','#e0a6ce','#623e64','planet'],
  ['JEFF MILLS','Courier New','#abdccc','#3c5965','grid'],
  ['PLASTIKMAN','Arial Narrow','#caa6d2','#4d3457','coil'],
  ['CARL COX','Impact','#efad75','#673e34','wave'],
  ['THE PRODIGY','Impact','#eddb9b','#553d36','scratches'],
  ['LINKIN PARK','Arial Black','#c3cdd5','#394650','angle'],
  ['KORN','Georgia','#d3c5a4','#5b3e39','ink'],
  ['RAMMSTEIN','Arial Black','#cfd2c4','#454849','steel'],
  ['Green Day','Arial Rounded MT Bold','#a5d19c','#394e3d','splatter'],
  ['THE WHITE STRIPES','Georgia','#e1b4a1','#86544b','peppermint'],
  ['MUSE','Arial Black','#b0c1db','#4d526b','bars'],
] as const

const fragments = [
  'ONE MORE TIME','WORK IT HARDER',"WHERE'S YOUR HEAD AT",
  'HOLD YOUR COLOURS','HEAR ME TONIGHT','DO THE DANCE','PUSH THE BUTTON',
  'JUST ONE SECOND','IF WE EVER','ASK YOURSELF','INVADERS MUST DIE','SOMETHING ABOUT US',
  'I TRIED SO HARD','SEVEN NATION ARMY','TIME IS RUNNING OUT','AMERICAN IDIOT',
]

// Pen strokes in a 12 × 16 grid. The atlas rotates and spaces every glyph by hand.
const letters: Record<string,string> = {
  "'":'M5 0L3 4',
  A:'M0 16L5 1L11 15M2 10L9 9',B:'M1 16L2 1Q14 0 7 8Q16 12 1 16',
  C:'M11 3Q4 -2 1 8Q-1 18 10 14',D:'M1 16L2 1Q16 2 10 12Q8 16 1 16',
  E:'M11 1L2 2L0 16L11 15M1 9L8 7',F:'M0 16L2 2L11 1M1 8L9 7',
  G:'M11 3Q3 -1 1 8Q0 21 10 13L11 8L6 8',H:'M2 1L0 16M11 0L10 15M1 8L10 7',
  I:'M8 1L5 16M2 2L11 0M0 16L10 15',J:'M12 1L7 1L6 12Q4 19 0 13',
  K:'M2 1L1 16M11 1L2 9L10 16',L:'M3 0L0 16L11 14',
  M:'M0 16L1 1L6 10L12 1L11 15',N:'M0 16L2 1L10 14L12 0',
  O:'M10 2Q3 -2 1 7Q-2 17 6 16Q12 15 11 5L10 2',P:'M1 16L3 1Q16 0 9 6Q7 9 2 9',
  Q:'M10 2Q3 -2 1 7Q-2 17 6 16Q12 15 11 5L10 2M7 12L13 17',R:'M1 16L2 2Q15 0 9 7L2 9L11 15',
  S:'M12 1Q0 1 2 7Q7 9 10 10Q12 15 0 16',T:'M0 2L12 0M7 2L5 16',
  U:'M2 1Q-2 16 4 16Q10 19 11 1',V:'M1 1L3 16L12 1',
  W:'M0 1L2 16L6 7L9 15L13 0',X:'M1 1L11 15M12 0L0 16',
  Y:'M1 1L5 9L12 0M5 9L4 16',Z:'M0 2L12 1L0 15L11 14',
}

const cellW=384,cellH=206
const columns=6, rows=4

function atlas(count: number, draw: (ctx: CanvasRenderingContext2D,index: number,rng: ()=>number)=>void) {
  return canvasTexture(cellW*columns,cellH*rows,ctx=>{
    for (let i=0;i<count;i++) {
      const rng=randomSeed(71029+i*9067)
      ctx.save()
      ctx.translate(i%columns*cellW,Math.floor(i/columns)*cellH)
      ctx.beginPath();ctx.rect(5,5,cellW-10,cellH-10);ctx.clip()
      ctx.translate(cellW/2,cellH/2)
      ctx.save()
      draw(ctx,i,rng)
      ctx.restore()
      ctx.globalCompositeOperation='destination-out'
      for (let dot=0;dot<780;dot++) {
        ctx.fillStyle=rng()>.80?'#000b':'#0004'
        ctx.fillRect((rng()-.5)*360,(rng()-.5)*175,.6+rng()*3.2,.6+rng()*2.2)
      }
      ctx.restore()
    }
  })
}

function stroke(ctx: CanvasRenderingContext2D,path:string) {
  ctx.stroke(new Path2D(path))
}

const emblems: Record<string,string> = {
  signal:'M-70 2H-48L-33 -36L-11 38L9 -28L23 10H70',
  lightning:'M13 -43L-33 10H-7L-17 42L34 -15H8Z',
  hazard:'M0 -46L54 38H-54ZM0 -19V14M0 25V29',
  cross:'M-12 -43H12V-15H43V11H12V44H-12V11H-43V-15H-12Z',
  circuit:'M-62 -25H-28L-9 -6H30L49 21H67M-61 24H-17L4 4H51',
  mouse:'M-33 -16C-84 -62 -99 14 -47 16C-43 50 42 53 48 16C98 12 82 -59 34 -16Q0 -32 -33 -16ZM-21 7L-10 18M-10 7L-21 18M13 7L24 18M24 7L13 18',
  coil:'M38 9C64 -38 -24 -54 -53 -13C-93 54 46 66 64 6C72 -31 17 -38 2 -12C-9 12 31 27 33 4',
  wave:'M-72 4C-53 4 -54 -24 -36 -24S-19 27 0 27S17 -18 36 -18S52 7 72 7',
  scratches:'M-29 -45L-49 36M4 -44L-15 44M39 -40L24 37',
  angle:'M-54 32L-27 -42H-5L-32 31ZM0 -42H29L54 32H31L20 3H4Z',
  grid:'M-56 -33H56V33H-56ZM-18 -33V33M18 -33V33M-56 0H56',
  ink:'M-55 27Q-20 -5 -8 -44Q3 -25 -4 -8L33 -35L14 0L43 35',
  steel:'M-42 -37H12V-4H42V37H-10V5H-42Z',
  bars:'M-61 -15H61M-61 15H61',
  stripes:'M-45 38L4 -39M-12 38L37 -39M21 38L70 -39',
  comet:'M-103 29C-60 -34 11 -52 63 -23M-82 32Q24 -22 88 8',
}

// Each technique occupies the same atlas cell, so changing lettering needn't
// add scene materials or draw calls. Keep the texture transparent between strokes.
function spray(ctx: CanvasRenderingContext2D, rng: ()=>number, paint: string, drips: boolean) {
  ctx.save()
  ctx.fillStyle=paint
  for (let i=0;i<130;i++) {
    ctx.globalAlpha=.12+.65*rng()
    const x=(rng()-.5)*341, y=(rng()-.5)*113
    const r=.4+Math.pow(rng(),4)*3
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill()
  }
  if (drips) for (let i=0;i<8;i++) {
    const x=(rng()-.5)*277, h=32+rng()*38
    ctx.globalAlpha=.42+rng()*.49
    ctx.fillRect(x,12,1+rng()*1.7,h-12)
    ctx.beginPath(); ctx.arc(x+1,h,1.9,0,Math.PI*2); ctx.fill()
  }
  ctx.restore()
}

function artistAtlas() {
  return atlas(artists.length,(ctx,index,rng)=>{
    const [artist,font,ink,outline,emblem]=artists[index]
    const scattered=['scratches','ink','splatter'].includes(emblem)
    const typographic=['steel','bars','stripes','signal','hazard','grid','circuit'].includes(emblem)
    const brush=['comet','disco','splatter'].includes(emblem)
    const stack=['lightning','record','stripes','ink','peppermint'].includes(emblem)
    const stencil=['steel','hazard','angle','grid'].includes(emblem)
    const chrome=['sun','wave','iris','mouse','bubble'].includes(emblem)
    const outlineOnly=['planet','signal','circuit','coil'].includes(emblem)
    ctx.rotate(index%5===0?-.10:(index%5-2)*.041)
    ctx.lineJoin=ctx.lineCap='round'
    if (chrome || brush || scattered || stack) spray(ctx,rng,ink,chrome || scattered)
    if (brush || scattered) {
      ctx.strokeStyle=outline
      ctx.lineWidth=17
      stroke(ctx,'M-151 25L-72 -31L-99 31L-32 -36L-45 33L42 -38L4 33L95 -29L58 34L149 -36L119 22')
      ctx.lineWidth=5
      ctx.strokeStyle=ink
      stroke(ctx,'M-128 67Q-39 42 150 45L119 60M-123 -40L-144 -72L-118 -59L-102 -83L-95 -60L-63 -73L-80 -43')
    }
    ctx.save()
    ctx.globalAlpha=typographic?.85:.69
    ctx.translate(stack?-96:typographic?0:(index%2?-77:78),stack?-16:typographic?-50:-29)
    ctx.scale(typographic?.53:1,typographic?.49:.84)
    ctx.strokeStyle=outline
    ctx.lineWidth=typographic?14:12
    if (emblems[emblem]) stroke(ctx,emblems[emblem])
    ctx.lineWidth=typographic?4.8:5.7
    ctx.strokeStyle=ink
    if (emblems[emblem]) stroke(ctx,emblems[emblem])
    else {
      const rings=emblem==='record'?4:emblem==='iris'?3:1
      for (let circle=0;circle<rings;circle++) {
        ctx.beginPath();ctx.ellipse(0,0,66-circle*12,43-circle*10,.15*circle,0,Math.PI*2);ctx.stroke()
      }
      if (emblem==='planet' || emblem==='disco') stroke(ctx,'M-86 7Q-54 -29 34 -12T83 10Q41 29 -41 19')
      if (emblem==='sun' || emblem==='peppermint') for (let j=0;j<12;j++) {
        const f=j*Math.PI/6
        ctx.beginPath();ctx.moveTo(Math.cos(f)*38,Math.sin(f)*29)
        ctx.lineTo(Math.cos(f+.13)*69,Math.sin(f+.13)*51);ctx.stroke()
      }
      if (emblem==='bubble' || emblem==='splatter') for (let j=0;j<20;j++) {
        ctx.beginPath();ctx.arc((rng()-.5)*165,(rng()-.5)*99,2+rng()*9,0,Math.PI*2);ctx.stroke()
      }
    }
    ctx.restore()
    const lines=stack && artist.includes(' ') ? [artist.slice(0,artist.lastIndexOf(' ')),artist.slice(artist.lastIndexOf(' ')+1)] : [artist]
    for (const [row,label] of lines.entries()) {
      ctx.save()
      const size=lines.length===2?68:brush?94:typographic?77:92
      ctx.font=`${brush?'italic ':''}900 ${size}px "${font}", ${stencil?'monospace':'sans-serif'}`
      ctx.textAlign='center';ctx.textBaseline='middle'
      const glyphs=Array.from(label,char=>({char,width:ctx.measureText(char).width}))
      const span=glyphs.reduce((sum,g)=>sum+g.width,0)
      ctx.translate(lines.length===2 ? (row?-8:19):0,lines.length===2 ? (row?30:-29):typographic?15:6)
      ctx.transform(1,0,brush?-.27:stack?-.18:chrome?-.11:0,1,0,0)
      ctx.scale(Math.min(1.38,(lines.length===2?272:310)/span),1)
      const gradient=ctx.createLinearGradient(0,-35,0,34)
      gradient.addColorStop(0,'#fff6d8');gradient.addColorStop(.45,ink)
      gradient.addColorStop(.51,outline);gradient.addColorStop(1,ink)
      let pen=-span/2
      const marks=glyphs.map(({char,width},j)=>{
        const x=pen+width*.5
        pen+=width
        return {char,x,y:scattered?Math.sin(j*2.7)*7:brush?Math.sin(j*.77)*6:chrome?Math.sin(j)*4:0,
          roll:scattered||brush||chrome?(rng()-.5)*(chrome?.16:.27):0}
      })
      // Separate passes give the whole word one connected silhouette.
      for (const pass of [0,1,2]) for (const {char,x,y,roll} of marks) {
        ctx.save()
        ctx.translate(x,y)
        ctx.rotate(roll)
        if (pass===0) {
          ctx.strokeStyle=chrome?'#ffe9b7':outlineOnly?'#1f192c':outline
          ctx.lineWidth=chrome?23:outlineOnly?15:13
          ctx.strokeText(char,4,5)
        } else if (pass===1) {
          ctx.strokeStyle=chrome?'#282337':outline
          ctx.lineWidth=chrome?17:8
          ctx.strokeText(char,0,0)
        } else if (outlineOnly) {
          ctx.strokeStyle=ink;ctx.lineWidth=3.6;ctx.strokeText(char,0,0)
        } else {
          ctx.fillStyle=chrome?gradient:ink
          ctx.fillText(char,0,0)
          if (chrome || brush) {
            ctx.strokeStyle='#fff7d9bb';ctx.lineWidth=1.6;ctx.strokeText(char,-1,-1)
          }
        }
        ctx.restore()
      }
      ctx.restore()
    }
    if (stencil) {
      ctx.save()
      ctx.globalCompositeOperation='destination-out'
      ctx.fillRect(-180,6,360,4)
      for (let x=-131;x<151;x+=46) ctx.fillRect(x,-35,2.4,94)
      ctx.restore()
      ctx.strokeStyle=ink;ctx.lineWidth=5
      stroke(ctx,'M-156 -52H-82M117 62H156V39M-152 34V62H-121')
    }
    if (emblem==='coil' || emblem==='bars' || emblem==='comet') {
      ctx.strokeStyle=ink;ctx.lineWidth=2.6
      stroke(ctx,'M-145 52Q-58 55 130 45')
    }
  })
}

function fragmentAtlas() {
  return atlas(fragments.length,(ctx,index,rng)=>{
    const phrase=fragments[index]
    const words=phrase.split(' ')
    const pivot=words.length>3?Math.ceil(words.length/2):words.join(' ').length>19?Math.ceil(words.length/2):words.length
    const lines=[words.slice(0,pivot).join(' '),words.slice(pivot).join(' ')].filter(Boolean)
    const color=['#ebd186','#a6ebdf','#f29593','#f4e3c9'][index%4]
    const style=index%4
    ctx.rotate((rng()-.56)*.22)
    ctx.lineCap=ctx.lineJoin='round'
    if (style===2) spray(ctx,rng,color,false)
    if (style===1 || style===3) {
      ctx.strokeStyle=color;ctx.lineWidth=style===3?4:2.5
      stroke(ctx,style===3?'M-141 59Q-81 40 127 48L85 59':'M-75 63Q44 48 137 50M-38 67L71 59')
    }
    for (const [line,text] of lines.entries()) {
      ctx.save()
      const spacing=13.8
      const scale=Math.min(3.2,331/(text.length*spacing))
      ctx.translate((line===0?-1:12)-text.length*spacing*scale/2,lines.length===1?-20:-41+line*55)
      ctx.scale(scale,lines.length===1 ? 3.8 : 3)
      for (const [j,char] of Array.from(text).entries()) {
        const shape=letters[char]
        if (!shape) continue
        ctx.save()
        ctx.translate(j*spacing+(rng()-.6)*2.1,(rng()-.51)*4)
        ctx.rotate((rng()-.5)*.24)
        ctx.transform(.90+rng()*.18,0,(style===1?-.41:style===3?.08:-.15)+rng()*.13,1,0,0)
        ctx.strokeStyle=color
        ctx.globalAlpha=.74+rng()*.19
        ctx.lineWidth=[1.15,1.75,2.28,1.36][style]+rng()*.65
        if (style===2) {
          ctx.strokeStyle='#321e43';ctx.lineWidth+=1.3;stroke(ctx,shape)
          ctx.strokeStyle=color;ctx.lineWidth-=1.3
        }
        stroke(ctx,shape)
        if ((j+index)%7===0) {
          ctx.globalAlpha=.38;ctx.lineWidth=.62
          stroke(ctx,'M1 14Q.7 16 1 22')
        }
        ctx.restore()
      }
      ctx.restore()
    }
  })
}

export function raveArtwork() {
  const logo=artistAtlas(), handwriting=fragmentAtlas()
  const cell=(index:number)=>({u:(index%columns+.008)/columns,v:(rows-1-Math.floor(index/columns)+.008)/rows,w:.984/columns,h:.984/rows})
  return {
    logo, handwriting,
    artistCell:(seed:number)=>cell(seed%artists.length),
    fragmentCell:(seed:number)=>cell(seed%fragments.length),
  }
}
