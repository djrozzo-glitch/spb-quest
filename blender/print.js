// Original painted surfaces. All dimensions in the floor designs are in metres.
import { randomSeed } from '../src/facade'

const pigments = [
  ['#18565d','#f16430','#ffeac1','ЕСЕНИНА','BREAKS'],
  ['#333c60','#d65765','#f3d37e','ШКОЛА','HOUSE'],
  ['#254949','#bfcd49','#fff1c8','ХУДОЖНИКОВ','TECHNO'],
]
export async function printKit(spots) {
  const rand=randomSeed(200708)
  function sheet(w,h) {
    const canvas=document.createElement('canvas')
    canvas.width=w; canvas.height=h
    return canvas.getContext('2d',{willReadFrequently:true})
  }
  function ink(c,label,x,y,size,color,limit) {
    c.fillStyle=color
    c.font='900 '+size+'px "Arial Black", Arial, sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillText(label,x,y,limit)
  }
  function exportMap(c,id,noise=14,quality=.8) {
    const {width:w,height:h}=c.canvas
    const px=c.getImageData(0,0,w,h)
    for(let i=0;i<px.data.length;i+=4){
      const f=(rand()+rand()-1)*noise
      for(let j=0;j<3;j++) px.data[i+j]+=f
    }
    c.putImageData(px,0,0)
    return sendData(id+'.jpg',c.canvas.toDataURL('image/jpeg',quality).split(',')[1])
  }
  function stripe(c,pts,color,width){
    c.beginPath()
    for(const [x,y] of pts) c.lineTo(x,y)
    c.lineWidth=width; c.strokeStyle=color; c.stroke()
  }
  for(const [i,spot] of spots.entries()){
    const [deep,accent,paper,street,genre]=pigments[i]
    const [l,n,r,s]=spot.area,w=r-l,h=s-n
    const c=sheet(i===1?1536:2304,768)
    c.scale(c.canvas.width/w,c.canvas.height/h)
    c.fillStyle=['#a6a399','#a09e97','#a7a69d'][i]
    c.fillRect(0,0,w,h)
    const floor=c.getImageData(0,0,c.canvas.width,c.canvas.height)
    const [x,y]=[spot.at[0]-l,spot.at[1]-n]
    const circle=(cx,cy,r,color,line=0)=>{
      c.beginPath();c.arc(cx,cy,r,0,2*Math.PI)
      if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke()}
      else {c.fillStyle=color;c.fill()}
    }
    c.globalAlpha=.89
    c.fillStyle=deep
    c.fillRect(0,h-1.42,w,1.42)
    c.fillRect(0,0,w,.54)
    c.fillRect(0,0,.4,h)
    c.fillRect(w-.4,0,.4,h)
    circle(x,y,3.38,deep)
    circle(x,y,3.12,paper,.042)
    circle(x,y,2.77,paper,.08)
    for(let a=1.75;a<2.74;a+=.145) circle(x,y,a,paper,.017)
    circle(x,y,1.49,accent)
    circle(x,y,.44,deep)
    circle(x,y,.27,paper)
    for(const sign of [-1,1]){
      const lead=y+sign*1.95
      stripe(c,[[x+2.6,lead],[w,lead]],deep,.11)
      stripe(c,[[x+2.6,lead+.13],[w,lead+.13]],paper,.035)
    }
    for(let q=x+1.88;q<spot.banks[0].x-l-.64;q+=.94) {
      stripe(c,[[q,y-.72],[q+.47,y],[q,y+.72]],q<x+3?paper:deep,.17)
    }
    const rail=spot.rails[0]
    const rx=rail.x-l,ry=rail.z-n
    c.lineCap='round'
    stripe(c,[[rx-.62,ry],[rx+rail.length+.62,ry]],deep,1.65)
    stripe(c,[[rx-.62,ry],[rx+rail.length+.62,ry]],accent,1.44)
    for(const step of [-2.5,-1.7,-1,rail.length+.9,rail.length+1.7,rail.length+2.5]){
      stripe(c,[[rx+step-.15,ry],[rx+step+.15,ry]],deep,.1)
    }
    c.save()
    c.translate(x+.6,h-3.78)
    c.rotate(-Math.PI/2)
    ink(c,'0'+(i+1),0,0,2.13,deep,3.3)
    c.restore()
    for(let a=.8;a<w-.6;a+=.24) {
      if((a<6||a>w-6)) stripe(c,[[a,.1],[a+.15,.4]],paper,.069)
    }
    for(let a=1;a<w-1;a+=9) ink(c,street,a+3.4,h-.71,.95,paper,6.6)
    for(let j=0;j<2;j++){
      c.strokeStyle=paper; c.lineWidth=.046
      c.strokeRect(.57+j*.11,.67+j*.11,w-1.14-j*.22,h-2.27-j*.22)
    }
    c.globalAlpha=1
    // Broken paint, expansion cuts, repairs, wheel burnishing and fine grit.
    const pix=c.getImageData(0,0,c.canvas.width,c.canvas.height)
    for(let k=0;k<pix.data.length;k+=4){
      if(rand()<.09) for(let j=0;j<3;j++) pix.data[k+j]=floor.data[k+j]
    }
    c.putImageData(pix,0,0)
    for(let a=0;a<w;a+=3.8) for(let b=0;b<h;b+=3.15) {
      c.fillStyle=rand()<.52?'#2923170b':'#fbeedb10'
      c.fillRect(a,b,3.8,3.15)
      stripe(c,[[a+3.8,b],[a,b],[a,b+3.15]],'#362e2790',.024)
      stripe(c,[[a+3.8,b+.027],[a+.027,b+.027],[a+.027,b+3.15]],'#eee6d478',.017)
      if(rand()>.74) {
        const pts=[[a,b+rand()*2]]
        for(let k=0;k<23;k++){
          const [sx,sy]=pts.at(-1)
          pts.push([sx+rand()*.12,sy+(rand()-.44)*.17])
        }
        stripe(c,pts,'#28242173',.014)
      }
    }
    for(let q=0;q<210;q++){
      const ax=rand()*w,ay=rand()*h
      const t=rand()-.5
      for(let d=0;d<2;d++) stripe(c,[[ax,ay+d*.14],[ax+.17+rand()*1.35,ay+t+d*.14]],'#241f1a13',.026)
    }
    for(let k=0;k<800;k++){
      const a=rand()*w,b=rand()*h,rad=rand()*.76+.15
      const g=c.createRadialGradient(a,b,0,a,b,rad)
      g.addColorStop(0,rand()<.6?'#35271216':'#ffffef17');g.addColorStop(1,'#59462c00')
      c.fillStyle=g;c.fillRect(a-rad,b-rad,rad*2,rad*2)
    }
    await exportMap(c,900+i,22,.77)
    const f=sheet(512,1024)
    f.fillStyle=deep; f.fillRect(0,0,512,1024)
    f.fillStyle=accent
    f.beginPath(); f.arc(440,455,340,0,Math.PI*2);f.fill()
    for(let a=87;a<340;a+=17){
      f.beginPath();f.arc(440,455,a,0,Math.PI*2);f.strokeStyle=paper;f.lineWidth=a%4?3:9;f.stroke()
    }
    f.fillStyle=deep; f.fillRect(0,565,512,380)
    ink(f,'0'+(i+1),255,295,390,paper,452)
    ink(f,'СЕВЕРНЫЙ',256,630,74,paper,460)
    ink(f,'КОНТУР',251,736,107,paper,464)
    ink(f,genre+'  /  07',256,866,68,accent,448)
    for(let a=0;a<512;a+=54)stripe(f,[[a-54,1024],[a+20,946]],accent,29)
    await exportMap(f,910+i)
  }
  const marquee=sheet(1536,256)
  marquee.fillStyle='#132d41';marquee.fillRect(0,0,1536,256)
  for(const [j,color] of ['#e64032','#ff8638','#ffc553'].entries()) {
    for(const x of [0,1270]) {
      stripe(marquee,[[x-90,60+j*65],[x+192,60+j*65],[x+273,-24+j*65]],color,48)
    }
  }
  marquee.fillStyle='#173044'; marquee.fillRect(220,0,1090,256)
  ink(marquee,'ВИДЕОПРОКАТ',776,139,160,'#c14722',1050)
  ink(marquee,'ВИДЕОПРОКАТ',768,127,160,'#fff2bb',1050)
  await exportMap(marquee,930)
  const poster=sheet(768,1024)
  poster.fillStyle='#ffc751';poster.fillRect(0,0,768,1024)
  poster.fillStyle='#e4472f'
  poster.beginPath(); poster.arc(380,420,310,0,Math.PI*2); poster.fill()
  for(let j=0;j<20;j++){
    const y=rand()*260+390
    poster.fillStyle=j%3?'#1a2636':'#334a50'
    poster.fillRect(j*40,y,45,710-y)
    for(let k=y+15;k<700;k+=20) if(rand()<.7){
      poster.fillStyle='#e69e4e';poster.fillRect(j*40+7,k,8,6)
    }
  }
  ink(poster,'НОВОЕ КИНО',384,65,57,'#172e38',693)
  poster.save()
  poster.translate(350,414);poster.rotate(-.16)
  ink(poster,'НОЧНАЯ',13,-83,147,'#192a39',613)
  ink(poster,'ЛИНИЯ',6,49,169,'#fff7c0',640)
  poster.restore()
  poster.fillStyle='#122531';poster.fillRect(0,695,768,329)
  ink(poster,'VHS   +   DVD',384,793,80,'#fecd59',670)
  ink(poster,'ПРОКАТ  •  30 ₽',384,916,70,'#fff2bb',664)
  await exportMap(poster,931)
  const rack=sheet(1024,512)
  rack.fillStyle='#152833';rack.fillRect(0,0,1024,512)
  const sleeves=['#b44938','#38466b','#c4b995','#54808a','#dcc65c','#292e37','#2d5366']
  for(let i=0;i<5;i++){
    for(let j=0;j<46;j++){
      const x=j*22.3,y=i*102
      rack.fillStyle=sleeves[Math.floor(rand()*sleeves.length)];rack.fillRect(x,y+5,20,90)
      rack.fillStyle=rand()<.6?'#ebd6ae':'#232133'
      rack.fillRect(x+4,y+11,12,10)
      rack.fillRect(x+6,y+32,7,28+rand()*20)
      rack.fillRect(x+4,y+80,12,8)
    }
    rack.fillStyle='#a48d74';rack.fillRect(0,i*102+95,1024,5)
  }
  const glass=rack.createLinearGradient(10,50,536,800)
  glass.addColorStop(0,'#1c344786');glass.addColorStop(.59,'#5f859190');glass.addColorStop(1,'#111926cb')
  rack.fillStyle=glass;rack.fillRect(0,0,1024,512)
  await exportMap(rack,932)
  const ply=sheet(1024,512)
  ply.fillStyle='#bd804a';ply.fillRect(0,0,1024,512)
  for(let i=0;i<3600;i++){
    const x=rand()*1024,y=rand()*512
    stripe(ply,[[x,y],[x+65,y+rand()],[x+30+rand()*340,y]],i%2?'#50230419':'#fbe2ab28',rand()*2.2)
  }
  for(let y=0;y<512;y+=128){
    ply.fillStyle=y%256?'#ffedb118':'#6732101b'
    ply.fillRect(0,y,1024,128)
    stripe(ply,[[0,y],[1024,y]],'#190e0abb',3)
    for(let x=14;x<1024;x+=84) for(const dy of [10,118]){
      ply.fillStyle='#301b14b8';ply.beginPath();ply.arc(x,y+dy,2.55,0,Math.PI*2);ply.fill()
    }
  }
  for(let k=0;k<200;k++){
    const x=rand()*900,y=rand()*512
    stripe(ply,[[x,y],[x+rand()*140,y+rand()*13]],'#35251931',2)
  }
  await exportMap(ply,920,17)
  const tag=sheet(1024,256)
  tag.fillStyle='#193334';tag.fillRect(0,0,1024,256)
  for(let j=0;j<144;j++){
    const x=rand()*1024,t=rand()*120
    stripe(tag,[[x,256],[x+150,256-t]],j%2?'#25afae7d':'#111f28b0',6)
  }
  tag.save();tag.transform(1,-.04,-.23,1,25,11)
  for(const [dx,dy,col] of [[11,19,'#ff6327'],[5,8,'#121b27'],[0,0,'#ffedb6']]) ink(tag,'КОНТУР',504+dx,132+dy,211,col,932)
  tag.restore()
  await exportMap(tag,921,24)
}
