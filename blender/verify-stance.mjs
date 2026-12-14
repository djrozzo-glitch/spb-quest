import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createServer } from 'vite'

// Use the actual skin and animation tracks. Headless Node needs no image decoder.
const bytes = gunzipSync(readFileSync(new URL('../src/sikeyrosa/assets/meshy-skater.glb.gz', import.meta.url)))
const end = 20 + bytes.readUInt32LE(12)
const json = JSON.parse(bytes.subarray(20, end))
delete json.images
delete json.textures
delete json.materials
for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material
const meta = Buffer.from(JSON.stringify(json))
const model = Buffer.concat([bytes.subarray(0,20),meta,Buffer.alloc((4-meta.length%4)%4,32),bytes.subarray(end)])
model.writeUInt32LE(model.length,8)
model.writeUInt32LE(model.length-(bytes.length-end)-20,12)
const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(model).buffer,'')
const server = await createServer({ configFile:false, server: { middlewareMode:true, hmr:false, ws:false }, optimizeDeps:{noDiscovery:true} })
try {
  const {makeMeshyRider} = await server.ssrLoadModule('/src/sikeyrosa/skate-meshy.ts')
  const {startSkate} = await server.ssrLoadModule('/src/sikeyrosa/skate.ts')
  const rider = makeMeshyRider(gltf)
  const board = startSkate()
  const step = () => {
    rider.pose(board,1/60)
    rider.mount.updateMatrixWorld(true)
    const result = []
    rider.mount.traverse(o=>{if(o.isBone) result.push(...o.matrixWorld.elements)})
    assert.ok(result.length > 100 && result.every(Number.isFinite))
    return result
  }
  const drift = (a,b) => Math.max(...a.map((v,i)=>Math.abs(v-b[i])))
  const initial = step()
  for(let i=0;i<600;i++) assert.ok(drift(initial,step()) < .00001,'Idle pose moved')
  for(const speed of [4,-3]) {
    board.speed = speed
    const a=step()
    for(let i=0;i<20;i++) step()
    assert.ok(drift(a,step()) > .001,'No motion while coasting')
    board.speed=0
    assert.ok(drift(initial,step()) < .00001,'Did not return to neutral')
  }
  console.log('Stable idle for 600 frames, forward and reverse coasting OK')
} finally { await server.close() }
