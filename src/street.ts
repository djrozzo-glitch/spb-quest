import * as T from 'three'
import area from './area.json'
import { canvasTexture, facade, randomSeed, type Style } from './facade'
import { buildingElevation } from './elevations'
import { modelFacade } from './model-facade'

type P = number[]
type Footprint = { rings: P[][]; bounds: number[] }
const box = new T.BoxGeometry(1,1,1)
const circle = new T.CylinderGeometry(1, 1, 1, 9)
const up = new T.Vector3(0,1,0)

function standard(color: string) {
  return new T.MeshStandardMaterial({ color, roughness: .87 })
}

function cube(parent:T.Object3D,material:T.Material,width:number,height:number,depth:number,x:number,y:number,z:number,angle=0) {
  const mesh=new T.Mesh(box,material)
  mesh.position.set(x,y,z)
  mesh.scale.set(width,height,depth)
  mesh.rotation.y=angle
  parent.add(mesh)
  return mesh
}

function rod(parent:T.Object3D,material:T.Material,a:T.Vector3,b:T.Vector3,radius:number) {
  const axis=b.clone().sub(a)
  const mesh=new T.Mesh(circle,material)
  mesh.position.copy(a).addScaledVector(axis,.5)
  mesh.quaternion.setFromUnitVectors(up,axis.clone().normalize())
  mesh.scale.set(radius,axis.length(),radius)
  parent.add(mesh)
}

function ringArea(ring:P[]) {
  return ring.slice(1).reduce((area,p,index)=>area+ring[index][0]*p[1]-p[0]*ring[index][1],0)/2
}

function simplify(ring:P[]) {
  const clean=ring.slice(0,-1)
  for(let index=clean.length-1;index>=0&&clean.length>3;index--){
    const a=clean[(index+clean.length-1)%clean.length],b=clean[index],c=clean[(index+1)%clean.length]
    const dx=c[0]-a[0], dz=c[1]-a[1],squared=dx*dx+dz*dz
    if(squared<.01)continue
    const t=((b[0]-a[0])*dx+(b[1]-a[1])*dz)/squared
    if(t>0&&t<1&&Math.hypot(a[0]+t*dx-b[0],a[1]+t*dz-b[1])<.17)clean.splice(index,1)
  }
  clean.push(clean[0])
  return clean
}

function contains(x:number,z:number,ring:P[]) {
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [xi,zi]=ring[i], [xj,zj]=ring[j]
    if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)inside=!inside
  }
  return inside
}

function carve(rings:P[][]) {
  const shape=new T.Shape()
  for(const [i,ring] of rings.entries()){
    const path=i===0?shape:new T.Path()
    for(const [j,[x,z]] of ring.entries()) j===0?path.moveTo(x,-z):path.lineTo(x,-z)
    if(i>0)shape.holes.push(path)
  }
  return shape
}

function buildingShell(rings:P[][], height:number, modeledEdges:[P,P][]) {
  const shell=new T.ExtrudeGeometry(carve(rings),{depth:height,bevelEnabled:false,curveSegments:1})
  shell.rotateX(-Math.PI/2)
  if(!modeledEdges.length)return shell

  // Remove the original flat side of each reconstructed wall so the openings can be recessed.
  const edges=modeledEdges.map(([from,to])=>{
    const length=Math.hypot(to[0]-from[0],to[1]-from[1])
    return {from,length,dx:(to[0]-from[0])/length,dz:(to[1]-from[1])/length}
  })
  const position=shell.getAttribute('position')
  const [caps,sides]=shell.groups
  const indices=Array.from({length:caps.count},(_,i)=>caps.start+i)
  for(let i=sides.start;i<sides.start+sides.count;i+=3){
    const x=(position.getX(i)+position.getX(i+1)+position.getX(i+2))/3
    const z=(position.getZ(i)+position.getZ(i+1)+position.getZ(i+2))/3
    const replaced=edges.some(({from,length,dx,dz})=>{
      const localX=x-from[0],localZ=z-from[1]
      const along=localX*dx+localZ*dz
      return along>0&&along<length&&Math.abs(localX*dz-localZ*dx)<.19
    })
    if(!replaced)indices.push(i,i+1,i+2)
  }
  shell.setIndex(indices)
  shell.clearGroups()
  shell.addGroup(0,caps.count,0)
  shell.addGroup(caps.count,indices.length-caps.count,1)
  return shell
}

function surface(kind:'asphalt'|'pavement'|'grass') {
  const texture=canvasTexture(512,512,ctx=>{
    const rand=randomSeed(44828)
    ctx.fillStyle={asphalt:'#6c6a65',pavement:'#8d8880',grass:'#646b46'}[kind]
    ctx.fillRect(0,0,512,512)
    for(let i=0;i<29500;i++){
      const white=rand()>.52
      ctx.fillStyle=white?'#eae6cd18':'#2b302e20'
      if(kind==='grass')ctx.fillStyle=white?'#9aa45765':'#28352260'
      const size=.5+rand()*3
      ctx.fillRect(rand()*512,rand()*512,size,size*.56)
    }
    if(kind!=='grass'){
      for(let i=0;i<28;i++){
        const x=rand()*512,y=rand()*512
        ctx.fillStyle=i%2===0?'#302d2a15':'#dad9bf19'
        ctx.beginPath();ctx.ellipse(x,y,8+rand()*39,4+rand()*12,rand()*3,0,Math.PI*2);ctx.fill()
      }
    }
    if(kind==='pavement'){
      ctx.strokeStyle='#423f3a49';ctx.lineWidth=1.25
      for(let y=0;y<512;y+=128){
        ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y)
        for(let x=(y%256)?64:0;x<512;x+=128){ctx.moveTo(x,y);ctx.lineTo(x,y+128)}
        ctx.stroke()
      }
    }
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  return new T.MeshStandardMaterial({ map:texture, roughness:kind==='asphalt'?.92:1, color:'#e3e0d2' })
}

const styles: Record<string,Style> = {
  'way/97190199':{stone:'#a79b83',trim:'#c9bb9c',base:'#89776c',gap:2.75,rusticated:true,ornate:true},
  'relation/5435162':{stone:'#baa382',trim:'#ded1b4',base:'#8b7d6a',gap:3.12,rusticated:true,arched:true,ornate:true},
  'way/219269478':{stone:'#a99f85',trim:'#c9bea3',base:'#857965',gap:2.92,rusticated:true,arched:true},
  'relation/2899420':{stone:'#b7a890',trim:'#d5c6ae',base:'#8d7569',gap:2.9,rusticated:true,ornate:true},
  'relation/1399848':{stone:'#b09a81',trim:'#c9b89c',base:'#776d5e',gap:3.34,rusticated:true,arched:true,ornate:true,tall:true},
  'relation/1399487':{stone:'#ac9982',trim:'#d0bda0',base:'#857664',gap:3.08,rusticated:true,ornate:true},
  'way/96731786':{stone:'#9e7565',trim:'#cebaa4',base:'#7f7568',gap:3.09,rusticated:true,ornate:true,tall:true},
  'relation/1386554':{stone:'#a89c88',trim:'#d5c5a7',base:'#7f7365',gap:3.21,ornate:true,tall:true},
}
const patterns: Style[]=[
  {stone:'#aa9d83',trim:'#c1b59c',base:'#777064',gap:3.05,rusticated:true},
  {stone:'#a79e8d',trim:'#c1bdac',base:'#797065',gap:2.9},
  {stone:'#b6ab94',trim:'#cfc4ae',base:'#80796b',gap:3.25},
  {stone:'#9f9e83',trim:'#bcbba4',base:'#756a60',gap:2.8,rusticated:true},
]

export function createStreet(){
  const scene=new T.Scene()
  scene.background=new T.Color('#bdc9c7')
  scene.fog=new T.FogExp2('#bfcbc7',.0048)
  scene.add(new T.HemisphereLight('#e7f0e9','#918677',2.03))
  const sunlight=new T.DirectionalLight('#fff1da',1.43)
  sunlight.position.set(72,94,-57)
  scene.add(sunlight)
  const sky=new T.Mesh(new T.SphereGeometry(330,28,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ top:{value:new T.Color('#9fb8c2')}, bottom:{value:new T.Color('#d4d8ce')} },
    vertexShader:`
      varying vec3 direction;
      void main(){direction=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform vec3 top;uniform vec3 bottom;varying vec3 direction;
      float n(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
        vec4 a=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5453);
        return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
      }
      void main(){
        vec3 d=normalize(direction);
        float height=clamp(d.y,0.,1.);
        vec2 p=d.xz*(2.9+height*4.5)+vec2(21.,3.);
        float weather=n(p)*.64+n(p*2.8)*.25+n(p*8.3)*.11;
        vec3 c=mix(bottom,top,pow(height,.49));
        c=mix(c,vec3(.77,.82,.80),smoothstep(.35,.77,weather)*.36);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.position.z=76
  sky.renderOrder=-10
  scene.add(sky)

  const footprint: Footprint[]=[]
  const roofs=standard('#545a58')
  const iron=standard('#343832')
  const ironTrim=standard('#594837')
  const warmStone=standard('#9a8371')
  const curb=standard('#93928a')
  const south=area.roads.find(r=>r.name==='Моховая улица'&&r.line[0][1]>0)!.line.slice().reverse()
  const north=area.roads.find(r=>r.name==='Моховая улица'&&r.line[0][1]===0)!.line
  const mainRoad=[...north.slice(1).reverse(),...south]
  const crossRoad=area.roads.find(r=>r.name==='улица Пестеля')!.line
  const asphalt=surface('asphalt'), paved=surface('pavement'), grass=surface('grass')

  function mainX(z:number) {
    for(let i=1;i<mainRoad.length;i++){
      const prev=mainRoad[i-1],next=mainRoad[i]
      if(z<=next[1]) return T.MathUtils.lerp(prev[0],next[0],(z-prev[1])/(next[1]-prev[1]))
    }
    return mainRoad.at(-1)![0]
  }
  function crossZ(x:number) {
    for(let i=1;i<crossRoad.length;i++){
      const prev=crossRoad[i-1],next=crossRoad[i]
      if(x<=next[0])return T.MathUtils.lerp(prev[1],next[1],(x-prev[0])/(next[0]-prev[0]))
    }
    return crossRoad.at(-1)![1]
  }

  function ribbon(points:P[], material:T.Material, half:number,y:number,offset=0,frequency=.13){
    const positions:number[]=[], uv:number[]=[],index:number[]=[]
    for(let i=0;i<points.length;i++){
      const curr=points[i], prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)]
      const d=new T.Vector2(next[0]-prev[0],next[1]-prev[1]).normalize()
      for(const sign of [-1,1]){
        const x=curr[0]-d.y*(offset+half*sign),z=curr[1]+d.x*(offset+half*sign)
        positions.push(x,y,z); uv.push(x*frequency,z*frequency)
      }
      if(i>0){const a=i*2;index.push(a-2,a-1,a,a-1,a+1,a)}
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,material)
    scene.add(mesh)
  }
  const ground=new T.PlaneGeometry(285,360)
  const uv=ground.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*38,uv.getY(i)*50)
  const base=new T.Mesh(ground,paved)
  base.rotation.x=-Math.PI/2
  base.position.set(0,.11,64)
  scene.add(base)
  // Slightly raised pavement remains below the asphalt ribbon while the curb provides the lip.
  const mainNear=mainRoad.filter(p=>p[1]>-110&&p[1]<260)
  ribbon(mainNear,asphalt,4.38,.128)
  ribbon(crossRoad,asphalt,5.3,.123)
  for(const [start,end] of [[-85,-8],[8,185]]){
    const line=Array.from({length:Math.ceil((end-start)/3)+1},(_,i)=>{
      const z=Math.min(end,start+i*3)
      return [mainX(z),z]
    })
    for(const side of [-1,1]) ribbon(line,curb,.13,.156,side*4.49,.16)
  }
  for(const [start,end] of [[51,70],[74,100],[107,124],[132,148]]){
    const line=Array.from({length:10},(_,i)=>{
      const z=T.MathUtils.lerp(start,end,i/9)
      return [mainX(z),z]
    })
    ribbon(line,grass,.72,.153,-5.35,.31)
  }

  // OSM footprints anchor the walls. Drawings and photographs provide the facade elevations.
  for(const [index,building] of area.buildings.entries()){
    const rings=building.rings
    const main=simplify(rings[0])
    const xs=main.map(p=>p[0]),zs=main.map(p=>p[1])
    footprint.push({rings,bounds:[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)]})
    const individual=styles[building.id]
    const style=individual || patterns[index%patterns.length]
    const elevations=main.map((_,edge)=>buildingElevation(building.id,edge))
    const reference=elevations.find(elevation=>elevation!==undefined)
    const height=reference?.height??(building.levels*(building.levels>5?3.34:3.55)+.8)
    const modeledEdges:[P,P][]=[]
    for(let n=1;n<main.length;n++)if(elevations[n])modeledEdges.push([main[n-1],main[n]])
    const wall=standard(reference?.palette.wall??style.stone)
    const shell=new T.Mesh(buildingShell(rings,height,modeledEdges),[roofs,wall])
    shell.position.y=.08
    scene.add(shell)
    const leftOut=ringArea(main)<0
    const trim=standard(style.trim)
    const baseStone=standard(style.base)
    for(let n=1;n<main.length;n++){
      const from=main[n-1],to=main[n]
      const dx=to[0]-from[0],dz=to[1]-from[1],len=Math.hypot(dx,dz)
      if(len<1.2)continue
      const facing=leftOut?1:-1
      const nx=-dz/len*facing,nz=dx/len*facing
      const x=(from[0]+to[0])/2,z=(from[1]+to[1])/2
      const angle=Math.atan2(-dz,dx)+(leftOut?0:Math.PI)
      const elevation=elevations[n]
      if(elevation){
        const model=modelFacade(len,elevation)
        model.position.set(x,.08,z)
        model.rotation.y=angle
        scene.add(model)
        continue
      }
      const front=Math.abs(x)<22 && Math.sign(nx)===Math.sign(mainX(z)-x) && Math.abs(nx)>.34
      const corner=Math.abs(z)<20&&Math.abs(x)<87&&Math.sign(nz)===-Math.sign(z)&&Math.abs(nz)>.55
      const innerGarden=z>110 && z<159 && x>-94 && x<-17 && ((nx>.18)||Math.abs(nz)>.48)
      const middle=Math.abs(x)<27 && z>137 && z<201 && Math.abs(nx)>.5
      if(!(front||corner||innerGarden||middle))continue
      const entrance=(front||corner)&&len>11
      const finish=innerGarden&&individual ? {...style,ornate:true,arched:true} : style
      const board=facade(finish,len,height,building.levels,index*36+n+311,entrance)
      const face=new T.Mesh(new T.PlaneGeometry(len,height),new T.MeshStandardMaterial({map:board,roughness:.94}))
      face.position.set(x+nx*.016,height/2+.081,z+nz*.016)
      face.rotation.y=angle
      scene.add(face)
      cube(scene,trim,len,.18,.25,x+nx*.074,height-.27,z+nz*.074,angle)
      cube(scene,roofs,len,.11,.32,x+nx*.09,height-.15,z+nz*.09,angle)
      cube(scene,baseStone,len,.11,.12,x+nx*.06,.74,z+nz*.06,angle)
      if(individual&&height>12){
        const ledge=(height-1.1)/building.levels
        cube(scene,trim,len,.095,.19,x+nx*.061,ledge+.12,z+nz*.061,angle)
      }
    }
  }

  // The fence line follows mapped endpoints. Gate proportions and scrollwork follow dated photographs.
  const fenceX=(z:number)=>-15.35-(z-118.19)*.035
  const garden=new T.Mesh(new T.PlaneGeometry(49,31),grass)
  garden.position.set(-40.5,.142,133.9)
  garden.rotation.x=-Math.PI/2
  scene.add(garden)
  const pathMat=standard('#8f8a7c')
  cube(scene,pathMat,37,.027,5.6,-33.9,.146,129.92)
  function scroll(points:T.Vector3[],material:T.Material,radius:number) {
    const curve=new T.CatmullRomCurve3(points)
    const mesh=new T.Mesh(new T.TubeGeometry(curve,Math.max(18,points.length*2),radius,6,false),material)
    scene.add(mesh)
  }
  function fenceBar(z:number,y0:number,y1:number,radius=.021) {
    const x=fenceX(z)
    rod(scene,iron,new T.Vector3(x,y0,z),new T.Vector3(x,y1,z),radius)
  }
  function fenceRail(z0:number,z1:number,y:(t:number)=>number,radius=.035){
    const pts=Array.from({length:13},(_,i)=>{
      const t=i/12,z=T.MathUtils.lerp(z0,z1,t)
      return new T.Vector3(fenceX(z),y(t),z)
    })
    scroll(pts,iron,radius)
  }
  function volute(z:number,y:number,r:number,side:number){
    const points:T.Vector3[]=[]
    for(let i=0;i<21;i++){
      const t=i/20,a=t*Math.PI*2.04
      const k=r*(.35+.65*(1-t))
      const pz=z+Math.cos(a)*k*side
      points.push(new T.Vector3(fenceX(pz)+.008,y+Math.sin(a)*k,pz))
    }
    scroll(points,iron,.017)
  }
  function pier(z:number,gate:boolean){
    const x=fenceX(z),height=gate?3.32:2.56,width=gate?.93:.46
    cube(scene,warmStone,width+.22,.28,width+.32,x,.25,z)
    cube(scene,gate?warmStone:ironTrim,width,height-.37,width,x,height/2,z)
    if(gate){
      cube(scene,warmStone,width+.16,.13,width+.18,x,height-.23,z)
      cube(scene,warmStone,width+.26,.16,width+.24,x,height-.09,z)
      const glass=standard('#b8ac88')
      rod(scene,iron,new T.Vector3(x,height,z),new T.Vector3(x,height+.43,z),.058)
      const bulb=new T.Mesh(new T.SphereGeometry(.205,10,9),glass)
      bulb.position.set(x,height+.64,z); bulb.scale.y=1.25; scene.add(bulb)
      rod(scene,iron,new T.Vector3(x,height+.79,z),new T.Vector3(x,height+1.03,z),.045)
      for(const zz of [-1,1]){
        const d=z+zz*.20
        scroll([new T.Vector3(x,height+.28,d),new T.Vector3(x,height+.57,z+zz*.29),
          new T.Vector3(x,height+.91,z+zz*.16),new T.Vector3(x,height+.93,z+zz*.03)],iron,.018)
      }
    } else cube(scene,iron,width+.12,.13,width+.16,x,height-.084,z)
  }
  const start=118.19,end=149.89,gateStart=126.5,gateEnd=132.95
  const straightPanels=[[start,122.94],[122.94,gateStart],[gateEnd,137.07],[137.07,141.34],[141.34,145.61],[145.61,end]]
  const topBase=2.59
  for(const [a,b] of straightPanels) {
    const length=b-a
    const x=(fenceX(a)+fenceX(b))/2,z=(a+b)/2
    cube(scene,warmStone,.43,.58,length,x,.36,z,.035)
    for(const y of [.67,1.13,2.15,2.45]) fenceRail(a,b,()=>y,y===.67?.032:.022)
    for(let f=.15;f<length-.05;f+=.24)fenceBar(a+f,.63,2.58,.018)
    for(let f=.52;f<length-.29;f+=.70){
      volute(a+f-.075,.96,.14,-1)
      volute(a+f+.09,.96,.14,1)
      volute(a+f+.09,1.66,.27,-1)
      volute(a+f+.19,2.30,.13,1)
    }
    if(a!==gateEnd)pier(a,a===gateStart)
  }
  pier(end,false);pier(gateStart,true);pier(gateEnd,true)
  const arch=(t:number)=>topBase+1.07*Math.sin(Math.PI*t)**.76
  fenceRail(gateStart,gateEnd,arch,.046)
  fenceRail(gateStart,gateEnd,t=>arch(t)-.19,.026)
  for(const y of [.28,.67,1.23,1.62]) fenceRail(gateStart,gateEnd,()=>y,.024)
  for(let z=gateStart+.26;z<gateEnd-.18;z+=.22){
    const t=(z-gateStart)/(gateEnd-gateStart)
    fenceBar(z,.27,arch(t)-.038,.018)
  }
  for(let z=gateStart+.51;z<gateEnd-.25;z+=.62){
    volute(z,1.07,.26,1);volute(z,1.66,.245,-1)
  }
  fenceBar((gateStart+gateEnd)/2,.17,arch(.5),.042)
  volute((gateStart+gateEnd)/2,3.82,.19,1)
  volute((gateStart+gateEnd)/2-.02,3.82,.19,-1)

  function castShade(x:number,z:number,sx:number,sz:number,strength=.25){
    const texture=canvasTexture(64,64,ctx=>{
      const fade=ctx.createRadialGradient(32,32,1,32,32,31)
      fade.addColorStop(0,'rgba(27,36,29,'+strength+')')
      fade.addColorStop(1,'rgba(27,36,29,0)')
      ctx.fillStyle=fade;ctx.fillRect(0,0,64,64)
    })
    const mesh=new T.Mesh(new T.PlaneGeometry(sx,sz),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
    mesh.rotation.x=-Math.PI/2
    mesh.position.set(x,.173,z)
    scene.add(mesh)
  }
  const bark=standard('#695f40')
  const leafTexture=canvasTexture(32,32,ctx=>{
    ctx.fillStyle='#ffffff'
    ctx.beginPath()
    ctx.ellipse(16,16,13,9,.55,0,Math.PI*2)
    ctx.fill()
  })
  for(const [index,[x,z,height]] of [[-19.5,121.4,9.8],[-20.7,140.0,10.9],[-27.3,134.2,11.1],[-31.6,121.1,8.8],[-39.4,140.6,8.7]].entries()){
    const rand=randomSeed(1550+index*35)
    const tip=new T.Vector3(x+.68,height*.89,z+.25)
    rod(scene,bark,new T.Vector3(x,0,z),tip,height*.029)
    const xyz:number[]=[], colors:number[]=[]
    const palette=['#68734c','#778158','#85936a','#596344','#6e7552'].map(c=>new T.Color(c))
    for(let branch=0;branch<8;branch++){
      const angle=branch/8*Math.PI*2+.29+rand()*.36,r=1.68+rand()*2.0
      const center=new T.Vector3(x+Math.cos(angle)*r,height*(.71+rand()*.22),z+Math.sin(angle)*r)
      rod(scene,bark,new T.Vector3(x,height*(.45+rand()*.22),z),center,.061)
      for(let dot=0;dot<270;dot++){
        const a=rand()*Math.PI*2, f=rand()*.95+.05, level=rand()*2-1
        const ring=Math.sqrt(1-level*level)*Math.cbrt(f)
        xyz.push(center.x+Math.cos(a)*ring*2.05,center.y+level*1.9,center.z+Math.sin(a)*ring*2.45)
        const pigment=palette[Math.floor(rand()*palette.length)]
        colors.push(pigment.r,pigment.g,pigment.b)
      }
    }
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    scene.add(new T.Points(shape,new T.PointsMaterial({
      size:.39, map:leafTexture, alphaTest:.46, vertexColors:true, sizeAttenuation:true,
    })))
    castShade(x+1.5,z+1.4,9.2,10,.22)
  }
  for(const z of [-38,32,75,112,154,192]){
    const center=mainX(z)
    scroll([
      new T.Vector3(center-12.5,12.5,z),new T.Vector3(center-5,9.2,z),
      new T.Vector3(center,8.66,z),new T.Vector3(center+5,9.1,z),new T.Vector3(center+11,11.8,z),
    ],iron,.014)
    cube(scene,iron,.55,.10,.36,center,8.61,z)
  }

  const numberMat=new T.MeshStandardMaterial({map:canvasTexture(256,104,ctx=>{
    ctx.fillStyle='#234b51';ctx.fillRect(0,0,256,104);ctx.strokeStyle='#d8e0ca';ctx.lineWidth=4
    ctx.strokeRect(9,9,238,86);ctx.font='bold 56px Georgia';ctx.fillStyle='#e5e6d5'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('27–29',128,55)
  }),roughness:.78})
  const addressPlate=new T.Mesh(new T.PlaneGeometry(.64,.26),numberMat)
  addressPlate.position.set(fenceX(gateEnd)+.474,2.72,gateEnd)
  addressPlate.rotation.y=Math.PI/2
  scene.add(addressPlate)

  return {
    scene,
    gateCenter: new T.Vector3(fenceX((gateStart+gateEnd)/2),1.8,(gateStart+gateEnd)/2),
    gateFrame: [gateStart-.58,gateEnd+.58].flatMap(z=>[.15,4.37].map(y=>new T.Vector3(fenceX(z),y,z))),
    floor(x:number,z:number) {
      return Math.abs(x-mainX(z))<4.4||Math.abs(z-crossZ(x))<5.2?.128:.145
    },
    isBlocked(x:number,z:number) {
      if(z<-69||z>184||(Math.abs(z-crossZ(x))>9&&Math.abs(x-mainX(z))>18)||Math.abs(x)>61)return true
      if(z>118&&z<151&&x<fenceX(z)+.49)return true
      for(const zone of footprint){
        const [left,right,front,back]=zone.bounds
        if(x<left-.22||x>right+.22||z<front-.22||z>back+.22)continue
        for(const [px,pz] of [[x+.20,z],[x-.20,z],[x,z+.20],[x,z-.20]]){
          if(contains(px,pz,zone.rings[0])&&!zone.rings.slice(1).some(r=>contains(px,pz,r)))return true
        }
      }
      return false
    },
  }
}
