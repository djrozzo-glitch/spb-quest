import * as T from 'three'
import { printKit } from './print'
import { buildWorld } from '../src/sikeyrosa/world'
import { makeMeshyRider, fitMeshyDeck, loadMeshyRider, loadMeshyDeck } from '../src/sikeyrosa/skate-meshy'
import { skateSpots, streetBanks, startSkate } from '../src/sikeyrosa/skate'
import { stages, district } from '../src/sikeyrosa/district'
import { tales, straySpirits } from '../src/sikeyrosa/folklore'

export async function capture(){
  // Wait for the last asynchronous redraw of every game atlas.
  const loading=[]
  const ImageClass=window.Image
  window.Image=class extends ImageClass {
    constructor(...args) {
      super(...args)
      loading.push(new Promise((done,fail)=>{
        this.addEventListener('load',done)
        this.addEventListener('error',()=>fail(Error('Atlas not loaded')))
      }))
    }
  }
  const world=buildWorld(true)
  world.setSkating(true)
  world.update({x:552,z:-94},1)
  await Promise.all(loading)
  await new Promise(resolve=>requestAnimationFrame(resolve))
  const {scene}=world
  const figures=[...tales.map(t=>t.figure),...straySpirits]
  const sprites=scene.children.filter(m=>m.isSprite).slice(-figures.length)
  sprites.forEach((s,i)=>{
    const f=figures[i]
    s.name='Spirit '+f.kind
    s.position.set(f.at[0],0,f.at[1])
    s.scale.setScalar(f.height)
    s.material.opacity=.85
    const shadow=scene.children[scene.children.indexOf(s)+1]
    shadow.position.set(f.at[0],.09,f.at[1])
    shadow.name=s.name+' shadow'
  })
  const [actor,deck]=await Promise.all([loadMeshyRider(),loadMeshyDeck()])
  const {mount,pose}=makeMeshyRider(actor)
  const {alignment,standingHeight}=fitMeshyDeck(deck.scene)
  const board=startSkate()
  const rider=new T.Group()
  rider.add(alignment,mount)
  rider.position.set(board.x,.05,board.z)
  rider.rotation.y=board.yaw
  mount.position.y=standingHeight
  scene.add(rider)
  pose(board,.12)
  scene.updateMatrixWorld(true)
  rider.traverse(o=>{
    if(!o.isMesh) return
    o.name=o.isSkinnedMesh?'Stance':'Deck'
    const g=o.geometry, v=new T.Vector3(), a=g.attributes.position
    if(o.isSkinnedMesh) {
      const points=[]
      for(let i=0;i<a.count;i++) points.push(...o.getVertexPosition(i,v).toArray())
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    }
    const uv=g.attributes.uv
    if(uv) {
      const values=[]
      for(let i=0;i<uv.count;i++) values.push(uv.getX(i),uv.getY(i))
      g.setAttribute('uv',new T.Float32BufferAttribute(values,2))
    }
  })
  const files=[], materials=[], geometries=[], objects=[], buffers=[]
  const maps=new Map(), mats=new Map(), geos=new Map()
  let offset=0
  function buffer(a){
    if(!a) return null
    const start=offset
    buffers.push(a)
    offset+=a.byteLength
    return [start,a.length]
  }
  function geometry(g) {
    if(!geos.has(g)){
      const {position,uv,color}=g.attributes
      geos.set(g,geometries.length)
      geometries.push({position:buffer(position.array),uv:buffer(uv?.array),color:buffer(color?.array),
        index:g.index?buffer(new Uint32Array(g.index.array)):null})
    }
    return geos.get(g)
  }
  function material(m) {
    if(!mats.has(m)){
      const map=m.map
      if(map && !maps.has(map.image)){
        const source=map.image
        const canvas=document.createElement('canvas')
        canvas.width=source.width; canvas.height=source.height
        canvas.getContext('2d').drawImage(source,0,0)
        const alpha=m.transparent || m.alphaTest>0
        maps.set(source,files.length)
        files.push({file:files.length+(alpha?'.webp':'.jpg'),content:canvas.toDataURL(alpha?'image/webp':'image/jpeg',alpha ? .94 : .89).split(',')[1]})
      }
      mats.set(m,materials.length)
      map?.updateMatrix()
      materials.push({name:m.name, rgb:m.color?.toArray()??[.025,.105,.14], opacity:m.transparent?m.opacity:1,
        rough:m.roughness??.76,metal:m.metalness??0, alpha:!!(m.alphaTest||m.transparent), colors:m.vertexColors,
        map:map?files[maps.get(map.image)].file:null, matrix:map?.matrix.toArray(), flip:map?.flipY})
    }
    return mats.get(m)
  }
  const plane=new T.PlaneGeometry(1,1)
  function visit(o,group,house){
    group=o.name||group
    house=o.userData.osm||house
    if((o.isMesh||o.isSprite) && o.name!=='Atmosphere and moving clouds'){
      if(Array.isArray(o.material)) {
        const g=o.geometry
        for(const {start,count,materialIndex} of g.groups){
          const sub=g.clone()
          sub.setIndex(g.index?Array.from(g.index.array.slice(start,start+count)):Array.from({length:count},(_,i)=>start+i))
          const mesh=new T.Mesh(sub,o.material[materialIndex])
          mesh.matrixWorld.copy(o.matrixWorld)
          visit(mesh,group,house)
        }
        return
      }
      const matrix=o.matrixWorld.clone()
      if(o.isSprite) matrix.multiply(new T.Matrix4().makeTranslation(.5-o.center.x,.5-o.center.y,0))
      objects.push({name:group,house,geometry:geometry(o.isSprite?plane:o.geometry),material:material(o.material),
        world:matrix.toArray(),instances:buffer(o.instanceMatrix?.array),hidden:!o.visible||o.isSprite||world.markers.includes(o.parent)})
    }
    for (const child of o.children) visit(child,group,house)
  }
  visit(scene,'')
  const placements=[]
  for(const [index,spot] of skateSpots.entries()){
    const [l,n,r,s]=spot.area
    for(const z of [n+.38,s-.38]){
      for(let x=l+1.6;x<r-1.6;x+=.5){
        if(![-1.25,0,1.25].some(d=>world.blocked(x+d,z,0,.62))) placements.push([index,x,z])
      }
    }
  }
  await printKit(skateSpots)
  const data={furniture:world.furniture,skateSpots,streetBanks,placements,stages,points:district.points,finds:world.finds,objects,geometries,materials}
  console.log('Captured',objects.length,'meshes,',materials.length,'materials,',files.length,'maps,',offset,'bytes')
  for (const {file,content} of files) await sendData(file,content)
  const blob=new Blob(buffers)
  for(let n=0;n<offset;n+=1048576){
    const reader=new FileReader()
    const base64=await new Promise((resolve,reject)=>{
      reader.onload=()=>resolve(reader.result.split(',')[1])
      reader.onerror=reject
      reader.readAsDataURL(blob.slice(n,n+1048576))
    })
    await sendData('geometry.bin',base64)
  }
  await sendData('scene.json',JSON.stringify(data))
}
