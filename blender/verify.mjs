import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { verifyStreets } from './verify-streets.mjs'

const read = path => readFileSync(new URL('../src/sikeyrosa/' + path, import.meta.url))
const layout = JSON.parse(read('assets/district-layout.json'))
const file = gunzipSync(read('assets/district.glb.gz'))
assert.equal(file.readUInt32LE(0),0x46546c67)
assert.equal(file.readUInt32LE(8),file.length)
const end = 20 + file.readUInt32LE(12)
const gltf = JSON.parse(file.subarray(20,end))
const nodes = gltf.nodes.filter(n => n.mesh !== undefined)
assert.ok(nodes.every(n => typeof n.extras?.skate_only === 'boolean'))
assert.ok(gltf.images.every(i => Number.isInteger(i.bufferView) && !i.uri))
assert.deepEqual(nodes.map(n=>n.extras.osm_id).filter(Boolean).sort(),[...layout.houses].sort())
const osm = new Set(JSON.parse(read('osm.json')).buildings.map(h=>h.id))
assert.ok(layout.houses.every(id=>osm.has(id)))
const close = (a,b) => Math.abs(a-b) < .001

// Original parking indices are stable even if the outliner order changes.
const cars = nodes.filter(n=>n.extras.parking_id)
assert.deepEqual(cars.map(n=>n.extras.parking_id).sort(),[1,2,3,4,5,6,7])
for (const n of cars) {
  const i=n.extras.parking_id-1
  const angle=i%3===1 ? 1.50 : -1.64
  assert.ok(close(n.translation[0],552+5*i) && close(n.translation[2],-102.5-.45*i))
  assert.ok(close(2*Math.atan2(n.rotation[1],n.rotation[3]),angle))
}
assert.ok(nodes.filter(n=>n.name.startsWith('Парадная') && n.extras.block_size).length>=7)
assert.ok(nodes.filter(n=>n.extras.frontage).every(n=>osm.has(n.extras.frontage)))
const surface = gltf.materials.find(m=>m.name.startsWith('Concrete • 01'))
assert.equal(surface.normalTexture.texCoord,1)
assert.ok(gltf.meshes.some(mesh=>mesh.primitives.some(p=>p.material===gltf.materials.indexOf(surface)
  && p.attributes.TEXCOORD_1!==undefined && p.attributes.COLOR_0!==undefined)))

// Check the actual deck corners against every physical incline, independently of extras.
function vertices(node) {
  const values = []
  for (const primitive of gltf.meshes[node.mesh].primitives) {
    const acc = gltf.accessors[primitive.attributes.POSITION]
    assert.equal(acc.componentType,5126)
    const view = gltf.bufferViews[acc.bufferView]
    const base = end+8+(view.byteOffset??0)+(acc.byteOffset??0)
    for (let i=0;i<acc.count;i++) {
      const offset=base+i*(view.byteStride??12)
      values.push([0,4,8].map(k=>file.readFloatLE(offset+k)))
    }
  }
  return values
}
for (const kind of ['bank','rail']) {
  const parts=nodes.filter(n=>n.extras.ride_type===kind)
  assert.equal(parts.length,layout[kind+'s'].length)
  for(const entry of layout[kind+'s']) {
    const node=parts.find(n=>close(n.translation[0],entry.x)&&close(n.translation[2],entry.z))
    assert.ok(node?.extras.skate_only, JSON.stringify(entry))
    const points=vertices(node)
    if(kind==='bank') {
      assert.ok(close(node.translation[1],.057))
      for(const [x,y] of entry.profile) for(const side of [-1,1]) {
        assert.ok(points.some(([a,b,c])=>close(a,x)&&close(b,y)&&close(c,side*entry.width/2)),
                  'Mismatched surface '+node.name)
      }
    } else {
      assert.ok(close(Math.max(...points.map(p=>p[1])),entry.height))
      assert.ok(close(Math.max(...points.map(p=>p[0])),entry.length))
    }
  }
}
const parks = [[547,-98,588.4,-85.5],[861,-62,882.8,-50.8],[1085,-107,1122,-96.9]]
for(const [l,n,r,s] of parks) {
  const inside = item=>item.x>=l && item.x<=r && item.z>=n && item.z<=s
  assert.ok(layout.banks.some(inside))
  assert.equal(layout.rails.filter(inside).length,1)
  const floor = nodes.find(node => node.name.startsWith('Plaza') &&
    vertices(node).some(([x,,z])=>close(x,l)&&close(z,n)))
  assert.ok(floor?.extras.skate_only)
}
await verifyStreets(nodes, vertices, parks)
console.log('Verified',nodes.length,'objects,',gltf.images.length,'images,',layout.banks.length,'banks and',layout.rails.length,'rails')
